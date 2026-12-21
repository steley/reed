# Reed — Agent Guide

Personal RSS reader: Vercel (Hono API + React SPA, one project), Neon Postgres (neon-http), GitHub Actions hourly refresh, React 19 + Vite + Tailwind v4, pnpm workspaces, Drizzle, Biome, Vitest. Multi-user since 2026-10-11. Read `WORKLOG.md` before tasks for rationale; source is authoritative for UI detail; `docs/AGENTS-DETAIL.md` has quick-lookup tables.

## Agent rules (mandatory)
1. Update `WORKLOG.md` before every commit (what changed, decisions, dead ends).
2. Update this file before every commit when conventions/decisions change.
3. Never commit without pre-commit passing (lint → type-check → tests → api-freshness); never `--no-verify`.
4. Conventional Commits prefix: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`.
5. **No private infra identifiers.** Public repo — no real domains/hosts/IPs/account IDs in tracked files or commit messages; say "the production domain". Real values in env/deploy config only.

## Layout
`@reed/types` canonical types — import, never redefine. `@reed/worker` Hono API + Drizzle + RSS + refresh scripts. `@reed/app` React SPA → `dist/`. `@reed/cli` phase 3, unscaffolded. `api/index.js` GENERATED from `worker/src/vercel-entry.ts` via `pnpm build:api` — never hand-edit; commit the regenerated bundle with worker changes (pre-commit fails if stale); Biome excludes `api/**`.

## Hard rules
- **DB:** neon-http = one stateless HTTPS query/request; no transactions, no dialect-specific upserts (`refreshFeed()` select-then-write); config via `DATABASE_URL` only.
- **RSS parse:** `htmlEntities: true` in `parse.ts` + `opml.ts`; `maxTotalExpansions=5_000_000` (5 MB cap); `parseFeed()` throws the real parser message, `null` only for parseable non-RSS/Atom — never swallow an exception as "unrecognized format".
- **Migrations:** `drizzle-kit generate` → SQL in `worker/drizzle/` → `db:migrate`. Never hand-edit generated SQL; DDL lives only there (`ddl.ts` splits on `--> statement-breakpoint`). Hand-written SQL (e.g. `0001_pg_trgm.sql` CREATE EXTENSION) also needs a `_journal.json` entry. No `patches/` dir.
- **Auth:** HS256 JWT (`AUTH_SECRET`) in `reed_session` cookie or `Authorization: Bearer`; `requireAuth` on feeds/folders/articles/opml only — health/auth public. **Every query filters by `c.get("userId")`**; single-row endpoints check ownership in the WHERE clause (IDOR). Uniqueness per-user: feeds `(user_id,url)`, folders `(user_id,name)`; email global. First registration claims `legacy` rows; don't delete the `legacy` user while legacy data exists.
- **Search:** `GET /api/articles?q=` → `ILIKE '%token%'` on `articles.title/summary/content`, GIN `gin_trgm_ops` (`idx_articles_search`, needs `pg_trgm`); tokens AND; escape `%`/`_`/`\`.
- **Refresh:** hourly `37 * * * *` (`refresh.yml`) → `pnpm --filter @reed/worker refresh` → `runCron()` (`Promise.allSettled`, exit 1 if any feed fails). Full-text: only NEW articles with body <500 chars via `extractFullText()` (Readability+linkedom, pool 4); **never re-crawl on upsert; stored `content` never shrinks** (keep longer of feed vs stored). Article pages use exported `fetchWithGuards(url, accept)`. Backfill: `pnpm --filter @reed/worker backfill`.
- **SSRF:** feed URLs untrusted. `assertFetchableUrl()` + `assertPublicHost()` before every hop: http(s) only, DNS host rejected if loopback/private/link-local/CGNAT, literal IPs checked, redirects manual (max 5), 10s timeout, 5 MB body. Same at `POST /api/feeds`; OPML bodies ≤4 MB. Private/localhost refused — use public URL or tunnel.
- **Retention/ownership:** `refreshFeed()` prunes >90 days keyed on `createdAt` (not `publishedAt`), scoped to the feed; `articles` unique per `(feed_id,url)` — two users on the same feed get separate copies/read state, never URL-only.
- **Errors:** `{ error: string }` JSON; never throw to client; real error only in server logs.

## Data model
Four tables: `users`, `folders`, `feeds`, `articles` — all scoped by `user_id` (see Auth/ownership above). IDs `crypto.randomUUID()`; timestamps Unix ms (`bigint`); `read` is `integer` 0/1. Columns in `worker/src/db/schema.ts`; migrations in `worker/drizzle/`.

## REST API (`/api`)
All require session except `GET /api/health` + auth endpoints; 401 → login screen. Routes: `/api/auth/{register,login,logout,me}`, `/api/feeds`, `/api/folders`, `/api/articles`, `/api/opml` (full verb/path table in `docs/AGENTS-DETAIL.md` + source). Notable: `GET /api/articles` omits `content` (fetch full via `/api/articles/:id` on open); params `feed_id`, `folder_id`, `unread=true`, `q`. OPML import is additive, URL/name dedupe, no fetch triggered.

## Frontend conventions (traps)
- **Tokens:** semantic CSS vars in `app.css` (`--color-canvas/panel/card/line/ink/ink-2/ink-3/accent/danger`) via CSS `light-dark()` (`bg-canvas`, `text-ink-2`); never raw Tailwind palette colors nor `dark:` prefixes. Dark mode via `style.colorScheme`, key `reed-theme`, default light. No component library — hand-rolled `src/components/`, inline icons in `icons.tsx`.
- **Brand mark:** canonical `app/public/favicon.svg`; `logo.svg` transparent; `ReedMark` in `icons.tsx` inline — change all three together; bump `?v=` in `index.html`. Rasterization recipe in `WORKLOG.md`.
- **Article HTML:** `renderArticleHtml(raw, baseUrl?)` (`lib/render.ts`) single entry → `sanitizeArticleHtml(html, baseUrl?)` (`lib/sanitize.ts`, DOMPurify) → the ONLY `dangerouslySetInnerHTML` sink (`ArticleReader`, which passes `article.url` as baseUrl); never add a second. Tests use **jsdom** (happy-dom breaks DOMPurify). Sanitize forces `referrerpolicy="no-referrer"` on `<img>` and, when a baseUrl is given, resolves relative `srcset` URLs on `<source>`/`<img>` against it (backend `absolutizeUrls()` only handles `img[src]`/`a[href]`; a `<picture>`'s relative WebP `<source>` would otherwise 404 against the reader origin). Typography `.article-body`, never Tailwind `prose`.
- **List payloads omit `content`:** state holds `ArticleListItem[]` (`Omit<Article,"content">`); open fetches full via `articlesApi.get(id)`. Never widen a list select to `db.select().from(articles)`.
- **Layout/auth:** sidebar (w-64, mobile drawer), list (`md:w-[380px]`), reader (flex-1); no router. Context menus render **outside `<aside>`** (its transform is the containing block for `position: fixed`). `GET /api/auth/me` on mount (`authed: boolean|null` → null renders nothing), unauth → `Login.tsx`; ANY 401 flips to login via `setOnUnauthorized`; same-origin cookies — no token handling in `request()`.
- **Sort/keyboard:** client `publishedAt ?? createdAt`, newest-first; nav + list MUST share `sortArticles()` (`lib/display.ts`) — never sort twice.
- **Unread:** `unreadList` from dedicated `articlesApi.list({unread:true})` — never derive counts from view-scoped `articles`; unread-only filter default ON.
- **Feedback:** `friendlyError()` (`lib/api.ts`) localizes errors; destructive actions use `ConfirmDialog.tsx` (never `window.confirm`) with ~6s deferred delete + Undo via `commitTimer`.
- **Search:** every keystroke refetches `articlesApi.list({feedId,q})`; no debounce; AbortController cancels prior. `feeds.last_error` → sidebar red dot; no server-side favicon scraping.

## General conventions
Named exports only (except `vite.config.ts`); `kebab-case.ts`, colocated `foo.test.ts`; types from `@reed/types`; Drizzle query builder, raw `sql` tag only when necessary; `crypto.randomUUID()` IDs; Unix ms timestamps.

## Env vars & commands
Env: `DATABASE_URL` (Neon), `TEST_DATABASE_URL` (throwaway Neon branch, tests TRUNCATE; unset → DB tests skip), `AUTH_SECRET` (`openssl rand -hex 32`), `SIGNUP_CODE` (optional invite code).
Commands: `pnpm install` · `pnpm dev` (API :8787, Vite proxies `/api/*`) · `pnpm --filter @reed/app dev` · `pnpm test:run` · `pnpm type-check` · `pnpm build:api` (after worker changes) · `pnpm --filter @reed/worker db:generate|db:migrate|refresh|backfill|db:studio` · `pnpm deploy`.

## Pre-commit (Husky) & CI
lint-staged (Biome on staged ts/tsx/js/jsx) → type-check → tests → api-freshness (`git diff --exit-code api/index.js`); fix stale: `pnpm build:api`, stage, recommit. CI (`.github/workflows/ci.yml`) same on push/PR.

## Status
Phases 1-2 complete; phase 3 auth shipped 2026-10-11, CLI unscaffolded.
