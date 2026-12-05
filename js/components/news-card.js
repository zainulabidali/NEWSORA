import {
  DEFAULT_PLACEHOLDER_IMAGE,
  escapeHtml,
  getArticleUrl,
  stripHtml,
  timeAgo
} from "../utils/helpers.js";

/**
 * Standard editorial news card.
 */
export function createNewsCardHtml(article, categoryMap = {}) {
  const img = escapeHtml(article.thumbnailImage || article.featuredImage || DEFAULT_PLACEHOLDER_IMAGE);
  const url = getArticleUrl(article);
  const catName = escapeHtml(categoryMap[article.categoryId]?.name || article.categoryId || "News");
  const title = escapeHtml(article.title);
  const excerpt = escapeHtml(article.subtitle || stripHtml(article.content || "").slice(0, 110));
  const timeStr = timeAgo(article.publishedAt || article.createdAt);
  const reporter = escapeHtml(article.reporterName || "KeralaPulse Desk");

  return `
    <article class="kp-card">
      <a href="${url}" class="kp-card-media">
        <img src="${img}" alt="${title}" loading="lazy" onerror="this.src='${DEFAULT_PLACEHOLDER_IMAGE}'">
      </a>
      <div class="kp-card-body">
        <div>
          <span class="kp-badge-cat">${catName}</span>
          ${article.isBreaking ? '<span class="badge text-bg-danger ms-1">BREAKING</span>' : ""}
        </div>
        <h3 class="kp-card-title">
          <a href="${url}">${title}</a>
        </h3>
        ${excerpt ? `<p class="kp-card-excerpt">${excerpt}</p>` : ""}
        <div class="kp-card-meta">
          <span><i class="bi bi-person me-1"></i>${reporter}</span>
          <span><i class="bi bi-clock me-1"></i>${timeStr}</span>
        </div>
      </div>
    </article>
  `;
}

/**
 * Hero featured article card.
 */
export function createHeroCardHtml(article, categoryMap = {}) {
  const img = escapeHtml(article.featuredImage || DEFAULT_PLACEHOLDER_IMAGE);
  const url = getArticleUrl(article);
  const catName = escapeHtml(categoryMap[article.categoryId]?.name || article.categoryId || "Featured");
  const title = escapeHtml(article.title);
  const subtitle = escapeHtml(article.subtitle || "");
  const timeStr = timeAgo(article.publishedAt || article.createdAt);

  return `
    <article class="kp-hero-card">
      <img src="${img}" alt="${title}" onerror="this.src='${DEFAULT_PLACEHOLDER_IMAGE}'">
      <div class="kp-hero-overlay">
        <div>
          <span class="badge text-bg-danger me-2">TOP STORY</span>
          <span class="badge text-bg-light text-dark">${catName}</span>
        </div>
        <a href="${url}">
          <h1 class="kp-hero-title">${title}</h1>
        </a>
        ${subtitle ? `<p class="mb-2 text-light opacity-75 d-none d-md-block">${subtitle}</p>` : ""}
        <div class="small text-light opacity-75">
          <span><i class="bi bi-person me-1"></i>${escapeHtml(article.reporterName || "KeralaPulse Desk")}</span>
          <span class="mx-2">&bull;</span>
          <span><i class="bi bi-clock me-1"></i>${timeStr}</span>
        </div>
      </div>
    </article>
  `;
}

/**
 * Compact horizontal list item (for Trending / Sidebar / Related).
 */
export function createCompactCardHtml(article, rank = null) {
  const img = escapeHtml(article.thumbnailImage || article.featuredImage || DEFAULT_PLACEHOLDER_IMAGE);
  const url = getArticleUrl(article);
  const title = escapeHtml(article.title);
  const timeStr = timeAgo(article.publishedAt || article.createdAt);

  return `
    <article class="kp-compact-item">
      ${rank !== null ? `<span class="fw-bold text-danger fs-5 lh-1 pt-1" style="min-width: 20px;">${rank}</span>` : ""}
      <a href="${url}" class="kp-compact-thumb">
        <img src="${img}" alt="${title}" loading="lazy" onerror="this.src='${DEFAULT_PLACEHOLDER_IMAGE}'">
      </a>
      <div class="flex-grow-1">
        <h4 class="kp-compact-title">
          <a href="${url}">${title}</a>
        </h4>
        <div class="small text-muted">${timeStr}</div>
      </div>
    </article>
  `;
}

/**
 * Loading skeleton grid to prevent CLS (Cumulative Layout Shift).
 */
export function renderSkeletonCards(count = 6) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="col">
        <div class="kp-card p-2">
          <div class="kp-skeleton mb-2" style="aspect-ratio: 16/9;"></div>
          <div class="kp-skeleton mb-2" style="height: 18px; width: 35%;"></div>
          <div class="kp-skeleton mb-2" style="height: 22px; width: 95%;"></div>
          <div class="kp-skeleton" style="height: 16px; width: 70%;"></div>
        </div>
      </div>
    `
    )
    .join("");
}
