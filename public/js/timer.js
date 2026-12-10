export function startTimerLoop() {
  setInterval(() => {
    const now = Date.now();
    for (const node of document.querySelectorAll("[data-ends-at]")) {
      const ends = Number(node.dataset.endsAt);
      const total = Number(node.dataset.total || 0);
      const remain = Math.max(0, Math.ceil((ends - now) / 1000));
      node.textContent = `${remain}s`;
      const bar = node.parentElement?.querySelector("[data-bar]");
      if (bar && total > 0) {
        bar.style.width = `${Math.max(0, Math.min(100, (remain / total) * 100))}%`;
      }
    }
  }, 250);
}
