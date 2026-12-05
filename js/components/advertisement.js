import { fetchActiveAdForPlacement } from "../services/ads-service.js";
import { trackAdEvent } from "../services/analytics-service.js";
import { escapeHtml, resolvePublicUrl } from "../utils/helpers.js";
import { isSafeUrl } from "../utils/validation.js";

/**
 * Render an advertisement placement.
 * Clearly labeled as "Advertisement" (never disguised as editorial content).
 */
export async function renderAdSlot(targetId, placement) {
  const container = document.getElementById(targetId);
  if (!container) return;

  try {
    const ad = await fetchActiveAdForPlacement(placement);
    if (!ad || !ad.imageUrl || !isSafeUrl(ad.targetUrl)) {
      container.innerHTML = `
        <div class="kp-ad-slot">
          <span class="kp-ad-label">Advertisement</span>
          <div class="py-3 text-muted small">
            Sponsored space (${escapeHtml(placement.replace("_", " "))}) &bull; <a href="${resolvePublicUrl("/contact.html")}" class="text-decoration-underline">Advertise with KeralaPulse</a>
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="kp-ad-slot">
        <span class="kp-ad-label">Advertisement</span>
        <a href="${escapeHtml(ad.targetUrl)}" target="_blank" rel="noopener sponsored" data-ad-id="${escapeHtml(ad.id)}">
          <img src="${escapeHtml(ad.imageUrl)}" alt="${escapeHtml(ad.title || "Advertisement")}" loading="lazy">
        </a>
      </div>
    `;

    trackAdEvent(ad.id, "impression");
    const link = container.querySelector("a[data-ad-id]");
    if (link) {
      link.addEventListener("click", () => trackAdEvent(ad.id, "click"));
    }
  } catch {
    container.innerHTML = "";
  }
}
