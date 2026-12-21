let timer = 0;
let hideTimer = 0;

export function showToast(message) {
  const toast = document.querySelector("#toast");
  if (!toast) return;
  toast.hidden = false;
  toast.textContent = message;
  toast.classList.remove("is-out");
  toast.classList.add("is-in");
  clearTimeout(timer);
  clearTimeout(hideTimer);
  timer = setTimeout(() => {
    toast.classList.remove("is-in");
    toast.classList.add("is-out");
    hideTimer = setTimeout(() => {
      toast.hidden = true;
      toast.classList.remove("is-out");
    }, 280);
  }, 4200);
}
