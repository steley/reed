import DOMPurify from "dompurify";

/**
 * Sanitize rendered article HTML (AUDIT-001): feed content is untrusted
 * third-party input; DOMPurify strips script-bearing markup and javascript:
 * URLs while keeping ordinary formatting tags. Applied to every string that
 * reaches dangerouslySetInnerHTML.
 */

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
  });
}

export function sanitizeArticleHtml(html: string): string {
  installElementHooks();
  return DOMPurify.sanitize(html);
}
