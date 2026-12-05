/**
 * Render cursor-based "Load More" pagination control.
 */
export function renderPaginationControl(containerId, { hasMore, loading = false, onLoadMore }) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!hasMore) {
    container.innerHTML = `<p class="text-center text-muted small my-3">You have reached the end of the list.</p>`;
    return;
  }

  container.innerHTML = `
    <div class="text-center my-4">
      <button type="button" class="btn btn-outline-dark px-4 fw-semibold" id="${containerId}-btn" ${loading ? "disabled" : ""}>
        ${loading ? '<span class="spinner-border spinner-border-sm me-2"></span>Loading...' : "Load More Articles"}
      </button>
    </div>
  `;

  const btn = document.getElementById(`${containerId}-btn`);
  if (btn && onLoadMore) {
    btn.addEventListener("click", onLoadMore);
  }
}
