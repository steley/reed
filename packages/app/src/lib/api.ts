import type {
  Article,
  ArticleListItem,
  Feed,
  Folder,
  NewFeed,
  NewFolder,
  RefreshResult,
  UpdateArticle,
  UpdateFeed,
  UpdateFolder,
  User,
} from "@reed/types";

/**
 * Base URL for API requests.
 * In production: same origin (Vercel serves the API and the SPA from one project).
 * In local dev: Vite proxies /api/* to scripts/dev.ts on :8787.
 */
const BASE = "/api";

/**
 * Turns a raw API/network error into plain, actionable English for the UI.
 * Unknown server messages pass through — hiding them makes debugging harder.
 */
export function friendlyError(
  err: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  const raw = err instanceof Error ? err.message : String(err);
  const known: Record<string, string> = {
    "Invalid email or password": "That email and password don't match. Try again.",
    "Email already registered": "That email already has an account. Try signing in.",
    "Password must be at least 8 characters": "Password needs at least 8 characters.",
    "Valid email and password are required": "Enter both an email and a password.",
    "Invalid invite code": "That invite code isn't right.",
    "Invalid JSON body": "The request couldn't be read. Try again.",
  };
  if (known[raw]) return known[raw];
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return "Couldn't reach the server. Check your connection.";
  }
  return raw || fallback;
}

/**
 * Invoked whenever any API call comes back 401 — App registers a callback that
 * flips the UI back to the login screen (session expired or signed out).
 */
let onUnauthorized: (() => void) | null = null;
export function setOnUnauthorized(fn: () => void): void {
  onUnauthorized = fn;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((body as { error?: string }).error ?? res.statusText);
  }

  // 204 No Content — return undefined cast to T
  if (res.status === 204) return undefined as T;

  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const authApi = {
  me(): Promise<User> {
    return request<User>("/auth/me");
  },

  login(email: string, password: string): Promise<User> {
    return request<User>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  register(email: string, password: string, code?: string): Promise<User> {
    return request<User>("/auth/register", {
      method: "POST",
      body: JSON.stringify(code ? { email, password, code } : { email, password }),
    });
  },

  logout(): Promise<void> {
    return request<void>("/auth/logout", { method: "POST" });
  },
};

// ---------------------------------------------------------------------------
// Feeds
// ---------------------------------------------------------------------------

export const feedsApi = {
  list(): Promise<Feed[]> {
    return request<Feed[]>("/feeds");
  },

  create(data: NewFeed): Promise<Feed> {
    return request<Feed>("/feeds", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  delete(id: string): Promise<void> {
    return request<void>(`/feeds/${id}`, { method: "DELETE" });
  },

  refresh(id: string): Promise<RefreshResult> {
    return request<RefreshResult>(`/feeds/${id}/refresh`, { method: "POST" });
  },

  update(id: string, data: UpdateFeed): Promise<Feed> {
    return request<Feed>(`/feeds/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },
};

// ---------------------------------------------------------------------------
// Folders
// ---------------------------------------------------------------------------

export const foldersApi = {
  list(): Promise<Folder[]> {
    return request<Folder[]>("/folders");
  },

  create(data: NewFolder): Promise<Folder> {
    return request<Folder>("/folders", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  rename(id: string, data: UpdateFolder): Promise<Folder> {
    return request<Folder>(`/folders/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  delete(id: string): Promise<void> {
    return request<void>(`/folders/${id}`, { method: "DELETE" });
  },
};

// ---------------------------------------------------------------------------
// OPML
// ---------------------------------------------------------------------------

export interface OpmlImportResult {
  feedsAdded: number;
  foldersCreated: number;
  feedsSkipped: number;
}

export const opmlApi = {
  import(text: string): Promise<OpmlImportResult> {
    return request<OpmlImportResult>("/opml", {
      method: "POST",
      headers: { "Content-Type": "text/xml" },
      body: text,
    });
  },
  // Export needs no fetch wrapper — a plain <a href="/api/opml"> triggers the
  // browser download via the Content-Disposition header.
};

// ---------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------

export const articlesApi = {
  // List responses omit `content` — fetch the full article by id when opened
  list(
    opts?: { feedId?: string; unread?: boolean; q?: string },
    signal?: AbortSignal,
  ): Promise<ArticleListItem[]> {
    const params = new URLSearchParams();
    if (opts?.feedId) params.set("feed_id", opts.feedId);
    if (opts?.unread) params.set("unread", "true");
    if (opts?.q) params.set("q", opts.q);
    const qs = params.size > 0 ? `?${params.toString()}` : "";
    return request<Article[]>(`/articles${qs}`, signal ? { signal } : undefined);
  },

  get(id: string): Promise<Article> {
    return request<Article>(`/articles/${id}`);
  },

  readAll(feedId?: string): Promise<{ marked: number }> {
    return request<{ marked: number }>("/articles/read-all", {
      method: "POST",
      body: JSON.stringify(feedId ? { feedId } : {}),
    });
  },

  update(id: string, data: UpdateArticle): Promise<Article> {
    return request<Article>(`/articles/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },
};
