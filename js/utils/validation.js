/**
 * Strict client-side HTML sanitizer and form validator.
 * Uses DOMPurify when available on window, with a strict DOM allowlist fallback.
 */

const ALLOWED_TAGS = new Set([
  "P", "BR", "STRONG", "B", "EM", "I", "U", "S",
  "H2", "H3", "H4", "BLOCKQUOTE", "UL", "OL", "LI",
  "A", "IMG", "FIGURE", "FIGCAPTION", "IFRAME", "HR", "SPAN"
]);

const ALLOWED_IFRAME_HOSTS = [
  "www.youtube.com",
  "youtube.com",
  "www.youtube-nocookie.com",
  "player.vimeo.com",
  "www.facebook.com"
];

export function isSafeUrl(url = "") {
  try {
    const parsed = new URL(url, window.location.origin);
    return ["http:", "https:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function sanitizeHtml(dirtyHtml = "") {
  if (window.DOMPurify) {
    return window.DOMPurify.sanitize(dirtyHtml, {
      ADD_TAGS: ["iframe"],
      ADD_ATTR: ["allow", "allowfullscreen", "frameborder", "scrolling", "target", "rel"]
    });
  }

  const doc = new DOMParser().parseFromString(String(dirtyHtml), "text/html");

  const cleanNode = (node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        continue;
      }
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!ALLOWED_TAGS.has(child.tagName)) {
          child.remove();
          continue;
        }
        // Strip all event handlers and dangerous attributes
        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase();
          if (name.startsWith("on") || name === "style" || name === "srcdoc") {
            child.removeAttribute(attr.name);
          }
        }
        if (child.tagName === "A") {
          const href = child.getAttribute("href") || "";
          if (!isSafeUrl(href)) child.removeAttribute("href");
          child.setAttribute("rel", "noopener noreferrer");
        }
        if (child.tagName === "IMG") {
          const src = child.getAttribute("src") || "";
          if (!isSafeUrl(src)) {
            child.remove();
            continue;
          }
          child.setAttribute("loading", "lazy");
        }
        if (child.tagName === "IFRAME") {
          const src = child.getAttribute("src") || "";
          try {
            const u = new URL(src);
            if (!ALLOWED_IFRAME_HOSTS.includes(u.hostname)) {
              child.remove();
              continue;
            }
          } catch {
            child.remove();
            continue;
          }
        }
        cleanNode(child);
      }
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}

export function validateArticlePayload(data) {
  const errors = [];
  if (!data.title || data.title.trim().length < 8) {
    errors.push("Headline must be at least 8 characters long.");
  }
  if (!data.categoryId) {
    errors.push("Please select a category.");
  }
  if (!data.content || data.content.replace(/<[^>]*>/g, "").trim().length < 20) {
    errors.push("Article content must be at least 20 characters long.");
  }
  if (data.status === "scheduled" && !data.scheduledAt) {
    errors.push("Scheduled publish date/time is required for scheduled articles.");
  }
  return errors;
}

export function validateEmail(email = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}
