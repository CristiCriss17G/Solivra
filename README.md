# Solivra

Solivra is a SvelteKit application for reviewing and archiving RO e-Factura invoices on Cloudflare Workers.

## Local development

Install dependencies from the repository root with Bun 1.4.5 and Node.js 24 or newer.

```sh
bun install --frozen-lockfile
bun run dev
bun run check
bun run lint
bun run build
```

See the [web app README](apps/web/README.md) for the local HTTPS certificates and environment setup. Run app-specific commands such as `bun run db:migrate:local` from `apps/web`. The [deployment guide](apps/web/DEPLOY.md) covers the Worker and Git build settings.

Run `bun run test:unit` for the app and shared UI tests. Run `bun run test:e2e:install` once to install Chromium, then `bun run test:e2e` to test the app against an isolated local Worker and database.

## Workspace packages

| Path                         | Owns                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `apps/web`                   | Routes, app navigation, authentication, invoices, translations, Worker bindings and database migrations |
| `packages/svelte-components` | Shared shadcn-svelte primitives and the helpers they use                                                |
| `packages/tailwind-config`   | Solivra theme, font, base styles and Tailwind plugins                                                   |
| `packages/oxc-config`        | Shared formatting and lint rules                                                                        |

Import primitives through the workspace package, for example `import { Button } from '@repo/svelte-components/button'`. Vite compiles the source in place, so edits to shared components are picked up by the app's dev server and require no separate package build. Keep components that use routes, translations, permissions or invoice data in the app. Follow the [shared UI guide](packages/svelte-components/README.md) when adding primitives or another Tailwind consumer.

The root build caches the SvelteKit and Cloudflare Worker build outputs. Changes to the shared UI and Tailwind packages invalidate the app build. Keep database and deployment commands scoped to `apps/web`.
