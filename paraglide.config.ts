import type { ParaglideVitePluginOptions } from '@inlang/paraglide-js';

export const paraglideConfig = {
	emitTsDeclarations: true,
	outdir: './src/lib/paraglide',
	project: './project.inlang',
	strategy: ['cookie', 'localStorage', 'preferredLanguage', 'baseLocale']
} satisfies ParaglideVitePluginOptions;
