import type { IdentityClient } from "@runoza/api-client";
// Do not require a secure context just to load the web app.
export const approvalClient = globalThis.crypto?.randomUUID?.();
let heartbeat: number | undefined;
export function renewSession(api: IdentityClient) {
  if (heartbeat !== undefined) return;
  const stop = () => {
    window.clearInterval(heartbeat);
    heartbeat = undefined;
    window.removeEventListener("pagehide", close);
  };
  const send = (close = false) =>
    api.request<{ active: boolean }>("/permissions/session", "POST", {
      clientId: approvalClient,
      close,
    });
  const close = () => {
    stop();
    void send(true).catch(() => {});
  };
  window.addEventListener("pagehide", close);
  heartbeat = window.setInterval(() => {
    void send()
      .then((row) => {
        if (!row.active) stop();
      })
      .catch(() => {});
  }, 20000);
}
