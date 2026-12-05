import { requireAdminAuth, logoutUser, ADMIN_ROLES } from "../firebase/auth.js";
import { escapeHtml, resolveAppUrl } from "../utils/helpers.js";

const NAV_ITEMS = [
  { href: "/admin/dashboard.html", icon: "bi-speedometer2", label: "Dashboard", roles: ADMIN_ROLES },
  { href: "/admin/news-list.html", icon: "bi-newspaper", label: "All News", roles: ["super_admin", "admin", "editor", "reporter"] },
  { href: "/admin/create-news.html", icon: "bi-plus-square", label: "Create News", roles: ["super_admin", "admin", "editor", "reporter"] },
  { href: "/admin/categories.html", icon: "bi-tags", label: "Categories", roles: ["super_admin", "admin", "editor"] },
  { href: "/admin/media-library.html", icon: "bi-images", label: "Media Library", roles: ["super_admin", "admin", "editor", "reporter", "ad_manager"] },
  { href: "/admin/advertisements.html", icon: "bi-megaphone", label: "Advertisements", roles: ["super_admin", "admin", "ad_manager"] },
  { href: "/admin/reporters.html", icon: "bi-person-badge", label: "Reporters", roles: ["super_admin", "admin", "editor"] },
  { href: "/admin/users.html", icon: "bi-people", label: "Admin Management", roles: ["super_admin"] },
  { href: "/admin/analytics.html", icon: "bi-bar-chart-line", label: "Analytics", roles: ["super_admin", "admin", "editor", "ad_manager"] },
  { href: "/admin/settings.html", icon: "bi-gear", label: "Settings", roles: ["super_admin"] }
];

/**
 * Initialize admin shell and verify Firebase Auth + Custom Claims role.
 */
export async function initAdminShell(activeHref, allowedRoles = ADMIN_ROLES) {
  const session = await requireAdminAuth(allowedRoles);
  const { user, role } = session;

  const sidebar = document.getElementById("kp-admin-sidebar");
  if (sidebar) {
    const visibleItems = NAV_ITEMS.filter((i) => i.roles.includes(role));
    sidebar.innerHTML = `
      <div class="p-3 border-bottom border-secondary border-opacity-25 d-flex align-items-center justify-content-between">
        <a href="${resolveAppUrl("/admin/dashboard.html")}" class="text-white fw-bold fs-5 text-decoration-none">
          <span class="badge bg-danger me-1">KP</span> NewsDesk
        </a>
        <button class="btn btn-sm btn-outline-light d-lg-none" id="kp-close-sidebar" aria-label="Close menu">
          <i class="bi bi-x-lg"></i>
        </button>
      </div>
      <nav class="py-2 flex-grow-1 overflow-auto">
        ${visibleItems
          .map(
            (i) => `
          <a href="${resolveAppUrl(i.href)}" class="kp-admin-nav-link ${activeHref === i.href ? "active" : ""}">
            <i class="bi ${i.icon}"></i>
            <span>${i.label}</span>
          </a>`
          )
          .join("")}
      </nav>
      <div class="p-3 border-top border-secondary border-opacity-25 small">
        <div class="text-white fw-semibold text-truncate">${escapeHtml(user.email)}</div>
        <div class="text-uppercase text-warning" style="font-size: 0.7rem;">Role: ${escapeHtml(role.replace("_", " "))}</div>
      </div>
    `;

    document.getElementById("kp-close-sidebar")?.addEventListener("click", () => {
      sidebar.classList.remove("open");
    });
  }

  const topbar = document.getElementById("kp-admin-topbar");
  if (topbar) {
    topbar.innerHTML = `
      <div class="d-flex align-items-center gap-2">
        <button class="btn btn-outline-dark btn-sm d-lg-none" id="kp-open-sidebar" aria-label="Open menu">
          <i class="bi bi-list fs-5"></i>
        </button>
        <a href="${resolveAppUrl("/public/index.html")}" target="_blank" class="btn btn-outline-secondary btn-sm">
          <i class="bi bi-box-arrow-up-right me-1"></i>View Public Site
        </a>
      </div>
      <button class="btn btn-outline-danger btn-sm" id="kp-admin-logout">
        <i class="bi bi-box-arrow-right me-1"></i>Logout
      </button>
    `;

    document.getElementById("kp-open-sidebar")?.addEventListener("click", () => {
      sidebar?.classList.add("open");
    });

    document.getElementById("kp-admin-logout")?.addEventListener("click", async () => {
      await logoutUser();
      window.location.replace(resolveAppUrl("/admin/login.html"));
    });
  }

  return session;
}
