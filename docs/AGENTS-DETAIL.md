# Reed — Structured Reference

> Quick-lookup tables for things spread across multiple source files. **Not a
> decision log** — for rationale and "why", read `WORKLOG.md`; for mandatory
> rules and traps, read the root `AGENTS.md` (injected every session); for
> current UI behavior, source code is authoritative. `README.md` also covers
> deployment and the pre-commit hook.

## Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Vercel serverless functions (Node) |
| Database | Neon (PostgreSQL, `@neondatabase/serverless` neon-http) |
| ORM | Drizzle ORM + drizzle-kit |
| HTTP router | Hono (`hono/vercel` adapter for `api/index.js`) |
| RSS parsing | `fast-xml-parser` (RSS 2.0 + Atom) |
| Full-text extraction | `@mozilla/readability` + `linkedom` |
| Markdown rendering | `marked` |
| Frontend | React 19 + Vite, hand-rolled components + Tailwind v4 |
| Scheduled refresh | GitHub Actions cron (`.github/workflows/refresh.yml`) |
| CI | GitHub Actions (`.github/workflows/ci.yml`) |
| Testing | Vitest (DB tests on a throwaway Neon branch) |
| Monorepo | pnpm workspaces |
| Linter | Biome |
| Language | TypeScript strict (`strict` + `noUncheckedIndexedAccess`) |

## Data model

Four tables, all scoped by `user_id` except `articles` (scoped via `feed_id`).
Full DDL is in `packages/worker/drizzle/*.sql`; canonical types in
`packages/worker/src/db/schema.ts`.

### `users`
| Column | Type | Notes |
|--------|------|-------|
| `id` | `text` PK | `crypto.randomUUID()` |
| `email` | `text` UNIQUE NOT NULL | Login id, lowercased on write |
| `password_hash` | `text` NOT NULL | `scrypt:<salt hex>:<hash hex>` (64-byte key) |
| `created_at` | `integer` | Unix ms |

A placeholder `legacy` user row (from `drizzle/0002_multiuser.sql`, password
hash that can never verify) owns all pre-multiuser rows; the **first** real
registration claims them. Don't delete that row while legacy-owned data exists.

### `folders`
| Column | Type | Notes |
|--------|------|-------|
| `id` | `text` PK | `crypto.randomUUID()` |
| `user_id` | `text` FK → `users.id` NOT NULL | Owner |
| `name` | `text` NOT NULL | Unique **per user** (`folders_user_id_name_unique`), duplicates → `409` |
| `created_at` | `integer` | Unix ms, set on insert |

### `feeds`
| Column | Type | Notes |
|--------|------|-------|
| `id` | `text` PK | `crypto.randomUUID()` |
| `user_id` | `text` FK → `users.id` NOT NULL | Owner |
| `url` | `text` NOT NULL | RSS/Atom URL; unique **per user** (`feeds_user_id_url_unique`) |
| `title` | `text` | From feed `<title>` |
| `site_url` | `text` | From feed `<link>` |
| `description` | `text` | From feed `<description>` / `<subtitle>` |
| `image_url` | `text` | From feed `<image>` or `<itunes:image>` |
| `folder_id` | `text` FK → `folders.id` ON DELETE SET NULL | `NULL` = uncategorized |
| `last_fetched_at` | `integer` | Unix ms, updated on each successful refresh |
| `last_error` | `text` | Last failure message (≤500 chars), cleared (`null`) on success; written by `runCron()` and the manual-refresh catch path |
| `created_at` | `integer` | Unix ms, set on insert |

### `articles`
| Column | Type | Notes |
|--------|------|-------|
| `id` | `text` PK | `crypto.randomUUID()` |
| `feed_id` | `text` FK → `feeds.id` ON DELETE CASCADE | |
| `url` | `text` NOT NULL | Upsert key, unique **per feed** (`articles_feed_id_url_unique`) |
| `title` | `text` | |
| `summary` | `text` | `<description>` excerpt |
| `content` | `text` | `<content:encoded>` full body |
| `published_at` | `integer` | Unix ms |
| `read` | `integer` NOT NULL DEFAULT 0 | 0 = unread, 1 = read |
| `created_at` | `integer` | Unix ms, set on insert, NOT updated on upsert |

### Indexes
- `idx_articles_feed_id` on `articles(feed_id)`
- `idx_articles_read` on `articles(read)`
- `idx_articles_published_at` on `articles(published_at DESC)`
- `idx_articles_search` on `articles` USING gin (`title`, `summary`, `content` with `gin_trgm_ops`)
- `idx_feeds_user_id` on `feeds(user_id)`
- Unique: `users_email_unique`, `folders_user_id_name_unique`, `feeds_user_id_url_unique`, `articles_feed_id_url_unique`

Timestamps are Unix ms stored as `bigint` (exceeds int4 range); `read` stays
`integer` 0/1 so `@reed/types` and the frontend are unchanged.

## REST API

Base path `/api`. Everything requires a session (HttpOnly `reed_session` cookie
or `Authorization: Bearer <jwt>`) except `GET /api/health` and the auth
endpoints. Sessions: HS256 JWT signed with `AUTH_SECRET`, 30-day, stateless.
A 401 flips the SPA back to login. All errors: `{ error: string }`.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/auth/register` | `{ email, password }` (`code` required when `SIGNUP_CODE` set) → `201` + cookie; dup email → `409`; pw < 8 → `400`. First registration claims all `legacy` rows |
| `POST` | `/api/auth/login` | `{ email, password }` → `200` + cookie; bad credentials → `401` |
| `POST` | `/api/auth/logout` | Clears the session cookie |
| `GET` | `/api/auth/me` | → `200 { id, email }`; 401 when signed out |
| `GET` | `/api/feeds` | List the user's feeds |
| `POST` | `/api/feeds` | Add `{ url }` → `201`; non-`http(s)` URL → `400` |
| `PATCH` | `/api/feeds/:id` | Move into/out of folder `{ folderId: string \| null }` → `200` |
| `DELETE` | `/api/feeds/:id` | Delete feed + cascade articles → `204` |
| `POST` | `/api/feeds/:id/refresh` | → `200 { added, updated }` |
| `GET` | `/api/folders` | List folders |
| `POST` | `/api/folders` | Create `{ name }` → `201`; dup → `409` |
| `PATCH` | `/api/folders/:id` | Rename `{ name }` → `200` |
| `DELETE` | `/api/folders/:id` | Delete; member feeds become uncategorized → `204` |
| `GET` | `/api/articles` | List **without `content`**. Params: `feed_id`, `folder_id`, `unread=true`, `q` (case-insensitive substring over title/summary/content) |
| `GET` | `/api/articles/:id` | Full article incl. `content`; 404 if unknown |
| `PATCH` | `/api/articles/:id` | `{ read: boolean }` → `200` |
| `POST` | `/api/articles/read-all` | `{ feedId?: string }` scopes to one feed → `200 { marked }` |
| `GET` | `/api/opml` | Export all feeds as OPML 2.0 (`reed.opml` download) |
| `POST` | `/api/opml` | Import body → `200 { feedsAdded, foldersCreated, feedsSkipped }`; add-only, feeds dedupe by URL, folders by name; no fetch triggered |

## Environment variables

| Variable | Used by | Values |
|----------|---------|--------|
| `DATABASE_URL` | API, all scripts, drizzle-kit, Actions | `postgresql://...` Neon connection string |
| `TEST_DATABASE_URL` | Vitest | Throwaway Neon **branch** — tests TRUNCATE all tables; unset → DB tests skip |
| `AUTH_SECRET` | JWT signing/verification | Random string (`openssl rand -hex 32`); missing → 500 on login/verify |
| `SIGNUP_CODE` | `POST /api/auth/register` | Optional invite code; unset = open registration |

In Vercel: project env vars; in Actions: repository secrets; locally: shell export.

## Commands

```bash
pnpm install                                   # install all deps
pnpm dev                                       # API on :8787 (needs DATABASE_URL; Vite proxies /api/*)
pnpm --filter @reed/app dev                    # frontend dev server
pnpm test                                      # watch mode
pnpm test:run                                  # once (CI mode)
pnpm type-check                                # all packages + api/ entry
pnpm build                                     # frontend → dist/
pnpm build:api                                 # regenerate api/index.js after worker changes
pnpm deploy                                    # vercel deploy --prod (or just push)
pnpm --filter @reed/worker db:generate         # generate migration from schema.ts
pnpm --filter @reed/worker db:migrate          # apply to Neon (DATABASE_URL)
pnpm --filter @reed/worker db:studio           # Drizzle Studio
pnpm --filter @reed/worker refresh             # hourly refresh, manually
pnpm --filter @reed/worker backfill            # backfill full text on old articles
```

## Package layout

| Package | Contents |
|---------|----------|
| `@reed/types` | Canonical `Feed`, `Folder`, `Article`, `NewFeed`, `NewArticle` types — no runtime code |
| `@reed/worker` | Hono API, Drizzle queries, RSS fetch/parse, `scripts/{refresh,dev,backfill-fulltext}.ts` |
| `@reed/app` | React SPA → `dist/`, served by Vercel |
| `@reed/cli` | Phase 3 — not scaffolded |

Root: `api/` (generated bundle, do not edit), `.github/workflows/{refresh,ci}.yml`,
`vercel.json` (SPA fallback), `AGENTS.md` (rules), `WORKLOG.md` (decisions),
this file (structured reference).
