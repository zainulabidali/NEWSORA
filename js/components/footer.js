import { fetchActiveCategories } from "../services/category-service.js";
import { escapeHtml, getCategoryUrl, resolvePublicUrl } from "../utils/helpers.js";

export async function renderFooter(targetId = "kp-footer-root") {
  const root = document.getElementById(targetId);
  if (!root) return;

  const year = new Date().getFullYear();

  root.innerHTML = `
    <footer class="kp-footer">
      <div class="container">
        <div class="row g-4">
          <div class="col-lg-4 col-md-6">
            <h5 class="fw-bold fs-4 mb-2">KeralaPulse</h5>
            <p class="small text-secondary-emphasis" style="color: #94a3b8 !important;">
              Independent Malayalam &amp; English digital news platform delivering verified journalism,
              live regional coverage, and in-depth special reports.
            </p>
            <div class="d-flex gap-3 mt-3">
              <a href="#" aria-label="Facebook"><i class="bi bi-facebook fs-5"></i></a>
              <a href="#" aria-label="YouTube"><i class="bi bi-youtube fs-5"></i></a>
              <a href="#" aria-label="Instagram"><i class="bi bi-instagram fs-5"></i></a>
              <a href="#" aria-label="Telegram"><i class="bi bi-telegram fs-5"></i></a>
            </div>
          </div>
          <div class="col-lg-4 col-md-6">
            <h5>News Sections</h5>
            <ul class="list-unstyled row row-cols-2 g-2" id="kp-footer-categories">
              <li><a href="${resolvePublicUrl("/")}">Home</a></li>
              <li><a href="${resolvePublicUrl("/video.html")}">Videos</a></li>
            </ul>
          </div>
          <div class="col-lg-4 col-md-12">
            <h5>Editorial &amp; Legal</h5>
            <ul class="list-unstyled d-flex flex-column gap-2">
              <li><a href="${resolvePublicUrl("/about.html")}">About KeralaPulse</a></li>
              <li><a href="${resolvePublicUrl("/contact.html")}">Contact Newsroom</a></li>
              <li><a href="${resolvePublicUrl("/privacy-policy.html")}">Privacy Policy</a></li>
              <li><a href="${resolvePublicUrl("/terms.html")}">Terms of Use</a></li>
              <li><a href="/sitemap.xml">XML Sitemap</a></li>
            </ul>
          </div>
        </div>
        <div class="kp-footer-bottom d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>&copy; ${year} KeralaPulse Digital Media. All rights reserved.</span>
          <span>Built on Firebase Modular Architecture</span>
        </div>
      </div>
    </footer>
  `;

  try {
    const cats = await fetchActiveCategories();
    const list = document.getElementById("kp-footer-categories");
    if (list && cats.length) {
      list.insertAdjacentHTML(
        "beforeend",
        cats.slice(0, 8).map((c) => `<li><a href="${getCategoryUrl(c.slug || c.id)}">${escapeHtml(c.name)}</a></li>`).join("")
      );
    }
  } catch {
    // Fallback to static links already rendered
  }
}
