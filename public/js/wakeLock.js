let sentinel = null;

export async function requestWakeLock() {
  if (!navigator.wakeLock?.request) return;
  try {
    sentinel = await navigator.wakeLock.request("screen");
  } catch {
    sentinel = null;
  }
}

export function watchVisibility() {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && localStorage.getItem("arcade.role") === "PLAYER") {
      requestWakeLock();
    }
  });
}
