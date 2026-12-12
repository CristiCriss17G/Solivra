# Solivra

SvelteKit 3 application for Cloudflare Workers with passwordless authentication.

## Get started

Use Bun to run project scripts and Node.js for the `cf` CLI.

```sh
bun install
bun run db:migrate:local
bun run dev
bun run check
bun run lint
bun run build
```

Set up the authentication variables and local HTTPS certificates below, then open `https://localhost:5173`. The default `bun run dev` loads `.env.anaf-dev` and uses local Cloudflare bindings.

Run `bun run test:unit` for Vitest, `bun run test:unit --project server` for Node-only tests, and `bun run test:e2e` for Playwright. Install Chromium with `bun run test:e2e:install` for Vitest component tests and Playwright. `bun test` invokes Bun's own runner, so use `bun run test` to run both configured suites. Playwright migrates a dedicated local D1 database and starts a Worker preview on port 4173 with test credentials.

## Cloudflare bindings

| Binding | Use                                       | Configure before deployment                                                            |
| ------- | ----------------------------------------- | -------------------------------------------------------------------------------------- |
| `DB`    | D1 for Better Auth and application tables | Confirm the production and development database IDs.                                   |
| `FILES` | R2 object storage                         | Confirm the bucket names and use `jurisdiction: 'eu'` for EU buckets.                  |
| `EMAIL` | Transactional Email Sending               | Onboard the sending domain and use an address on that domain for `EMAIL_FROM_ADDRESS`. |

Local development and the test preview simulate bindings. Local development keeps its existing state in `.wrangler/state`.

Declare deployed nonsecret values with `bindings.text(...)` and needed secret names with `bindings.secret()` in `cloudflare.config.ts`. Set secret values outside the config, for example in the Cloudflare dashboard. Vite loads `.env` and the selected mode's overrides. `bunfig.toml` disables Bun's automatic `.env` loading so those overrides take effect. Runtime environment validators live in `src/env.ts`. `bun run gen` regenerates Worker types under `.cloudflare/types`.

`bun run build` emits production Worker Build Output under `.cloudflare/output`; `bun run deploy` builds and deploys through `cf`. `bun run preview` serves the last build with local bindings and the variables declared in that build's Worker config.

## Passwordless authentication

1. Copy `.env.example` to `.env` for local work. Configure deployed Worker variables and secrets as described above.
2. Run `bun run auth:schema` when you change the auth options or plugins. It regenerates the SQLite table definitions in `auth.generated.ts`. Relations live in `auth.schema.ts`, and the runtime uses the Drizzle V2 adapter for Drizzle ORM and Kit 1.0 RC. The generator runs without application secrets or a D1 binding.
3. Apply the checked-in migrations with `bun run db:migrate:local` for local D1, `bun run db:migrate:dev` for remote development, or `bun run db:migrate:prod` for production. The scripts use the existing Drizzle migration files and D1 IDs from `cloudflare.config.ts`. Use `bun run db:generate` when the schema changes.
4. Set `ORIGIN` to the canonical origin without a trailing slash, `BETTER_AUTH_SECRET` to a high-entropy secret of at least 32 characters, and `EMAIL_FROM_ADDRESS` to your sender. Use `ORIGIN=https://localhost:5173` in `.env` or `.env.anaf-dev` for local development.
5. To add Google sign-in, set both Google credentials and register `<ORIGIN>/api/auth/callback/google` as a redirect URI in Google Cloud. Signed-in users can add a passkey on `/account`.

Visitors sign in at `/account`. Other application pages require a session, and private API routes return `401` without one. The server hooks run request logging, Paraglide, and the session check in that order. Server loads and actions can use the typed `locals.auth`, `locals.session`, and `locals.user`. Session lookup requires a session cookie.

New and existing accounts need approval before accessing application data. To initialize the first administrator, set `INITIAL_ADMIN_EMAIL` to their sign-in address in your local env file or in the deployed Worker's variables. Apply the account-access migration, then sign in and open `/account` with that verified address. Once an administrator is approved, remove `INITIAL_ADMIN_EMAIL`. The first administrator can use **Users** to approve accounts, revoke access, and change roles. Private API routes return `403` for signed-in accounts without approval.

Magic links expire after ten minutes, are stored as hashes, and can be used once. Development and the test preview simulate email delivery locally. Use addresses you control in simulation because the local email inspector may show the message body. Run `bun run email:preview` and open `http://localhost:3100` to preview the template with example data.

### ANAF OAuth and RO e-Factura

Register a development OAuth client in the ANAF **Profil Oauth** portal with **E-Factura** selected and `https://localhost:5173/api/anaf/callback` as the callback. Use a qualified digital certificate enrolled in SPV for a CIF you can access.

1. Configure the shared Solivra authentication variables as shown above. Set `ORIGIN=https://localhost:5173`, `ANAF_REDIRECT_URI=https://localhost:5173/api/anaf/callback`, `ANAF_CLIENT_ID` and `ANAF_CLIENT_SECRET` in `.env.anaf-dev` to use these settings only in the ANAF development mode.
2. Generate a dedicated encryption key with `bun -e 'console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"))'` and set `ANAF_TOKEN_ENCRYPTION_KEY` in the same file. Keep the key stable to retain access to existing connections.
3. Use a trusted local mkcert CA and run `mkdir -p .certs` followed by `mkcert -cert-file .certs/localhost.pem -key-file .certs/localhost-key.pem localhost`.
4. Run `bun run db:migrate:local`, then `bun run dev`. Sign in at `https://localhost:5173/account` and select **Conectează ANAF**. Use **Testează conexiunea**, then **Listează mesajele** with an authorized CIF.

The list fetches the last 60 days. **Descarcă ZIP** downloads the original ANAF archive for a listed message. Solivra renews expired access tokens on demand and asks you to reconnect when ANAF rejects the saved authorization. Tokens are encrypted in D1 and the test button displays only the outcome of ANAF's token check.

For a read-only trial against ANAF production, add `ANAF_ENV=prod` in `.env.anaf-dev` and restart `bun run dev`. In Account, list an authorized CIF with a recent invoice, then download its ZIP. The app marks only the ANAF test environment. Set `ANAF_ENV=test` or remove the variable to return to the test environment. Both listing and download use the same setting.

For a received or issued invoice from a tracked entity, select **Previzualizează factura** to see its issuer and recipient names, fiscal IDs when present, and invoice details. **Importă în Solivra** saves the original ZIP in `FILES` and the invoice summary in `DB`. Approved users share the same invoices. Imports are unique per tracked entity and ANAF message ID. The import currently reads UBL invoices and credit notes.

Select up to 10 invoices for one CIF and choose **Importă selecția** to import them in one operation. The result identifies each imported, already imported, or failed document. Retry the failed documents that remain selected, or use the individual preview before confirming its import.

In **De revizuit** and **Arhivă**, filter by company name and direction. In the archive you can also filter by issue month and year. The review list supports accepting or rejecting several selected invoices at once. In **Detalii**, approved users can review the ZIP and the extracted line items and accept or reject an invoice within 60 days of import. Accepted invoices move to **Arhivă** with their original ZIP. Rejected and expired documents are removed, with only the message marker retained to prevent reimport. Existing shared imports that lack an import timestamp get 60 days from the migration.

In **Entități**, an approved administrator can add a CUI. Solivra looks up its fiscal name and address at ANAF, verifies access in the active e-Factura environment, and associates the entity with that administrator's connection. If authorization is required, the certificate flow resumes entity registration after the callback. Approved accounts see the same entities and their invoices. Administrators can permanently delete an entity and its review and archive invoices. The daily cleanup retries pending object deletions. Re-add the CUI to import it into the shared area when starting with prototype data.

The initial scan starts automatically and covers the e-Factura history available in its 60-day window. Each subsequent scan overlaps the previous completed scan by a day to catch late changes and skips invoices already imported. Scan progress and pending downloads are saved. The next hourly run can continue the import, and administrators can also choose **Continuă sincronizarea** from **Entități**.

The Worker uses two cron schedules from `src/lib/server/schedules.ts`:

- `0 * * * *` checks e-Factura once an hour. It processes eligible entities one at a time, skips entities with a current lease or a sync attempt started within the last 15 minutes, and stops the run on ANAF rate limiting or unavailability. Set `ANAF_CLIENT_ID`, `ANAF_CLIENT_SECRET`, `ANAF_TOKEN_ENCRYPTION_KEY`, and the intended `ANAF_ENV` on the deployed Worker for this job.
- `15 3 * * *` removes expired invoices and retries pending ZIP deletions once a day at 03:15 UTC. The 60-day review deadline takes effect independently of this cleanup schedule. Both runs log when they started and the counts they processed.

Solivra generates UUIDv7 for invoices, entities, and synchronization leases. Apply the UUIDv7 migration when ANAF synchronization is idle. It rekeys existing records in D1 and preserves their stored ZIP paths. Reopen migrated invoices from the invoice list to get their new links.

### Turnstile

Set `PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` together to protect magic-link requests. The widget must allow the canonical origin’s hostname. The backend checks the returned hostname and `magic_link` action. For other forms, reuse the component in `src/lib/components/auth/Turnstile.svelte` and call `verifyTurnstile` server-side with the form’s action and expected hostname.

## MCP

Connect an MCP client to `<ORIGIN>/mcp`. The client discovers the OAuth authorization server through `/.well-known/oauth-protected-resource/mcp`. Authorization uses the existing sign-in page, authorization code with S256 PKCE, and `/oauth/consent`. Access tokens are bound to the MCP resource and require `account:read`. Clients can request `offline_access` for refresh tokens. Supported CIMD URLs are explicitly listed in `src/lib/server/auth/oauth.ts`; other clients can use rate-limited Dynamic Client Registration.

The read-only `get_account_profile` tool and browser-session endpoint `GET /api/account/profile` both call `getAccountProfile(userId)`. Each transport establishes the authenticated identity. The service owns the query and limits it to that account, returning the display name and verification status. Follow that pattern for application tools and apply record-level authorization before returning or mutating data.

MCP is available when Better Auth is enabled. Its OAuth and JWKS tables are included in the generated Drizzle schema. Before enabling the flow against an existing database, generate and review the migration and apply it to the intended D1 environment.

## Logging

Pino writes structured request logs with the route ID, method, status and duration. Use `PUBLIC_LOG_LEVEL` to set the threshold and `PUBLIC_LOG_PRETTY=true` to format logs in Vite development. Configure Workers Logs and Traces separately in `cloudflare.config.ts`.

## Notifications and invitations

Administrators can send invitations from **Utilizatori**. An invitation expires after seven days and grants member access after the recipient signs in with the invited, verified address.

In **Cont**, members can enable invoice emails separately from Web Push. The hourly job sends a single message counting outstanding new invoices. It uses the existing Cloudflare Email Sending binding, `EMAIL_FROM_ADDRESS` and `ORIGIN`. On Workers Free, sending is limited to verified destinations. [Cloudflare Email Service](https://developers.cloudflare.com/email-service/configuration/send-bindings/)

### Web Push

Generate one VAPID key pair per environment with `bun run push:keys`. Set `PUBLIC_VAPID_KEY`, the secret `VAPID_PRIVATE_KEY`, and a `VAPID_SUBJECT` such as `mailto:push@example.com` on the Worker. Use the same keys across deployments. Apply the Web Push migration before using the feature. In **Cont → Notificări**, enable notifications on each device that should receive them. On iPhone or iPad, add Solivra to the Home Screen, then open the installed app to enable them.

The hourly job groups new invoices that are still awaiting review into a single notification per subscribed device. The initial import establishes the baseline. Tapping the notification opens **De revizuit**. Delivery retries at the next hourly run after a temporary failure, and expired browser subscriptions are removed.

## Language and PWA

Paraglide uses the saved locale cookie first, then browser local storage where available, then the visitor's language preference. Romanian is the fallback and English is the alternative. The header language buttons persist the choice across visits.

The production build includes a manifest with 192px, 512px, and maskable icons, and a service worker. It precaches static assets and shows a bilingual offline page when a full-page navigation cannot reach the server. Account pages, invoice contents, and API responses are fetched from the network. Test installation and offline behavior with a production build on HTTPS or a localhost preview.

## Project tools

Codex and VS Code have project-scoped Svelte, Serena, and GitNexus MCP configuration. Serena uses the checked-in project settings. Run `bunx gitnexus@latest analyze --index-only` from Solivra to initialize its local index when you need graph queries.

The project includes skills for Svelte and shadcn, Cloudflare and Turnstile, Better Auth, Oxc and GitNexus in `.agents/skills`. Use `bunx skills list` to inspect them or `bunx skills update --project` to update them from their upstream sources.
