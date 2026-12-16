# Shared Svelte components

This private workspace package contains the shadcn-svelte components used by Solivra. Import a component by family, for example `@repo/svelte-components/button`, `@repo/svelte-components/card` or `@repo/svelte-components/sidebar`.

Add or update registry primitives from this directory with `bun run shadcn-svelte add <component>`. Review the generated diff before overwriting an existing component. This package owns the registry configuration and uses `src/lib/components/ui` for primitives.

## Tailwind in consuming apps

Each app compiles one unprefixed Tailwind v4 stylesheet. Import `@repo/tailwind-config/base.css` to load the theme and plugins, and use `@source` to scan this package's `src/lib/components/ui` directory. Paths are relative to the importing stylesheet. The web app's layout CSS is a working example.

Use ordinary utilities such as `bg-primary` and `hover:bg-primary/80` in the components and in the `class` props passed from the app. Both use the same Tailwind theme and class merging. The prefix conversion script in `scripts/` is an experiment outside the build workflow.

Add `@repo/svelte-components` and `@repo/tailwind-config` as `workspace:*` dependencies when a new app consumes the UI. Keep app-specific theme overrides in that app's stylesheet.

Run `bun run dev:ui` from the repository root for the local package preview.
