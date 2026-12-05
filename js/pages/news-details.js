import { renderHeader } from "../components/header.js";
import { renderFooter } from "../components/footer.js";
import { renderAdSlot } from "../components/advertisement.js";
import { createNewsCardHtml, createCompactCardHtml } from "../components/news-card.js";
import {
  fetchNewsBySlugOrId,
  fetchRelatedNews,
  fetchTrendingNews
} from "../services/news-service.js";
import { fetchActiveCategories } from "../services/category-service.js";
import { trackArticleView } from "../services/analytics-service.js";
import { updatePageSeo, injectNewsStructuredData } from "../utils/seo.js";
import { buildShareUrls, copyArticleLink, nativeShare } from "../utils/share.js";
import { sanitizeHtml } from "../utils/validation.js";
import {
  DEFAULT_PLACEHOLDER_IMAGE,
  escapeHtml,
  estimateReadingTime,
  formatDate,
  getCategoryUrl,
  resolvePublicUrl
} from "../utils/helpers.js";

function extractSlugFromUrl() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("slug")) return params.get("slug");
  if (params.get("id")) return params.get("id");
  const match = window.location.pathname.match(/\/news\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function getEmbedUrl(videoUrl = "") {
  if (!videoUrl) return "";
  try {
    const u = new URL(videoUrl);
    if (u.hostname.includes("youtube.com") && u.searchParams.get("v")) {
      return `https://www.youtube-nocookie.com/embed/${u.searchParams.get("v")}`;
    }
    if (u.hostname === "youtu.be") {
      return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}`;
    }
    if (u.hostname.includes("vimeo.com")) {
      return `https://player.vimeo.com/video/${u.pathname.replace(/\D/g, "")}`;
    }
  } catch {
    return "";
  }
  return "";
}

async function initNewsDetails() {
  const slugOrId = extractSlugFromUrl();
  const root = document.getElementById("kp-article-root");

  await Promise.all([
    renderHeader("kp-header-root"),
    renderFooter("kp-footer-root")
  ]);

  renderAdSlot("ad-article-top", "article_top");
  renderAdSlot("ad-article-sidebar", "desktop_sidebar");

  if (!slugOrId) {
    if (root) {
      root.innerHTML = `<div class="alert alert-warning">Article not specified. <a href="${resolvePublicUrl("/")}" class="alert-link">Return to Home</a>.</div>`;
    }
    return;
  }

  try {
    const [article, categories, trending] = await Promise.all([
      fetchNewsBySlugOrId(slugOrId),
      fetchActiveCategories(),
      fetchTrendingNews(5)
    ]);

    const categoryMap = Object.fromEntries(categories.map((c) => [c.slug || c.id, c]));

    const trendingEl = document.getElementById("kp-article-trending");
    if (trendingEl) {
      trendingEl.innerHTML = trending.map((item, idx) => createCompactCardHtml(item, idx + 1)).join("");
    }

    if (!article) {
      if (root) {
        root.innerHTML = `
          <div class="p-5 bg-light border rounded-3 text-center">
            <h1 class="h3 fw-bold">Article Not Found</h1>
            <p class="text-muted">This story may have been unpublished or moved.</p>
            <a href="${resolvePublicUrl("/")}" class="btn btn-dark btn-sm">Back to Homepage</a>
          </div>
        `;
      }
      return;
    }

    const catName = categoryMap[article.categoryId]?.name || article.categoryId || "News";
    const canonicalUrl = `${window.location.origin}/news/${encodeURIComponent(article.slug || article.id)}`;

    updatePageSeo({
      title: article.seoTitle || article.title,
      description: article.seoDescription || article.subtitle,
      canonicalUrl,
      image: article.featuredImage,
      type: "article",
      section: catName,
      publishedTime: article.publishedAt?.toDate ? article.publishedAt.toDate().toISOString() : undefined,
      modifiedTime: article.updatedAt?.toDate ? article.updatedAt.toDate().toISOString() : undefined
    });
    injectNewsStructuredData(article, catName);
    trackArticleView(article.id, article.categoryId);

    const shareUrls = buildShareUrls({ title: article.title, url: canonicalUrl });
    const safeBody = sanitizeHtml(article.content || "");
    const embedSrc = getEmbedUrl(article.videoUrl);
    const readMins = estimateReadingTime(safeBody);

    root.innerHTML = `
      <nav aria-label="breadcrumb" class="mb-2">
        <ol class="breadcrumb small">
          <li class="breadcrumb-item"><a href="${resolvePublicUrl("/")}">Home</a></li>
          <li class="breadcrumb-item"><a href="${getCategoryUrl(article.categoryId)}">${escapeHtml(catName)}</a></li>
          <li class="breadcrumb-item active text-truncate" style="max-width: 240px;" aria-current="page">${escapeHtml(article.title)}</li>
        </ol>
      </nav>

      <header class="kp-article-header">
        <a href="${getCategoryUrl(article.categoryId)}" class="kp-badge-cat">${escapeHtml(catName)}</a>
        ${article.isBreaking ? '<span class="badge text-bg-danger ms-2">BREAKING</span>' : ""}
        <h1 class="kp-article-headline">${escapeHtml(article.title)}</h1>
        ${article.subtitle ? `<p class="kp-article-subtitle">${escapeHtml(article.subtitle)}</p>` : ""}

        <div class="kp-article-meta-bar">
          <span><i class="bi bi-person-circle me-1"></i><strong>${escapeHtml(article.reporterName || "KeralaPulse Desk")}</strong></span>
          ${article.location ? `<span><i class="bi bi-geo-alt me-1"></i>${escapeHtml(article.location)}</span>` : ""}
          <span><i class="bi bi-calendar3 me-1"></i>Published: ${formatDate(article.publishedAt || article.createdAt, true)}</span>
          ${article.updatedAt ? `<span><i class="bi bi-arrow-repeat me-1"></i>Updated: ${formatDate(article.updatedAt, true)}</span>` : ""}
          <span><i class="bi bi-book me-1"></i>${readMins} min read</span>
        </div>

        <div class="d-flex flex-wrap gap-2 mt-3">
          <a href="${shareUrls.whatsapp}" target="_blank" rel="noopener" class="kp-share-btn whatsapp"><i class="bi bi-whatsapp"></i> WhatsApp</a>
          <a href="${shareUrls.facebook}" target="_blank" rel="noopener" class="kp-share-btn facebook"><i class="bi bi-facebook"></i> Facebook</a>
          <a href="${shareUrls.telegram}" target="_blank" rel="noopener" class="kp-share-btn telegram"><i class="bi bi-telegram"></i> Telegram</a>
          <button type="button" class="kp-share-btn" id="kp-copy-link-btn"><i class="bi bi-link-45deg"></i> Copy Link</button>
          <button type="button" class="kp-share-btn" id="kp-native-share-btn"><i class="bi bi-share"></i> Share</button>
        </div>
      </header>

      <figure class="kp-article-figure">
        <img src="${escapeHtml(article.featuredImage || DEFAULT_PLACEHOLDER_IMAGE)}" alt="${escapeHtml(article.title)}" onerror="this.src='${DEFAULT_PLACEHOLDER_IMAGE}'">
        ${article.imageCaption ? `<figcaption class="kp-article-caption">${escapeHtml(article.imageCaption)}</figcaption>` : ""}
      </figure>

      <div id="ad-article-middle" class="my-4"></div>

      ${embedSrc ? `<div class="ratio ratio-16x9 mb-4 rounded overflow-hidden"><iframe src="${escapeHtml(embedSrc)}" title="Embedded video" allowfullscreen loading="lazy"></iframe></div>` : ""}

      <div class="kp-article-body">
        ${safeBody}
      </div>

      ${
        Array.isArray(article.tags) && article.tags.length
          ? `<div class="mt-4 pt-3 border-top">
               <span class="small fw-bold text-muted me-2">TAGS:</span>
               ${article.tags.map((t) => `<a href="${resolvePublicUrl(`/search.html?q=${encodeURIComponent(t)}`)}" class="kp-tag-pill">#${escapeHtml(t)}</a>`).join("")}
             </div>`
          : ""
      }

      <div id="ad-article-bottom" class="my-4"></div>
    `;

    document.getElementById("kp-copy-link-btn")?.addEventListener("click", () => copyArticleLink(canonicalUrl));
    document.getElementById("kp-native-share-btn")?.addEventListener("click", () =>
      nativeShare({ title: article.title, text: article.subtitle || article.title, url: canonicalUrl })
    );

    // Mobile sticky share bar
    document.body.classList.add("kp-has-mobile-share");
    const mobileBar = document.createElement("div");
    mobileBar.className = "kp-mobile-share-bar";
    mobileBar.innerHTML = `
      <a href="${shareUrls.whatsapp}" target="_blank" rel="noopener" class="btn btn-success btn-sm"><i class="bi bi-whatsapp"></i> WhatsApp</a>
      <a href="${shareUrls.telegram}" target="_blank" rel="noopener" class="btn btn-info btn-sm text-white"><i class="bi bi-telegram"></i> Telegram</a>
      <button type="button" class="btn btn-outline-dark btn-sm" id="kp-mobile-copy"><i class="bi bi-link-45deg"></i> Copy</button>
    `;
    document.body.appendChild(mobileBar);
    document.getElementById("kp-mobile-copy")?.addEventListener("click", () => copyArticleLink(canonicalUrl));

    renderAdSlot("ad-article-middle", "article_middle");
    renderAdSlot("ad-article-bottom", "article_bottom");

    // Related articles
    const related = await fetchRelatedNews(article.categoryId, article.id, 3);
    const relRoot = document.getElementById("kp-related-grid");
    if (relRoot) {
      relRoot.innerHTML = related.length
        ? related.map((r) => `<div class="col">${createNewsCardHtml(r, categoryMap)}</div>`).join("")
        : `<div class="col-12"><p class="text-muted small">No related articles found.</p></div>`;
    }
  } catch (err) {
    console.error("Error loading article:", err);
    if (root) {
      root.innerHTML = `<div class="alert alert-danger">Failed to load article. Please try again later.</div>`;
    }
  }
}

document.addEventListener("DOMContentLoaded", initNewsDetails);
