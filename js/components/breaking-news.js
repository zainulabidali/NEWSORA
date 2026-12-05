import { fetchBreakingNewsTicker } from "../services/news-service.js";
import { escapeHtml, getArticleUrl } from "../utils/helpers.js";

export async function renderBreakingTicker(targetId = "kp-breaking-root") {
  const root = document.getElementById(targetId);
  if (!root) return;

  try {
    const items = await fetchBreakingNewsTicker(8);
    if (!items.length) {
      root.innerHTML = "";
      return;
    }

    const linksHtml = items
      .map((item) => {
        const title = escapeHtml(item.title || item.headline || "");
        const url = item.slug ? getArticleUrl(item) : (item.linkUrl || "#");
        return `<a href="${url}" class="kp-ticker-item"><i class="bi bi-chevron-double-right small"></i> ${title}</a>`;
      })
      .join("");

    // Duplicate items for seamless CSS marquee loop
    root.innerHTML = `
      <div class="kp-breaking-bar">
        <div class="container d-flex align-items-center px-0 px-md-3">
          <div class="kp-breaking-label">
            <span class="kp-live-dot"></span> Breaking
          </div>
          <div class="kp-ticker-viewport">
            <div class="kp-ticker-track">
              ${linksHtml}
              ${linksHtml}
            </div>
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    console.warn("Breaking ticker skipped:", err.message);
  }
}
