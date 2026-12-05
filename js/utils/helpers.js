export const BASE_PATH = new URL("../../", import.meta.url).pathname.replace(/\/$/, "");
export const DEFAULT_PLACEHOLDER_IMAGE = `${BASE_PATH}/public/assets/images/news-placeholder.svg`;
export const DEFAULT_OG_IMAGE = `${BASE_PATH}/public/assets/images/og-default.svg`;

/**
 * Escape HTML special characters to prevent XSS in text interpolation.
 */
export function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Strip HTML tags to create plain-text excerpts.
 */
export function stripHtml(html = "") {
  const doc = new DOMParser().parseFromString(String(html), "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

/**
 * Generate a URL-safe slug from English or Malayalam text.
 */
export function generateSlug(text = "") {
  const cleaned = String(text)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || `news-${Date.now()}`;
}

/**
 * Format Firestore Timestamp, Date, or ISO string for display.
 */
export function formatDate(value, includeTime = false) {
  if (!value) return "";
  const date = typeof value?.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const options = {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {})
  };
  return date.toLocaleDateString("en-IN", options);
}

/**
 * Format relative time (e.g., "15 mins ago", "2 hours ago").
 */
export function timeAgo(value) {
  if (!value) return "";
  const date = typeof value?.toDate === "function" ? value.toDate() : new Date(value);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(diffSec) || diffSec < 0) return formatDate(date);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return formatDate(date);
}

/**
 * Estimate reading time in minutes.
 */
export function estimateReadingTime(htmlOrText = "") {
  const words = stripHtml(htmlOrText).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

/**
 * Resolve any root-relative app path (e.g., /admin/login.html) with BASE_PATH.
 */
export function resolveAppUrl(path = "/") {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${BASE_PATH}${normalized}`;
}

/**
 * Resolve public page path for both Firebase Hosting rewrites and static servers (/public/...).
 */
export function resolvePublicUrl(path = "/") {
  const isPublicPrefix = typeof window !== "undefined" && window.location.pathname.includes("/public/");
  if (!isPublicPrefix) return `${BASE_PATH}${path.startsWith("/") ? path : `/${path}`}`;
  if (path === "/" || path === "") return `${BASE_PATH}/public/index.html`;
  if (path.startsWith("/public/")) return `${BASE_PATH}${path}`;
  return `${BASE_PATH}/public${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Build article URL using clean slug on Hosting or /public/news.html on static servers.
 */
export function getArticleUrl(article) {
  if (!article) return resolvePublicUrl("/");
  const slug = encodeURIComponent(article.slug || article.id);
  const isPublicPrefix = typeof window !== "undefined" && window.location.pathname.includes("/public/");
  return isPublicPrefix ? `${BASE_PATH}/public/news.html?slug=${slug}` : `${BASE_PATH}/news/${slug}`;
}

/**
 * Build category URL.
 */
export function getCategoryUrl(slugOrId) {
  return resolvePublicUrl(`/category.html?slug=${encodeURIComponent(slugOrId)}`);
}

/**
 * Lightweight TTL cache using memory + sessionStorage to reduce Firestore reads.
 */
const memCache = new Map();

export function getCachedData(key) {
  const now = Date.now();
  const memEntry = memCache.get(key);
  if (memEntry && memEntry.expiresAt > now) {
    return memEntry.data;
  }
  try {
    const raw = sessionStorage.getItem(`kp_cache_${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.expiresAt > now) {
        memCache.set(key, parsed);
        return parsed.data;
      }
      sessionStorage.removeItem(`kp_cache_${key}`);
    }
  } catch {
    // Ignore storage quota or private mode errors
  }
  return null;
}

export function setCachedData(key, data, ttlMs = 120000) {
  const entry = { data, expiresAt: Date.now() + ttlMs };
  memCache.set(key, entry);
  try {
    sessionStorage.setItem(`kp_cache_${key}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCacheByPrefix(prefix = "") {
  for (const key of memCache.keys()) {
    if (key.startsWith(prefix)) memCache.delete(key);
  }
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(`kp_cache_${prefix}`)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore
  }
}

/**
 * Show a temporary toast notification using Bootstrap or fallback alert.
 */
export function showToast(message, type = "info") {
  let container = document.getElementById("kp-toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "kp-toast-container";
    container.className = "toast-container position-fixed bottom-0 end-0 p-3";
    container.style.zIndex = "1080";
    document.body.appendChild(container);
  }

  const bgClass =
    type === "success" ? "text-bg-success" :
    type === "danger" || type === "error" ? "text-bg-danger" :
    type === "warning" ? "text-bg-warning" : "text-bg-dark";

  const toastEl = document.createElement("div");
  toastEl.className = `toast align-items-center ${bgClass} border-0 show`;
  toastEl.setAttribute("role", "status");
  toastEl.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${escapeHtml(message)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" aria-label="Close"></button>
    </div>
  `;
  toastEl.querySelector("button").addEventListener("click", () => toastEl.remove());
  container.appendChild(toastEl);
  setTimeout(() => toastEl.remove(), 4000);
}
