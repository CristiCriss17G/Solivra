# Lansarea Solivra pe Cloudflare

Ordinea este **D1 gol → migrare inițială → primul deploy din local → verificare → Workers Builds pe `main`**.

## 1. Resursele de producție

| Resursă                 | Configurație                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------- |
| Worker                  | `solivra` în contul indicat de `accountId` din `cloudflare.config.ts`                   |
| D1 · `DB`               | `solivra_db`, cu ID-ul din `d1.production`                                              |
| R2 · `FILES`            | `solivra-files` în jurisdicția `eu`. Păstrează accesul public al bucketului dezactivat. |
| Email Sending · `EMAIL` | Domeniu de trimitere verificat și adresă de expediere de pe acel domeniu                |
| Git                     | Repository-ul Solivra și ramura `main`                                                  |

Alege URL-ul final înainte să înregistrezi callback-urile OAuth și cheile de acces. Configurația curentă publică Worker-ul la `https://solivra.<subdomeniu-cont>.workers.dev`. Confirmă subdomeniul contului în **Workers & Pages**. Pentru un domeniu propriu din același cont, adaugă hostname-ul în `worker.domains` în `cloudflare.config.ts`, setează `worker.workersDev` la `false` și folosește acel URL pentru `ORIGIN`. [Cloudflare Worker configuration](https://developers.cloudflare.com/cf/projects/cloudflare-config/)

În **Email Service → Email Sending**, adaugă domeniul expeditorului și verifică înregistrările DNS cerute. Pe Workers Free, verifică în **Destination addresses** adresele ambilor utilizatori pentru magic link, invitații și notificări. Pentru a trimite către destinatari arbitrar aleși este necesar Workers Paid. [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/)

## 2. Valorile de pregătit

Variabilele din primul tabel se exportă în shell pentru buildul local și se configurează în **Settings → Builds → Build variables and secrets** pentru buildurile din Git. `cloudflare.config.ts` le declară ca variabile de runtime în versiunea Worker publicată.

| Variabilă                           | Când o setezi        | Valoare                                                                                                                    |
| ----------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `ORIGIN`                            | Obligatorie          | URL-ul HTTPS final, fără slash la sfârșit                                                                                  |
| `EMAIL_FROM_ADDRESS`                | Obligatorie          | Adresă de pe domeniul verificat pentru Email Sending                                                                       |
| `INITIAL_ADMIN_EMAIL`               | Prima lansare        | Adresa confirmată cu care se conectează primul administrator                                                               |
| `ANAF_CLIENT_ID`                    | RO e-Factura         | ID-ul aplicației OAuth înregistrate în ANAF cu opțiunea E-Factura. Înregistrează callback-ul `<ORIGIN>/api/anaf/callback`. |
| `PUBLIC_VAPID_KEY`, `VAPID_SUBJECT` | Web Push             | Cheia publică VAPID și o adresă de contact în format `mailto:...`                                                          |
| `GOOGLE_CLIENT_ID`                  | Autentificare Google | ID-ul aplicației Google OAuth, cu URI-ul `<ORIGIN>/api/auth/callback/google`                                               |
| `PUBLIC_TURNSTILE_SITE_KEY`         | Turnstile            | Cheia publică a widgetului care permite hostname-ul final                                                                  |

Configurația setează `ANAF_ENV=prod` și construiește `ANAF_REDIRECT_URI` din `ORIGIN` când ai configurat clientul ANAF. Logurile de producție folosesc `PUBLIC_LOG_LEVEL=info` și `PUBLIC_LOG_PRETTY=false`.

| Secret de runtime al Worker-ului | Când îl setezi       | Valoare                                                                                                                     |
| -------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`             | Obligatoriu          | Secret aleator de cel puțin 32 de caractere, generat o singură dată                                                         |
| `ANAF_CLIENT_SECRET`             | RO e-Factura         | Secretul clientului OAuth din ANAF                                                                                          |
| `ANAF_TOKEN_ENCRYPTION_KEY`      | RO e-Factura         | 32 de octeți aleatori în base64url. Păstrează cheia pentru decriptarea tokenurilor salvate în D1.                           |
| `VAPID_PRIVATE_KEY`              | Web Push             | Cheia privată din aceeași pereche cu `PUBLIC_VAPID_KEY`. Păstrează perechea între deploy-uri pentru abonamentele existente. |
| `GOOGLE_CLIENT_SECRET`           | Autentificare Google | Secretul clientului Google                                                                                                  |
| `TURNSTILE_SECRET`               | Turnstile            | Secretul widgetului Turnstile                                                                                               |

Generează secretul Better Auth cu `openssl rand -hex 32`, cheia de criptare ANAF cu `bun -e 'console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"))'` și perechea VAPID cu `bun run push:keys`. Salvează valorile într-un manager de secrete. La primul deploy, încarcă secretele direct în versiunea Worker prin `--secrets-file`. Pentru deploy-urile următoare, `cf` păstrează secretele Worker existente. Le poți administra la **Settings → Variables and Secrets**. [Cloudflare CLI deploy](https://developers.cloudflare.com/cf/projects/#deploy)

API-ul de facturi și MCP folosesc OAuth din Solivra. După lansare, creează clienții și acordurile pentru entități din **Integrări** pe URL-ul final. Pentru ANAF, pregătește certificatul calificat înrolat în SPV cu acces la CUI-urile pe care le vei adăuga.

## 3. Primul deploy din local

### Verifică resursele și pregătește buildul

Folosește Bun `1.4.5` și Node.js `26.13.1`, versiunile folosite la validarea locală. Instalează dependențele din rădăcina repository-ului și rulează comenzile Worker din `apps/web`.

```sh
bun install --frozen-lockfile
cd apps/web
bun run cf auth login
bun run cf d1 query 9d642579-ed26-4db4-9ec5-2faff5c922fa --mode production \
  --sql "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> '_cf_KV' ORDER BY name"
bun run cf r2 buckets get solivra-files --mode production --cf-r2-jurisdiction eu
```

La verificarea din 13 decembrie 2026, D1 de producție exista și interogarea a returnat zero tabele de aplicație sau de migrări. Bucketul de producție exista în jurisdicția `eu`. Repetă verificarea înainte de lansare. Dacă D1 conține tabele sau istoric de migrări, păstrează baza respectivă, creează un D1 gol cu `bun run cf d1 create --name solivra_db_v1 --jurisdiction eu` și actualizează `d1.production` cu numele și ID-ul returnate. Dacă bucketul lipsește, creează-l cu `bun run cf r2 buckets create --name solivra-files --cf-r2-jurisdiction eu`.

Creează local fișierul ignorat de Git `.env.production.local` cu sintaxă shell și valorile tale din primul tabel.

```sh
ORIGIN='https://solivra.example.com'
EMAIL_FROM_ADDRESS='no-reply@example.com'
INITIAL_ADMIN_EMAIL='admin@example.com'
# ANAF_CLIENT_ID='...'
# PUBLIC_VAPID_KEY='...'
# VAPID_SUBJECT='mailto:admin@example.com'
# GOOGLE_CLIENT_ID='...'
# PUBLIC_TURNSTILE_SITE_KEY='...'
```

Creează `.env.production.secrets.json`, ignorat de Git, cu permisiuni `600`. Completează JSON-ul cu cheile din al doilea tabel pentru funcțiile activate. Exemplul arată cheile necesare pentru autentificare și e-Factura.

```json
{
	"BETTER_AUTH_SECRET": "<secretul Better Auth>",
	"ANAF_CLIENT_SECRET": "<secretul clientului ANAF>",
	"ANAF_TOKEN_ENCRYPTION_KEY": "<cheia de criptare ANAF>"
}
```

Din rădăcina repository-ului, rulează în același shell.

```sh
set -a
. ./.env.production.local
set +a

bun run check
bun run lint
bun run build
bun run deploy --prebuilt --dry-run --no-provision --secrets-file .env.production.secrets.json
```

### Aplică migrarea și publică Worker-ul

```sh
bun run db:migrate:prod
bun run deploy --prebuilt --no-provision --secrets-file .env.production.secrets.json
```

`db:migrate:prod` folosește ID-ul din `d1.production`. Pentru prima lansare trebuie să raporteze o singură migrare, `20261213114825_initial/migration.sql`. `--prebuilt` folosește artefactele create de `bun run build` și înregistrează trigger-ele din configurație. [Cloudflare CLI deploy](https://developers.cloudflare.com/cf/projects/#deploy)

### Verifică prima lansare

1. Verifică răspunsul de la `<ORIGIN>/account` și accesul la manifest.
2. Deschide `/account`, cere un magic link pentru `INITIAL_ADMIN_EMAIL` și verifică rolul de administrator aprobat în **Utilizatori**. După confirmare, scoate `INITIAL_ADMIN_EMAIL` din configurația pentru următorul build.
3. Invită al doilea utilizator și verifică accesul după acceptarea invitației. Dacă activezi Turnstile sau Google, probează și autentificarea configurată.
4. Conectează ANAF și adaugă o entitate autorizată. Verifică importul inițial, o factură primită sau emisă și descărcarea ZIP/PDF. Verifică cele două trigger-e, `0 * * * *` pentru sincronizare și `15 3 * * *` pentru curățare, în UTC. După rulare, verifică în Workers Logs ora și numărul de facturi procesate.
5. Instalează PWA pe telefon și activează notificările dispozitivului dacă ai configurat VAPID. Cu o factură nouă după importul inițial, verifică livrarea email/push conform preferințelor.
6. În **Integrări**, configurează API și MCP pentru o entitate și verifică accesul la facturile ei. Confirmă că facturile unei alte entități rămân inaccesibile aceleiași conexiuni.

## 4. Deploy automat din Git

Publică pe `origin/main` revizia pe care ai validat-o local, inclusiv migrarea inițială, ștergerea fișierelor vechi de migrare și configurația Worker. În Cloudflare intră pe Worker-ul existent **solivra → Settings → Builds → Connect** și autorizează repository-ul. [Conectarea unui Worker existent](https://developers.cloudflare.com/workers/ci-cd/builds/#connect-an-existing-worker)

| Setare                | Valoare                                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production branch     | `main`                                                                                                                                                            |
| Root directory        | `apps/web`                                                                                                                                                        |
| Build command         | `(cd ../.. && bun install --frozen-lockfile) && bun run build`                                                                                                    |
| Deploy command        | `bun run deploy --prebuilt --no-provision`                                                                                                                        |
| Builds pe alte ramuri | Dezactivate la prima lansare                                                                                                                                      |
| Build variables       | `SKIP_DEPENDENCY_INSTALL=1`, `BUN_VERSION=1.4.5`, `NODE_VERSION=26.13.1` și valorile din primul tabel, cu bootstrap-ul eliminat după aprobarea administratorului. |
| Build API token       | Tokenul din **Builds → API token**, autorizat pentru deploy în contul Worker-ului și pentru ruta de domeniu dacă folosești una                                    |

Dacă activezi filtre pentru build, include `apps/web/**`, `packages/**`, `package.json`, `bun.lock` și `turbo.json`. [Căi urmărite de Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/build-watch-paths/)

Păstrează secretele aplicației în Worker. În **Build variables and secrets** setezi valorile care intră în build, conform tabelului. Verifică primul build din Git și repetă verificarea autentificării și a conexiunii ANAF pentru a confirma păstrarea secretelor de runtime. [Configurarea Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [Versiunile din imaginea de build](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/)

Deploy-ul din Git publică aplicația și trigger-ele. Pentru o schimbare ulterioară de schemă, generează migrarea, probeaz-o local și aplic-o explicit cu `bun run db:migrate:prod` înainte de a publica pe `main` codul care o cere. Cât timp versiunea precedentă servește trafic, păstrează schema compatibilă cu ea. Un rollback de versiune Worker schimbă codul și configurația acelei versiuni. D1 și R2 își păstrează modificările de date.

## Bază locală după consolidare

Migrarea inițială este pentru baze goale. Pentru o bază nouă de lucru, pornește într-un director separat. Directorul vechi rămâne disponibil cu datele sale.

```sh
export SOLIVRA_STATE_DIR=.wrangler/state-initial
bun run db:migrate:local
bun run dev
```

Pentru testele Playwright, dacă `.cloudflare/state/e2e` conține deja istoricul precedent, mută directorul într-o copie temporară înainte de prima rulare cu schema consolidată. Playwright își va crea o bază de test nouă.
