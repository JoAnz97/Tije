let timer = 0;

export function showToast(message) {
  const toast = document.querySelector("#toast");
  if (!toast) return;
  toast.hidden = false;
  toast.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => {
    toast.hidden = true;
  }, 4200);
}
