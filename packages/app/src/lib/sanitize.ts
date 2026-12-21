import DOMPurify from "dompurify";

/**
 * Sanitize rendered article HTML (AUDIT-001): feed content is untrusted
 * third-party input; DOMPurify strips script-bearing markup and javascript:
 * URLs while keeping ordinary formatting tags. Applied to every string that
 * reaches dangerouslySetInnerHTML.
 */

/**
 * Base URL for resolving relative image URLs in the article currently being
 * sanitized. DOMPurify hooks are global singletons and take no per-call
 * argument, so the base is stashed here just for the synchronous sanitize()
 * call and cleared immediately after. JS is single-threaded, so no other
 * sanitize can interleave. Empty when renderArticleHtml is called without an
 * article URL (e.g. in tests) — then no rewrite happens.
 */
let activeBaseUrl: string | null = null;

/**
 * Resolve a srcset attribute against the article URL. Each candidate is
 * "URL [descriptor]" (e.g. "/a.webp 1x, /b.webp 640w"); only the leading URL
 * is rewritten, descriptors are preserved. Absolute URLs and malformed
 * candidates are left untouched.
 */
function absolutizeSrcset(srcset: string, baseUrl: string): string {
  return srcset
    .split(",")
    .map((candidate) => {
      const parts = candidate.trim().split(/\s+/);
      const url = parts[0];
      if (!url) return candidate;
      try {
        parts[0] = new URL(url, baseUrl).href;
      } catch {
        return candidate;
      }
      return parts.join(" ");
    })
    .join(", ");
}

/**
 * Post-sanitize attribute fixes. DOMPurify already removed javascript: URLs
 * and unsafe attributes before this hook fires.
 *
 * - Links open in a new tab so reading is never interrupted (2026-10-16).
 * - Images suppress the Referer header (2026-12-19). Article bytes are served
 *   from the reader's origin while the image files live on the publisher's
 *   image host. Many hosts hotlink-protect by rejecting requests whose
 *   Referer is not their own site — from the reader those images 403. Sending
 *   no Referer passes the common check. Scoped to <img> so API calls and the
 *   "open original" link keep their normal Referer.
 * - Relative srcset URLs are resolved against the article URL (2026-12-21).
 *   The backend absolutizer only handles img[src]/a[href]; <picture> sources
 *   keep their relative srcset and browsers resolve them against the reader's
 *   origin, 404-ing. Rewriting here covers already-stored articles with no
 *   re-fetch. Browser picks the WebP <source> first, so a broken relative
 *   srcset hides the working <img src> fallback entirely.
 */
let hookInstalled = false;
function installElementHooks(): void {
  if (hookInstalled) return;
  hookInstalled = true;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A") {
      const anchor = node as HTMLAnchorElement;
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noopener noreferrer");
      return;
    }
    if (node.tagName === "IMG") {
      node.setAttribute("referrerpolicy", "no-referrer");
    }
    // <source srcset> and <img srcset> carry responsive image candidates.
    // Resolve relative ones now so the browser never sees a reader-origin URL.
    if ((node.tagName === "SOURCE" || node.tagName === "IMG") && activeBaseUrl) {
      const srcset = node.getAttribute("srcset");
      if (srcset) {
        node.setAttribute("srcset", absolutizeSrcset(srcset, activeBaseUrl));
      }
    }
  });
}

export function sanitizeArticleHtml(html: string, baseUrl?: string): string {
  installElementHooks();
  activeBaseUrl = baseUrl ?? null;
  try {
    return DOMPurify.sanitize(html);
  } finally {
    activeBaseUrl = null;
  }
}
