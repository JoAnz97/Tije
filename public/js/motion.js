export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function restoreFocus(root, action, id) {
  if (!action) return;
  const candidates = [...root.querySelectorAll(`[data-action="${action}"]`)];
  const match = id
    ? candidates.find((node) => node.dataset.id === id) || candidates[0]
    : candidates[0];
  match?.focus?.();
}

export function paintView(view, html, { sceneChanged, onAfter } = {}) {
  const apply = () => {
    const active = document.activeElement;
    const action = active?.closest?.("[data-action]")?.dataset?.action;
    const id = active?.closest?.("[data-id]")?.dataset?.id;
    view.innerHTML = html;
    restoreFocus(view, action, id);
    onAfter?.();
  };
  if (sceneChanged && !prefersReducedMotion() && typeof document.startViewTransition === "function") {
    try {
      document.startViewTransition(apply);
      return;
    } catch {
      apply();
      return;
    }
  }
  apply();
}

export function markEnters(root, prevIds, selector = "[data-id]") {
  const next = new Set();
  const previous = prevIds || new Set();
  const skipAnim = prefersReducedMotion();
  for (const node of root.querySelectorAll(selector)) {
    const id = node.dataset.id;
    if (!id) continue;
    next.add(id);
    if (!skipAnim && !previous.has(id)) node.classList.add("is-enter");
  }
  return next;
}

export function flipFrom(originEl, nodes) {
  if (!originEl || !nodes.length) return;
  if (prefersReducedMotion()) {
    for (const node of nodes) node.classList.add("is-enter");
    return;
  }
  const origin = originEl.getBoundingClientRect();
  for (const node of nodes) {
    const dest = node.getBoundingClientRect();
    const dx = origin.left + origin.width / 2 - (dest.left + dest.width / 2);
    const dy = origin.top + origin.height / 2 - (dest.top + dest.height / 2);
    node.style.transition = "none";
    node.style.transform = `translate(${dx}px, ${dy}px) scale(0.72)`;
    node.style.zIndex = "4";
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      for (const node of nodes) {
        node.style.transition = "transform 420ms cubic-bezier(.2,.8,.2,1)";
        node.style.transform = "translate(0, 0) scale(1)";
      }
    });
  });
}

export function typeNarration(el, text, session) {
  if (!el) return;
  const full = text ?? "";
  if (prefersReducedMotion() || window.speechSynthesis?.speaking || session.lastTypedNarration === full) {
    el.textContent = full;
    session.lastTypedNarration = full;
    return;
  }
  session.lastTypedNarration = full;
  el.textContent = "";
  if (!full) return;
  let index = 0;
  const tick = () => {
    if (session.lastTypedNarration !== full) return;
    index += 1;
    el.textContent = full.slice(0, index);
    if (index < full.length) setTimeout(tick, 16);
  };
  tick();
}
