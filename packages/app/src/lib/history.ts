// Mobile browser back gesture: opening an article pushes a history entry so
// the OS swipe-back / hardware back returns to the article list instead of
// leaving the app. The URL stays unchanged; only history state drives it.
const ARTICLE_STATE = { reedArticle: true } as const;
// A distinct URL makes iOS Safari's edge swipe-back treat the entry as
// navigable history (same-URL pushState is less reliable there).
const ARTICLE_HASH = "#/article";

export type HistoryLike = Pick<History, "state" | "pushState" | "replaceState" | "back">;

export function isArticleHistoryState(state: unknown): boolean {
  return (state as { reedArticle?: boolean } | null)?.reedArticle === true;
}

export function pushArticleEntry(mobile: boolean, history: HistoryLike): void {
  if (!mobile) return;
  // Repurpose a stale article entry (e.g. after forward navigation) so two
  // adjacent article states never stack up and swallow a back gesture.
  if (isArticleHistoryState(history.state)) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  history.pushState({ ...ARTICLE_STATE }, "", ARTICLE_HASH);
}

/** Steps back past the article entry, returning false when there is none. */
export function leaveArticleEntry(history: HistoryLike): boolean {
  if (!isArticleHistoryState(history.state)) return false;
  history.back();
  return true;
}
