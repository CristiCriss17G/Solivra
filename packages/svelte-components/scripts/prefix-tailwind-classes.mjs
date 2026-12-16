#!/usr/bin/env node

import { compile } from '@tailwindcss/node';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_PREFIX = 'ui';
const DEFAULT_TARGETS = ['src/lib/components/ui'];
const FILE_EXTENSIONS = new Set(['.js', '.jsx', '.svelte', '.ts', '.tsx']);
const IGNORED_DIRECTORIES = new Set([
	'.git',
	'.svelte-kit',
	'dist',
	'dist-css',
	'node_modules',
	'build'
]);

// Ask the installed Tailwind compiler instead of maintaining an incomplete utility list.
// Removing the library prefix here lets it recognize the CLI's unprefixed output,
// including our shared theme, plugins, arbitrary variants, and animation utilities.
export async function createSourceTransformer() {
	const cssFile = fileURLToPath(new URL('../src/routes/layout.css', import.meta.url));
	const css = (await readFile(cssFile, 'utf8')).replace(' prefix(ui)', '').replaceAll('ui:', '');
	const compiler = await compile(css, {
		base: path.dirname(cssFile),
		from: cssFile,
		onDependency() {}
	});
	const recognized = new Map();
	let previousCss = compiler.build([]);

	function isUtility(token) {
		const candidate = token.startsWith('!') ? `${token.slice(1)}!` : token;
		if (!recognized.has(candidate)) {
			const nextCss = compiler.build([candidate]);
			recognized.set(candidate, nextCss !== previousCss);
			previousCss = nextCss;
		}
		return recognized.get(candidate);
	}

	return (source, prefix = DEFAULT_PREFIX) => transformSource(source, prefix, isUtility);
}

function parseArgs(argv) {
	const options = {
		check: false,
		prefix: DEFAULT_PREFIX,
		targets: []
	};

	for (let index = 0; index < argv.length; index += 1) {
		const arg = argv[index];

		if (arg === '--check') {
			options.check = true;
			continue;
		}

		if (arg === '--prefix') {
			const prefix = argv[index + 1];
			if (!prefix) {
				throw new Error('Expected a value after --prefix.');
			}
			options.prefix = prefix.replace(/:$/, '');
			index += 1;
			continue;
		}

		if (arg === '--help' || arg === '-h') {
			printHelp();
			process.exit(0);
		}

		options.targets.push(arg);
	}

	if (options.targets.length === 0) {
		options.targets = DEFAULT_TARGETS;
	}

	return options;
}

function printHelp() {
	console.log(`Prefix Tailwind classes in shadcn-svelte component source.

Usage:
  node scripts/prefix-tailwind-classes.mjs [targets...] [--prefix ui] [--check]

Defaults:
  targets: ${DEFAULT_TARGETS.join(', ')}
  prefix:  ${DEFAULT_PREFIX}

Examples:
  bun run prefix:tailwind
  bun run prefix:tailwind:check
  node scripts/prefix-tailwind-classes.mjs src/lib/components/ui/button --prefix ui
`);
}

async function collectFiles(targets) {
	const files = [];

	for (const target of targets) {
		const resolvedTarget = path.resolve(process.cwd(), target);
		await collectPath(resolvedTarget, files);
	}

	return files.sort();
}

async function collectPath(target, files) {
	const targetStat = await stat(target);

	if (targetStat.isDirectory()) {
		const entries = await readdir(target, { withFileTypes: true });

		for (const entry of entries) {
			if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) {
				continue;
			}

			await collectPath(path.join(target, entry.name), files);
		}

		return;
	}

	if (targetStat.isFile() && FILE_EXTENSIONS.has(path.extname(target))) {
		files.push(target);
	}
}

function transformSource(source, prefix, isUtility) {
	return source.replace(/(["'`])((?:\\.|(?!\1)[\s\S])*?)\1/g, (match, quote, value, offset) => {
		if (quote === '`' && value.includes('${')) {
			return match;
		}

		if (isBracketKeyLiteral(source, offset, match.length)) {
			return match;
		}

		const nextValue = prefixClassList(value, prefix, isUtility);
		return nextValue === value ? match : `${quote}${nextValue}${quote}`;
	});
}

function isBracketKeyLiteral(source, offset, length) {
	const previousIndex = findPreviousNonWhitespaceIndex(source, offset - 1);
	const nextIndex = findNextNonWhitespaceIndex(source, offset + length);

	return source[previousIndex] === '[' && source[nextIndex] === ']';
}

function findPreviousNonWhitespaceIndex(source, startIndex) {
	for (let index = startIndex; index >= 0; index -= 1) {
		if (!/\s/.test(source[index])) {
			return index;
		}
	}

	return -1;
}

function findNextNonWhitespaceIndex(source, startIndex) {
	for (let index = startIndex; index < source.length; index += 1) {
		if (!/\s/.test(source[index])) {
			return index;
		}
	}

	return -1;
}

function prefixClassList(value, prefix, isUtility) {
	return value.replace(/\S+/g, (token) => prefixClassToken(token, prefix, isUtility));
}

function prefixClassToken(token, prefix, isUtility) {
	if (!shouldPrefixToken(token, prefix, isUtility)) {
		return token;
	}

	if (token.startsWith('!')) {
		return `${prefix}:${token.slice(1)}!`;
	}

	return `${prefix}:${token}`;
}

function shouldPrefixToken(token, prefix, isUtility) {
	if (token.length === 0 || token.includes('{') || token.includes('}')) {
		return false;
	}

	if (hasPrefixSegment(token, prefix)) {
		return false;
	}

	const baseUtility = getBaseUtility(token);
	if (!baseUtility) {
		return false;
	}

	// Group/peer markers do not generate CSS by themselves.
	return /^(group|peer)(\/.+)?$/.test(baseUtility) || isUtility(token);
}

function hasPrefixSegment(token, prefix) {
	const segments = splitOutsideBrackets(token.replace(/^!/, ''));
	return segments.includes(prefix);
}

function getBaseUtility(token) {
	const segments = splitOutsideBrackets(token.replace(/^!/, ''));
	const base = segments.at(-1);

	if (!base) {
		return null;
	}

	return base.replace(/^-/, '');
}

function splitOutsideBrackets(token) {
	const segments = [];
	let current = '';
	let bracketDepth = 0;
	let parenDepth = 0;

	for (const character of token) {
		if (character === '[') {
			bracketDepth += 1;
		} else if (character === ']') {
			bracketDepth = Math.max(0, bracketDepth - 1);
		} else if (character === '(') {
			parenDepth += 1;
		} else if (character === ')') {
			parenDepth = Math.max(0, parenDepth - 1);
		}

		if (character === ':' && bracketDepth === 0 && parenDepth === 0) {
			segments.push(current);
			current = '';
			continue;
		}

		current += character;
	}

	segments.push(current);
	return segments;
}

async function main() {
	const transform = await createSourceTransformer();
	const options = parseArgs(process.argv.slice(2));
	const files = await collectFiles(options.targets);
	const changedFiles = [];

	for (const file of files) {
		const source = await readFile(file, 'utf8');
		const nextSource = transform(source, options.prefix);

		if (nextSource === source) {
			continue;
		}

		changedFiles.push(path.relative(process.cwd(), file));

		if (!options.check) {
			await writeFile(file, nextSource);
		}
	}

	if (options.check && changedFiles.length > 0) {
		console.error(`Tailwind classes need the "${options.prefix}:" prefix in:`);
		for (const file of changedFiles) {
			console.error(`- ${file}`);
		}
		process.exit(1);
	}

	const verb = options.check ? 'Checked' : 'Prefixed';
	console.log(`${verb} ${files.length} file${files.length === 1 ? '' : 's'}.`);

	if (changedFiles.length > 0) {
		console.log(
			`${options.check ? 'Would update' : 'Updated'} ${changedFiles.length} file${changedFiles.length === 1 ? '' : 's'}:`
		);
		for (const file of changedFiles) {
			console.log(`- ${file}`);
		}
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
	await main();
}
