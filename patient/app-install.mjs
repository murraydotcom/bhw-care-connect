// Registers the myBHW service worker and offers "Add to home screen".
// Android and desktop Chrome/Edge raise beforeinstallprompt, which shows the
// Install button. iPhone Safari has no prompt, so a short tip explains the
// Share > Add to Home Screen step. Nothing here reads or stores patient data.
const DISMISS_KEY = "mybhw_install_tip_dismissed_v1";

function isStandalone() {
  return window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function isIosSafari() {
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

function dismissed() {
  try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; }
}

function remember() {
  try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* private mode: show again next time */ }
}

function showTip(text, actionLabel, onAction) {
  const tip = document.getElementById("install-tip");
  if (!tip || dismissed()) return;
  tip.replaceChildren();
  const copy = document.createElement("p");
  copy.textContent = text;
  tip.append(copy);
  if (actionLabel) {
    const action = document.createElement("button");
    action.type = "button";
    action.className = "install-tip-action";
    action.textContent = actionLabel;
    action.addEventListener("click", onAction);
    tip.append(action);
  }
  const close = document.createElement("button");
  close.type = "button";
  close.className = "install-tip-close";
  close.textContent = "Not now";
  close.addEventListener("click", () => { remember(); tip.hidden = true; });
  tip.append(close);
  tip.hidden = false;
}

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/patient/sw.js", { scope: "/patient/" }).catch(() => { /* the portal works without it */ });
  });
}

if (!isStandalone()) {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    showTip("Add myBHW to your home screen to open it like an app.", "Install myBHW", async () => {
      document.getElementById("install-tip").hidden = true;
      await event.prompt();
      remember();
    });
  });
  if (isIosSafari()) {
    showTip("Open myBHW like an app: tap the Share button, then Add to Home Screen.");
  }
}

window.addEventListener("appinstalled", () => {
  remember();
  const tip = document.getElementById("install-tip");
  if (tip) tip.hidden = true;
});
