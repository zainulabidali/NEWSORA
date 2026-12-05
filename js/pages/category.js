import { renderHeader } from "../components/header.js";
import { renderFooter } from "../components/footer.js";
import { renderAdSlot } from "../components/advertisement.js";
import { createNewsCardHtml, renderSkeletonCards } from "../components/news-card.js";
import { renderPaginationControl } from "../components/pagination.js";
import { fetchPublishedNews } from "../services/news-service.js";
import { fetchCategoryBySlug, fetchActiveCategories } from "../services/category-service.js";
import { updatePageSeo } from "../utils/seo.js";
import { escapeHtml, resolvePublicUrl } from "../utils/helpers.js";

let cursor = null;
let currentSort = "latest";
let currentSlug = "";
let categoryMap = {};

function getCategorySlug() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("slug")) return params.get("slug");
  const match = window.location.pathname.match(/\/category\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : "kerala";
}

async function initCategoryPage() {
  currentSlug = getCategorySlug();

  await Promise.all([
    renderHeader("kp-header-root", currentSlug),
    renderFooter("kp-footer-root")
  ]);

  renderAdSlot("ad-cat-top", "home_top");
  renderAdSlot("ad-cat-sidebar", "desktop_sidebar");

  const grid = document.getElementById("kp-category-grid");
  if (grid) grid.innerHTML = renderSkeletonCards(6);

  const [category, allCategories] = await Promise.all([
    fetchCategoryBySlug(currentSlug),
    fetchActiveCategories()
  ]);

  categoryMap = Object.fromEntries(allCategories.map((c) => [c.slug || c.id, c]));

  const titleEl = document.getElementById("kp-cat-title");
  const descEl = document.getElementById("kp-cat-desc");
  const catName = category?.name || currentSlug;
  const catDesc = category?.description || `Latest verified news and updates from ${catName}.`;

  if (titleEl) {
    titleEl.innerHTML = `${escapeHtml(catName)} ${category?.nameMl ? `<small class="text-muted fw-normal">(${escapeHtml(category.nameMl)})</small>` : ""}`;
  }
  if (descEl) descEl.textContent = catDesc;

  updatePageSeo({
    title: `${catName} News`,
    description: catDesc,
    canonicalUrl: `${window.location.origin}/category.html?slug=${encodeURIComponent(currentSlug)}`
  });

  document.getElementById("kp-cat-sort")?.addEventListener("change", (e) => {
    currentSort = e.target.value;
    cursor = null;
    loadCategoryArticles(false);
  });

  await loadCategoryArticles(false);
}

async function loadCategoryArticles(append = false) {
  const grid = document.getElementById("kp-category-grid");
  if (!grid) return;

  try {
    const res = await fetchPublishedNews({
      pageSize: 9,
      cursor: append ? cursor : null,
      categoryId: currentSlug,
      sortBy: currentSort
    });

    cursor = res.lastDoc;
    if (!res.items.length && !append) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="p-4 bg-light border rounded text-center">
            <p class="mb-2 fw-semibold">No articles published in this category yet.</p>
            <a href="${resolvePublicUrl("/")}" class="btn btn-outline-dark btn-sm">Explore All News</a>
          </div>
        </div>
      `;
    } else {
      const html = res.items.map((a) => `<div class="col">${createNewsCardHtml(a, categoryMap)}</div>`).join("");
      if (append) grid.insertAdjacentHTML("beforeend", html);
      else grid.innerHTML = html;
    }

    renderPaginationControl("kp-category-pagination", {
      hasMore: res.hasMore,
      onLoadMore: () => loadCategoryArticles(true)
    });
  } catch (err) {
    console.error("Category load error:", err);
    grid.innerHTML = `<div class="col-12"><div class="alert alert-danger">Could not load category articles.</div></div>`;
  }
}

document.addEventListener("DOMContentLoaded", initCategoryPage);
