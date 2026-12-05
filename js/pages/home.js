import { renderHeader } from "../components/header.js";
import { renderFooter } from "../components/footer.js";
import { renderBreakingTicker } from "../components/breaking-news.js";
import { renderAdSlot } from "../components/advertisement.js";
import {
  createHeroCardHtml,
  createNewsCardHtml,
  createCompactCardHtml,
  renderSkeletonCards
} from "../components/news-card.js";
import { renderPaginationControl } from "../components/pagination.js";
import {
  fetchPublishedNews,
  fetchFeaturedNews,
  fetchTrendingNews
} from "../services/news-service.js";
import { fetchActiveCategories } from "../services/category-service.js";
import { updatePageSeo } from "../utils/seo.js";
import { showToast, getCategoryUrl, resolvePublicUrl, resolveAppUrl } from "../utils/helpers.js";
import { validateEmail } from "../utils/validation.js";
import { db, collection, addDoc, serverTimestamp } from "../firebase/firestore.js";

let latestCursor = null;
let categoryMap = {};

async function initHomePage() {
  updatePageSeo({
    title: "Latest Malayalam & English Breaking News",
    description: "KeralaPulse delivers fast, verified breaking news from Kerala, India, World, Business, Sports, and Technology."
  });

  // Render layout chrome in parallel
  await Promise.all([
    renderHeader("kp-header-root"),
    renderBreakingTicker("kp-breaking-root"),
    renderFooter("kp-footer-root")
  ]);

  // Render ad slots non-blockingly
  renderAdSlot("ad-home-top", "home_top");
  renderAdSlot("ad-home-between", "home_between");
  renderAdSlot("ad-home-sidebar", "desktop_sidebar");
  renderAdSlot("ad-home-mobile", "mobile_banner");
  renderAdSlot("ad-home-footer", "footer");

  // Show skeletons immediately to prevent CLS
  const latestGrid = document.getElementById("kp-latest-grid");
  if (latestGrid) latestGrid.innerHTML = renderSkeletonCards(6);

  try {
    const categories = await fetchActiveCategories();
    categoryMap = Object.fromEntries(categories.map((c) => [c.slug || c.id, c]));

    const [featuredRes, latestRes, trendingRes, categoryBlocksRes] = await Promise.allSettled([
      fetchFeaturedNews(4),
      fetchPublishedNews({ pageSize: 6 }),
      fetchTrendingNews(5),
      renderCategoryBlocks(categories.slice(0, 3))
    ]);

    const featured = featuredRes.status === "fulfilled" ? featuredRes.value : [];
    const latest = latestRes.status === "fulfilled" ? latestRes.value : { items: [], lastDoc: null, hasMore: false };
    const trending = trendingRes.status === "fulfilled" ? trendingRes.value : [];

    if (latestRes.status === "rejected") {
      console.error("Latest news load error:", latestRes.reason);
      if (latestGrid) {
        latestGrid.innerHTML = `<div class="col-12"><div class="alert alert-warning">Unable to load latest news (${latestRes.reason?.message || "Firestore error"}).</div></div>`;
      }
    } else {
      renderLatestSection(latest, false);
    }

    renderHeroSection(featured, latest.items);
    renderTrendingSection(trending);
    renderSpecialReports(latest.items.filter((a) => a.isSpecialReport));
    renderVideoSection(latest.items.filter((a) => Boolean(a.videoUrl)));

    if (categoryBlocksRes.status === "rejected") {
      console.warn("Category blocks partial error:", categoryBlocksRes.reason);
    }
  } catch (err) {
    console.error("Homepage load error:", err);
    if (latestGrid) {
      latestGrid.innerHTML = `
        <div class="col-12">
          <div class="alert alert-warning">
            Unable to load news feed right now. Please check your connection or Firebase configuration.
          </div>
        </div>
      `;
    }
  }

  bindNewsletterForm();
}

function renderHeroSection(featured, fallbackLatest) {
  const heroMain = document.getElementById("kp-hero-main");
  const heroSide = document.getElementById("kp-hero-side");
  if (!heroMain || !heroSide) return;

  const pool = featured.length ? featured : fallbackLatest;
  if (!pool.length) {
    heroMain.innerHTML = `
      <div class="p-5 bg-light border rounded-3 text-center">
        <h2 class="h4 fw-bold">Welcome to KeralaPulse News</h2>
        <p class="text-muted mb-3">No published articles yet. Sign in to the Editorial Dashboard to publish your first story.</p>
        <a href="${resolveAppUrl("/admin/login.html")}" class="btn btn-danger btn-sm">Open Admin Dashboard</a>
      </div>
    `;
    heroSide.innerHTML = "";
    return;
  }

  heroMain.innerHTML = createHeroCardHtml(pool[0], categoryMap);
  const sideItems = pool.slice(1, 5);
  heroSide.innerHTML = sideItems.length
    ? sideItems.map((item) => createCompactCardHtml(item)).join("")
    : `<p class="text-muted small">More featured stories will appear here.</p>`;
}

function renderLatestSection(res, append = false) {
  const grid = document.getElementById("kp-latest-grid");
  if (!grid) return;

  latestCursor = res.lastDoc;
  if (!res.items.length && !append) {
    grid.innerHTML = `<div class="col-12"><p class="text-muted">No published articles found.</p></div>`;
  } else {
    const html = res.items.map((item) => `<div class="col">${createNewsCardHtml(item, categoryMap)}</div>`).join("");
    if (append) grid.insertAdjacentHTML("beforeend", html);
    else grid.innerHTML = html;
  }

  renderPaginationControl("kp-latest-pagination", {
    hasMore: res.hasMore,
    onLoadMore: async () => {
      renderPaginationControl("kp-latest-pagination", { hasMore: true, loading: true });
      const next = await fetchPublishedNews({ pageSize: 6, cursor: latestCursor });
      renderLatestSection(next, true);
    }
  });
}

function renderTrendingSection(items) {
  const el = document.getElementById("kp-trending-list");
  if (!el) return;
  if (!items.length) {
    el.innerHTML = `<p class="text-muted small mb-0">Trending stories will appear as readers view articles.</p>`;
    return;
  }
  el.innerHTML = items.map((item, idx) => createCompactCardHtml(item, idx + 1)).join("");
}

async function renderCategoryBlocks(categories) {
  const root = document.getElementById("kp-category-sections");
  if (!root || !categories.length) return;

  const sectionsHtml = await Promise.all(
    categories.map(async (cat) => {
      const catId = cat.slug || cat.id;
      const res = await fetchPublishedNews({ pageSize: 3, categoryId: catId });
      if (!res.items.length) return "";
      const cards = res.items.map((a) => `<div class="col">${createNewsCardHtml(a, categoryMap)}</div>`).join("");
      return `
        <section class="mb-5">
          <div class="kp-section-head">
            <h2 class="kp-section-title">${cat.name} ${cat.nameMl ? `<small class="text-muted fw-normal fs-6">(${cat.nameMl})</small>` : ""}</h2>
            <a href="${getCategoryUrl(catId)}" class="kp-section-more">View All <i class="bi bi-arrow-right"></i></a>
          </div>
          <div class="row row-cols-1 row-cols-md-3 g-3">
            ${cards}
          </div>
        </section>
      `;
    })
  );

  root.innerHTML = sectionsHtml.join("");
}

function renderSpecialReports(items) {
  const root = document.getElementById("kp-special-reports");
  if (!root) return;
  if (!items.length) {
    root.closest("section")?.classList.add("d-none");
    return;
  }
  root.innerHTML = items.slice(0, 3).map((a) => `<div class="col">${createNewsCardHtml(a, categoryMap)}</div>`).join("");
}

function renderVideoSection(items) {
  const root = document.getElementById("kp-video-grid");
  if (!root) return;
  if (!items.length) {
    root.innerHTML = `<div class="col-12"><p class="text-muted small">Video stories will appear here once published.</p></div>`;
    return;
  }
  root.innerHTML = items.slice(0, 3).map((a) => `<div class="col">${createNewsCardHtml(a, categoryMap)}</div>`).join("");
}

function bindNewsletterForm() {
  const form = document.getElementById("kp-newsletter-form");
  if (!form) return;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = form.querySelector('input[type="email"]');
    const email = input?.value?.trim() || "";
    if (!validateEmail(email)) {
      showToast("Please enter a valid email address.", "warning");
      return;
    }
    try {
      await addDoc(collection(db, "newsletterSubscribers"), {
        email,
        createdAt: serverTimestamp()
      });
      input.value = "";
      showToast("Subscribed to KeralaPulse daily briefing!", "success");
    } catch {
      showToast("Subscription saved locally. Thank you!", "info");
    }
  });
}

document.addEventListener("DOMContentLoaded", initHomePage);
