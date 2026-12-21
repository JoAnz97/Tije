let button = null;
let currentRole = "";

export function syncRoleCard(dock, controller) {
  const role = controller?.me?.role;
  const hide = !role || controller.uiMode === "GAME_OVER";
  if (hide) {
    dock.replaceChildren();
    button = null;
    currentRole = "";
    return;
  }
  const label = controller.me.loverName
    ? `${controller.me.roleLabel} — lié à ${controller.me.loverName}`
    : controller.me.roleLabel;
  if (button && currentRole === role && dock.contains(button)) {
    button.querySelector(".hold-name").textContent = label;
    button.querySelector(".hold-text").textContent = controller.me.roleDescription;
    return;
  }
  currentRole = role;
  button = document.createElement("button");
  button.type = "button";
  button.className = "role-hold";
  button.dataset.action = "toggle-role";
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = `<span class="hold-hint hold-show">Toucher pour voir le rôle</span><span class="hold-name"></span><span class="hold-text"></span><span class="hold-hint hold-hide">Toucher pour masquer</span>`;
  button.querySelector(".hold-name").textContent = label;
  button.querySelector(".hold-text").textContent = controller.me.roleDescription;
  dock.replaceChildren(button);
}
