"use strict";

(() => {
  if (window.location.protocol === "file:") return;

  const style = document.createElement("style");
  style.textContent = `
    .zp-pwa-status{position:fixed;z-index:9999;right:12px;bottom:12px;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 24px);padding:10px 14px;border:1px solid rgba(140,200,255,.32);border-radius:12px;color:#f5f6fa;background:rgba(11,16,28,.96);box-shadow:0 8px 28px rgba(0,0,0,.3);font:600 13px/1.4 system-ui,sans-serif;transition:opacity .25s ease,transform .25s ease}
    .zp-pwa-status[hidden]{display:none}
    .zp-pwa-status.zp-is-hidden{opacity:0;transform:translateY(10px);pointer-events:none}
    .zp-pwa-status button{flex:0 0 auto;padding:7px 10px;border:1px solid #60a5fa;border-radius:8px;color:#fff;background:#123d68;font:inherit;cursor:pointer}
    .zp-pwa-status button:hover{background:#1a5185}
    .zp-pwa-status .zp-pwa-close{padding:4px 8px;border-color:rgba(255,255,255,.18);background:transparent;font-size:15px;line-height:1}
    @media (max-width:820px){.zp-pwa-status{bottom:calc(78px + env(safe-area-inset-bottom))}}
    @media (prefers-reduced-motion:reduce){.zp-pwa-status{transition:none}}
  `;
  document.head.append(style);

  const status = document.createElement("aside");
  status.className = "zp-pwa-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const message = document.createElement("span");
  const close = document.createElement("button");
  close.type = "button";
  close.className = "zp-pwa-close";
  close.setAttribute("aria-label", "Ocultar aviso de conexión");
  close.textContent = "×";
  close.addEventListener("click", () => hide());
  status.append(message, close);
  document.body.append(status);

  let hideTimer = 0;
  let dismissed = false;

  function hide() {
    dismissed = true;
    window.clearTimeout(hideTimer);
    status.hidden = true;
  }

  function show(text, { autoHide = false, withAction = null } = {}) {
    if (dismissed) return;
    window.clearTimeout(hideTimer);
    status.hidden = false;
    status.classList.remove("zp-is-hidden");
    message.textContent = text;
    status.querySelectorAll("[data-zp-action]").forEach((node) => node.remove());
    if (withAction) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.zpAction = "1";
      button.textContent = withAction.label;
      button.addEventListener("click", withAction.onClick);
      status.insertBefore(button, close);
    }
    if (autoHide) hideTimer = window.setTimeout(() => {
      status.classList.add("zp-is-hidden");
      window.setTimeout(() => { if (status.classList.contains("zp-is-hidden")) status.hidden = true; }, 260);
    }, 7000);
  }

  function updateConnectionMessage() {
    if (navigator.onLine) {
      show("Con internet. Las páginas guardadas también estarán disponibles sin conexión.", { autoHide: true });
    } else {
      show("Sin internet: páginas y herramientas locales disponibles. Cuentas y rutinas en línea requieren conexión.");
    }
  }

  updateConnectionMessage();
  window.addEventListener("online", updateConnectionMessage);
  window.addEventListener("offline", updateConnectionMessage);

  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    show("Instala Zona de Poder para usarla como app.", {
      withAction: {
        label: "Instalar",
        onClick: async () => {
          if (!installPrompt) return;
          await installPrompt.prompt();
          await installPrompt.userChoice;
          installPrompt = null;
          updateConnectionMessage();
        }
      }
    });
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    show("Zona de Poder instalada. Las páginas quedarán disponibles sin conexión.", { autoHide: true });
  });

  if (!("serviceWorker" in navigator)) {
    show("Modo local disponible. La gestión se guarda en este navegador.");
    return;
  }

  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  navigator.serviceWorker.register("./service-worker.js")
    .then((registration) => {
      const promptUpdate = (worker) => {
        if (!worker || !navigator.serviceWorker.controller) return;
        show("Hay una nueva versión disponible.", {
          withAction: {
            label: "Actualizar",
            onClick: () => {
              worker.postMessage({ type: "SKIP_WAITING" });
            }
          }
        });
      };
      if (registration.waiting) promptUpdate(registration.waiting);
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed") promptUpdate(worker);
        });
      });
      return navigator.serviceWorker.ready;
    })
    .then(() => {
      if (navigator.onLine) show("Páginas guardadas para usarlas sin conexión.", { autoHide: true });
    })
    .catch(() => {
      show("Modo local disponible. La gestión se guarda en este navegador.");
    });
})();
