import type { ArticleListItem, Feed } from "@reed/types";
import { useEffect } from "react";
import {
  cleanSummary,
  feedDisplayName,
  highlightParts,
  relativeTime,
  sortArticles,
} from "../lib/display.ts";
import { Filter, Help, Inbox, MarkAllRead, PanelLeft, Refresh, Search, Sort } from "./icons.tsx";

/** Render `text` with the search tokens wrapped in <mark>. */
function Highlight({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  return (
    <>
      {highlightParts(text, query).map((part, i) =>
        part.hit ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: static segments re-derived every render, never reordered
          <mark key={i} className="rounded-[2px] bg-accent/20 text-inherit">
            {part.text}
          </mark>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: static segments re-derived every render, never reordered
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}

interface Props {
  articles: ArticleListItem[];
  isLoading: boolean;
  selectedArticleId: string | null;
  selectedFeed: Feed | null;
  feedsById: Record<string, Feed>;
  isRefreshing: boolean;
  sortAsc: boolean;
  unreadOnly: boolean;
  searchQuery: string;
  onSearchChange(query: string): void;
  // Toggle the sidebar: collapses/restores it on desktop, opens the drawer on
  // mobile (the App-side handler picks the right behavior per breakpoint)
  onToggleSidebar(): void;
  onSelectArticle(id: string): void;
  onToggleSort(): void;
  onToggleUnread(): void;
  onMarkAllRead(): void;
  onRefresh(): void;
  onAddFeed(): void;
  onImportOpml(): void;
  onOpenHelp(): void;
}

export function ArticleList({
  articles,
  isLoading,
  selectedArticleId,
  selectedFeed,
  feedsById,
  isRefreshing,
  sortAsc,
  unreadOnly,
  searchQuery,
  onSearchChange,
  onToggleSidebar,
  onSelectArticle,
  onToggleSort,
  onToggleUnread,
  onMarkAllRead,
  onRefresh,
  onAddFeed,
  onImportOpml,
  onOpenHelp,
}: Props) {
  const sorted = sortArticles(articles, sortAsc);
  const hasUnread = articles.some((a) => a.read === 0);
  const isSearching = searchQuery.trim().length > 0;
  const noFeeds = Object.keys(feedsById).length === 0;

  // Keep the selected card visible when keyboard navigation moves the selection
  useEffect(() => {
    if (!selectedArticleId) return;
    document
      .querySelector(`[data-article-id="${selectedArticleId}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedArticleId]);

  return (
    <div className="flex h-full min-w-0 flex-col bg-canvas">
      {/* Header */}
      <header className="flex items-center gap-2 border-b border-line px-4 py-3.5 md:px-5">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          title="Toggle sidebar"
          className="-ml-1 rounded-lg p-1.5 text-ink-3 hover:bg-card hover:text-ink"
        >
          <PanelLeft width={17} height={17} />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight">
          {selectedFeed ? feedDisplayName(selectedFeed) : "All articles"}
          <span className="ml-2 text-[13px] font-normal text-ink-3 tabular-nums">
            {articles.length}
          </span>
        </h1>
        {hasUnread && (
          <button
            type="button"
            onClick={onMarkAllRead}
            aria-label="Mark all as read"
            title="Mark all as read"
            className="rounded-lg p-1.5 text-ink-3 transition-colors hover:bg-card hover:text-ink"
          >
            <MarkAllRead width={15} height={15} />
          </button>
        )}
        <button
          type="button"
          onClick={onToggleUnread}
          aria-pressed={unreadOnly}
          aria-label="Toggle unread filter"
          title={unreadOnly ? "Showing unread only" : "Showing all articles"}
          className={`rounded-lg p-1.5 transition-colors hover:bg-card hover:text-ink ${
            unreadOnly ? "text-accent" : "text-ink-3"
          }`}
        >
          <Filter width={15} height={15} />
        </button>
        <button
          type="button"
          onClick={onToggleSort}
          aria-label="Toggle sort order"
          title={sortAsc ? "Oldest first" : "Newest first"}
          className="rounded-lg p-1.5 text-ink-3 transition-colors hover:bg-card hover:text-ink"
        >
          <Sort width={15} height={15} className={sortAsc ? "" : "rotate-180"} />
        </button>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh"
          title="Refresh (r)"
          disabled={isRefreshing}
          className="rounded-lg p-1.5 text-ink-3 transition-colors hover:bg-card hover:text-ink disabled:opacity-40"
        >
          <Refresh width={15} height={15} className={isRefreshing ? "animate-spin" : ""} />
        </button>
        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Shortcuts and tips"
          title="Shortcuts & tips"
          className="rounded-lg p-1.5 text-ink-3 transition-colors hover:bg-card hover:text-ink"
        >
          <Help width={15} height={15} />
        </button>
      </header>

      {/* Search */}
      <div className="border-b border-line px-4 py-2 md:px-5">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search articles"
          aria-label="Search articles"
          className="w-full rounded-lg bg-card px-3 py-1.5 text-[13px] text-ink outline-none placeholder:text-ink-3 focus:ring-1 focus:ring-accent/50"
        />
      </div>

      {/* Cards */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sorted.length === 0 ? (
          isLoading ? (
            <div className="flex h-full items-center justify-center px-6">
              <p className="text-sm text-ink-3">Loading…</p>
            </div>
          ) : isSearching ? (
            <div className="flex h-full flex-col items-center justify-center px-8 text-center">
              <Search width={30} height={30} className="text-line" />
              <p className="mt-3 text-sm font-medium text-ink-2">No matches</p>
              <p className="mt-1.5 max-w-[220px] text-[13px] leading-relaxed text-ink-3">
                Nothing found for "{searchQuery.trim()}". Try a different search.
              </p>
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="mt-4 rounded-lg border border-line px-3 py-1.5 text-[13px] text-ink-2 transition-colors hover:border-accent hover:text-ink"
              >
                Clear search
              </button>
            </div>
          ) : noFeeds ? (
            <div className="flex h-full flex-col items-center justify-center px-8 text-center">
              <Inbox width={34} height={34} className="text-line" />
              <p className="mt-3 text-[15px] font-semibold text-ink">Nothing here yet</p>
              <p className="mt-1.5 max-w-[240px] text-[13px] leading-relaxed text-ink-3">
                Add a feed, or bring your subscriptions over from another reader.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onAddFeed}
                  className="rounded-lg bg-accent px-3.5 py-2 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
                >
                  Add feed
                </button>
                <button
                  type="button"
                  onClick={onImportOpml}
                  className="rounded-lg border border-line px-3.5 py-2 text-[13px] text-ink-2 transition-colors hover:border-accent hover:text-ink"
                >
                  Import OPML
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-8 text-center">
              <Inbox width={30} height={30} className="text-line" />
              <p className="mt-3 text-sm font-medium text-ink-2">You're all caught up</p>
              <p className="mt-1.5 max-w-[220px] text-[13px] leading-relaxed text-ink-3">
                No unread articles here. Turn off the unread filter to see everything.
              </p>
            </div>
          )
        ) : (
          <ul>
            {sorted.map((article) => {
              const selected = article.id === selectedArticleId;
              const unread = article.read === 0;
              const feed = feedsById[article.feedId];
              const summary = cleanSummary(article.summary);
              return (
                <li key={article.id}>
                  <button
                    type="button"
                    data-article-id={article.id}
                    onClick={() => onSelectArticle(article.id)}
                    className={`relative block w-full border-b border-line/70 px-4 py-3.5 text-left transition-colors md:px-5 ${
                      selected ? "bg-card" : "hover:bg-card/50"
                    }`}
                  >
                    {selected && (
                      <span className="absolute inset-y-0 left-0 w-[2.5px] bg-accent" aria-hidden />
                    )}
                    <div className="flex items-start gap-2">
                      <h2
                        className={`min-w-0 flex-1 text-[14px] leading-snug ${
                          unread ? "font-semibold text-ink" : "font-normal text-ink-2"
                        }`}
                      >
                        <Highlight text={article.title ?? "(untitled)"} query={searchQuery} />
                      </h2>
                      {unread && (
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                      )}
                    </div>
                    {summary && (
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-2">
                        <Highlight text={summary} query={searchQuery} />
                      </p>
                    )}
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-3">
                      {!selectedFeed && feed && (
                        <>
                          <span className="truncate">{feedDisplayName(feed)}</span>
                          <span aria-hidden>·</span>
                        </>
                      )}
                      <span className="shrink-0 tabular-nums">
                        {relativeTime(article.publishedAt)}
                      </span>
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
