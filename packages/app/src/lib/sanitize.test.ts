// @vitest-environment jsdom
// (happy-dom's DOM implementation misparses template content — DOMPurify
// officially supports jsdom, so the tests run there.)
import { describe, expect, it } from "vitest";
import { sanitizeArticleHtml } from "./sanitize.ts";

describe("sanitizeArticleHtml", () => {
  it("keeps ordinary formatting HTML", () => {
    const html = sanitizeArticleHtml(
      '<p>Hi <strong>there</strong></p><a href="https://x.com">x</a>',
    );
    expect(html).toContain("<p>");
    expect(html).toContain("<strong>there</strong>");
    expect(html).toContain('href="https://x.com"');
  });

  it("strips <script> tags", () => {
    const html = sanitizeArticleHtml("<p>ok</p><script>alert(1)</script>");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("alert(1)");
  });

  it("strips event-handler attributes", () => {
    const html = sanitizeArticleHtml('<img src="https://x.com/i.png" onerror="alert(1)">');
    expect(html).not.toContain("onerror");
  });

  it("neutralizes javascript: URLs in links and images", () => {
    const html = sanitizeArticleHtml('<a href="javascript:alert(1)">click</a>');
    expect(html).not.toContain("javascript:");
    const img = sanitizeArticleHtml('<img src="javascript:alert(1)">');
    expect(img).not.toContain("javascript:");
  });

  it("strips svg onload vectors", () => {
    const html = sanitizeArticleHtml('<svg onload="alert(1)"><circle/></svg>');
    expect(html).not.toContain("onload");
  });

  it("opens all links in a new tab with noopener", () => {
    const html = sanitizeArticleHtml(
      '<p><a href="https://a.com">A</a> <a href="/relative">B</a></p>',
    );
    expect(html.match(/target="_blank"/g)).toHaveLength(2);
    expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
  });

  it("forces new-tab attributes even when the source claims its own target", () => {
    const html = sanitizeArticleHtml('<a href="https://a.com" target="_self">A</a>');
    expect(html).toContain('target="_blank"');
    expect(html).not.toContain("_self");
  });

  it("suppresses the Referer on images so hotlink-protected hosts serve them", () => {
    const html = sanitizeArticleHtml(
      '<p><img src="https://img.example.com/a.webp" loading="lazy"></p>',
    );
    expect(html).toContain('referrerpolicy="no-referrer"');
    expect(html).toContain('src="https://img.example.com/a.webp"');
  });

  it("overrides a source-declared referrer policy on images", () => {
    const html = sanitizeArticleHtml(
      '<img src="https://x.com/i.png" referrerpolicy="strict-origin">',
    );
    expect(html).toContain('referrerpolicy="no-referrer"');
    expect(html).not.toContain("strict-origin");
  });

  it("does not touch links with a referrer policy", () => {
    const html = sanitizeArticleHtml('<a href="https://a.com">A</a>');
    expect(html).not.toContain("referrerpolicy");
  });

  it("resolves relative srcset against the article URL", () => {
    const html = sanitizeArticleHtml(
      '<picture><source srcset="/img/posts/a.hero.webp?v=61" type="image/webp"><img src="https://x.com/img/posts/a.png?v=61"></picture>',
      "https://x.com/posts/a.html",
    );
    expect(html).toContain('srcset="https://x.com/img/posts/a.hero.webp?v=61"');
    expect(html).not.toContain('srcset="/img/posts');
  });

  it("resolves relative srcset on img[srcset] too", () => {
    const html = sanitizeArticleHtml(
      '<img srcset="images/a.png 1x, images/b.png 2x">',
      "https://x.com/posts/a.html",
    );
    expect(html).toContain(
      'srcset="https://x.com/posts/images/a.png 1x, https://x.com/posts/images/b.png 2x"',
    );
  });

  it("keeps absolute srcset URLs and descriptors intact", () => {
    const html = sanitizeArticleHtml(
      '<source srcset="https://cdn.example.com/a.webp 640w, /img/b.webp 320w">',
      "https://x.com/posts/a.html",
    );
    expect(html).toContain(
      'srcset="https://cdn.example.com/a.webp 640w, https://x.com/img/b.webp 320w"',
    );
  });

  it("leaves relative srcset untouched when no base URL is given", () => {
    const html = sanitizeArticleHtml('<source srcset="/img/a.webp">');
    expect(html).toContain('srcset="/img/a.webp"');
  });

  it("does not leak the base URL into the next sanitize call", () => {
    sanitizeArticleHtml('<img src="/a.png">', "https://x.com/posts/a.html");
    const html = sanitizeArticleHtml('<source srcset="/img/b.webp">');
    expect(html).toContain('srcset="/img/b.webp"');
  });
});
