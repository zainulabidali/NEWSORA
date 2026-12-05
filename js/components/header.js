import { fetchActiveCategories } from "../services/category-service.js";
import { escapeHtml, getCategoryUrl, resolvePublicUrl, resolveAppUrl } from "../utils/helpers.js";

/**
 * Render responsive public header with dynamic category navigation and search bar.
 */
export async function renderHeader(targetId = "kp-header-root", activeCategory = "") {
  const root = document.getElementById(targetId);
  if (!root) return;

  const todayStr = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });

  root.innerHTML = `
    <a href="#main-content" class="skip-link">Skip to main content</a>
    <div class="kp-topbar py-1">
      <div class="container d-flex justify-content-between align-items-center">
        <div>
          <i class="bi bi-calendar3 me-1"></i> ${escapeHtml(todayStr)}
          <span class="mx-2 text-secondary">|</span>
          <span class="text-danger fw-semibold"><i class="bi bi-broadcast me-1"></i> LIVE EDITION</span>
        </div>
        <div class="d-flex align-items-center gap-3">
          <a href="${resolvePublicUrl("/video.html")}"><i class="bi bi-play-circle me-1"></i>Videos</a>
          <a href="${resolvePublicUrl("/about.html")}">About</a>
          <a href="${resolvePublicUrl("/contact.html")}">Contact</a>
          <a href="${resolveAppUrl("/admin/login.html")}" class="text-warning"><i class="bi bi-shield-lock me-1"></i>Desk Login</a>
        </div>
      </div>
    </div>

    <header class="kp-header">
      <div class="container py-2 d-flex align-items-center justify-content-between gap-3">
        <div class="d-flex align-items-center gap-2">
          <button class="btn btn-outline-dark btn-sm d-lg-none" type="button" data-bs-toggle="offcanvas" data-bs-target="#kpMobileMenu" aria-label="Open navigation menu">
            <i class="bi bi-list fs-5"></i>
          </button>
          <a href="${resolvePublicUrl("/")}" class="kp-brand" aria-label="KeralaPulse Home">
            <span class="kp-brand-mark">K</span>
            <span>
              KeralaPulse
              <span class="kp-brand-sub">കേരള പൾസ് • INDEPENDENT NEWS</span>
            </span>
          </a>
        </div>

        <form action="${resolvePublicUrl("/search.html")}" method="GET" class="d-none d-md-flex align-items-center flex-grow-1 justify-content-end" style="max-width: 380px;" role="search">
          <div class="input-group input-group-sm">
            <input type="search" name="q" class="form-control" placeholder="Search news, topics, locations..." aria-label="Search news">
            <button class="btn btn-dark" type="submit" aria-label="Submit search">
              <i class="bi bi-search"></i>
            </button>
          </div>
        </form>

        <a href="${resolvePublicUrl("/search.html")}" class="btn btn-outline-secondary btn-sm d-md-none" aria-label="Search">
          <i class="bi bi-search"></i>
        </a>
      </div>

      <nav class="kp-nav-strip" aria-label="Primary Categories">
        <div class="container">
          <ul class="kp-nav-list" id="kp-dynamic-nav">
            <li><a href="${resolvePublicUrl("/")}" class="kp-nav-link ${!activeCategory ? "active" : ""}">Home</a></li>
            <li><a href="${resolvePublicUrl("/video.html")}" class="kp-nav-link">Videos</a></li>
          </ul>
        </div>
      </nav>
    </header>

    <div class="offcanvas offcanvas-start" tabindex="-1" id="kpMobileMenu" aria-labelledby="kpMobileMenuLabel">
      <div class="offcanvas-header border-bottom">
        <h5 class="offcanvas-title fw-bold" id="kpMobileMenuLabel">KeralaPulse</h5>
        <button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
      </div>
      <div class="offcanvas-body">
        <form action="${resolvePublicUrl("/search.html")}" method="GET" class="mb-3" role="search">
          <div class="input-group">
            <input type="search" name="q" class="form-control" placeholder="Search news..." aria-label="Search news">
            <button class="btn btn-dark" type="submit"><i class="bi bi-search"></i></button>
          </div>
        </form>
        <div class="list-group list-group-flush" id="kp-mobile-nav-list">
          <a href="${resolvePublicUrl("/")}" class="list-group-item list-group-item-action fw-semibold">Home</a>
          <a href="${resolvePublicUrl("/video.html")}" class="list-group-item list-group-item-action">Video News</a>
        </div>
        <hr>
        <div class="d-grid gap-2">
          <a href="${resolvePublicUrl("/about.html")}" class="btn btn-outline-secondary btn-sm">About Us</a>
          <a href="${resolvePublicUrl("/contact.html")}" class="btn btn-outline-secondary btn-sm">Contact</a>
          <a href="${resolveAppUrl("/admin/login.html")}" class="btn btn-dark btn-sm">Editorial Login</a>
        </div>
      </div>
    </div>
  `;

  try {
    const categories = await fetchActiveCategories();
    const navEl = document.getElementById("kp-dynamic-nav");
    const mobileNavEl = document.getElementById("kp-mobile-nav-list");
    if (navEl && categories.length) {
      const catLinks = categories
        .map((c) => {
          const isActive = activeCategory === c.slug || activeCategory === c.id;
          const label = c.nameMl ? `${escapeHtml(c.name)} (${escapeHtml(c.nameMl)})` : escapeHtml(c.name);
          return `<li><a href="${getCategoryUrl(c.slug || c.id)}" class="kp-nav-link ${isActive ? "active" : ""}">${label}</a></li>`;
        })
        .join("");
      navEl.insertAdjacentHTML("beforeend", catLinks);
    }
    if (mobileNavEl && categories.length) {
      const mLinks = categories
        .map((c) => `<a href="${getCategoryUrl(c.slug || c.id)}" class="list-group-item list-group-item-action">${escapeHtml(c.name)} ${c.nameMl ? `<small class="text-muted">• ${escapeHtml(c.nameMl)}</small>` : ""}</a>`)
        .join("");
      mobileNavEl.insertAdjacentHTML("beforeend", mLinks);
    }
  } catch (err) {
    console.warn("Could not populate categories:", err.message);
  }
}
