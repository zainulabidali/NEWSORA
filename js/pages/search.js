import { renderHeader } from "../components/header.js";
import { renderFooter } from "../components/footer.js";
import { createNewsCardHtml, renderSkeletonCards } from "../components/news-card.js";
import { renderPaginationControl } from "../components/pagination.js";
import { searchNewsAdapter } from "../services/news-service.js";
import { fetchActiveCategories } from "../services/category-service.js";
import { updatePageSeo } from "../utils/seo.js";
import { escapeHtml, resolvePublicUrl } from "../utils/helpers.js";

let cursor = null;
let categoryMap = {};

async function initSearchPage() {
  updatePageSeo({
    title: "Search News",
    description: "Search KeralaPulse news archive by keyword, category, and date."
  });

  await Promise.all([
    renderHeader("kp-header-root"),
    renderFooter("kp-footer-root")
  ]);

  const categories = await fetchActiveCategories();
  categoryMap = Object.fromEntries(categories.map((c) => [c.slug || c.id, c]));

  const catSelect = document.getElementById("search-category");
  if (catSelect) {
    categories.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.slug || c.id;
      opt.textContent = c.name;
      catSelect.appendChild(opt);
    });
  }

  const params = new URLSearchParams(window.location.search);
  const qInput = document.getElementById("search-keyword");
  if (params.get("q") && qInput) qInput.value = params.get("q");
  if (params.get("category") && catSelect) catSelect.value = params.get("category");

  document.getElementById("kp-search-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    cursor = null;
    runSearch(false);
  });

  await runSearch(false);
}

async function runSearch(append = false) {
  const keyword = document.getElementById("search-keyword")?.value || "";
  const categoryId = document.getElementById("search-category")?.value || "";
  const dateFilter = document.getElementById("search-date")?.value || "all";
  const sortBy = document.getElementById("search-sort")?.value || "latest";
  const grid = document.getElementById("kp-search-results");
  const statusEl = document.getElementById("kp-search-status");

  if (!grid) return;
  if (!append) grid.innerHTML = renderSkeletonCards(6);

  try {
    const res = await searchNewsAdapter({
      keyword,
      categoryId,
      dateFilter,
      sortBy,
      pageSize: 9,
      cursor: append ? cursor : null
    });

    cursor = res.lastDoc;
    if (statusEl) {
      statusEl.textContent = keyword
        ? `Showing results for "${keyword}" (${res.engine})`
        : `Showing latest news (${res.engine})`;
    }

    if (!res.items.length && !append) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="p-5 bg-light border rounded text-center">
            <i class="bi bi-search fs-1 text-muted d-block mb-2"></i>
            <h2 class="h5 fw-bold">No matching articles found</h2>
            <p class="text-muted small mb-3">Try different keywords, clear the date filter, or browse categories.</p>
            <a href="${resolvePublicUrl("/")}" class="btn btn-dark btn-sm">Back to Home</a>
          </div>
        </div>
      `;
    } else {
      const html = res.items.map((a) => `<div class="col">${createNewsCardHtml(a, categoryMap)}</div>`).join("");
      if (append) grid.insertAdjacentHTML("beforeend", html);
      else grid.innerHTML = html;
    }

    renderPaginationControl("kp-search-pagination", {
      hasMore: res.hasMore,
      onLoadMore: () => runSearch(true)
    });
  } catch (err) {
    console.error("Search error:", err);
    grid.innerHTML = `<div class="col-12"><div class="alert alert-danger">${escapeHtml(err.message)}</div></div>`;
  }
}

document.addEventListener("DOMContentLoaded", initSearchPage);
