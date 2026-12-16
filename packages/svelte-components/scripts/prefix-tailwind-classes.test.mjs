import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createSourceTransformer } from './prefix-tailwind-classes.mjs';

const transform = await createSourceTransformer();

test('recognizes container, grid, theme, plugin and animation utilities', () => {
	const classes = '@container/card-header auto-rows-min bg-card prose animate-in';
	assert.equal(
		transform(`class="${classes}"`),
		'class="ui:@container/card-header ui:auto-rows-min ui:bg-card ui:prose ui:animate-in"'
	);
});

test('handles arbitrary variants, CSS variables, negative and important utilities', () => {
	const classes =
		'gap-(--card-spacing) data-[size=sm]:[--card-spacing:--spacing(4)] [&_svg]:size-4 -mt-2 !px-4 hover:px-2!';
	assert.equal(
		transform(`class="${classes}"`),
		'class="ui:gap-(--card-spacing) ui:data-[size=sm]:[--card-spacing:--spacing(4)] ui:[&_svg]:size-4 ui:-mt-2 ui:px-4! ui:hover:px-2!"'
	);
});

test('prefixes group and peer markers without altering local marker classes', () => {
	assert.equal(
		transform('class="group/card peer/input cn-card-action bg-custom-marker"'),
		'class="ui:group/card ui:peer/input cn-card-action bg-custom-marker"'
	);
});

test('is idempotent and supports a different output prefix', () => {
	const source = 'class="ui:flex flex @container/card-header auto-rows-min"';
	const result = transform(source);
	assert.equal(result, 'class="ui:flex ui:flex ui:@container/card-header ui:auto-rows-min"');
	assert.equal(transform(result), result);
	assert.equal(transform('class="flex"', 'shared'), 'class="shared:flex"');
});

test('preserves computed attribute keys, imports and interpolated templates', () => {
	const source =
		'import { cn } from "#lib/utils.js"; const key = props["size"]; const classes = `flex ${dynamic}`;';
	assert.equal(transform(source), source);
});

test('check fails for missed utilities and succeeds after applying the transform', async () => {
	const directory = await mkdtemp(path.join(os.tmpdir(), 'shadcn-prefix-'));
	const fixture = path.join(directory, 'fixture.svelte');
	const script = fileURLToPath(new URL('./prefix-tailwind-classes.mjs', import.meta.url));
	try {
		await writeFile(
			fixture,
			'<div class="@container/card-header auto-rows-min cn-card-action"></div>'
		);
		const check = spawnSync(process.execPath, [script, fixture, '--check'], { encoding: 'utf8' });
		assert.equal(check.status, 1, check.stderr);
		assert.match(check.stderr, /Tailwind classes need the "ui:" prefix/);
		execFileSync(process.execPath, [script, fixture]);
		assert.match(
			await readFile(fixture, 'utf8'),
			/ui:@container\/card-header ui:auto-rows-min cn-card-action/
		);
		assert.doesNotThrow(() => execFileSync(process.execPath, [script, fixture, '--check']));
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});
