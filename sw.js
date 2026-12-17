/* =====================================================================
   EZBot service worker (ah1_, THEATER69) — Web Push for ALERTS HQ.
   ---------------------------------------------------------------------
   Scope: root (this file sits beside index.html), so it covers the
   whole app. Jobs:
     1. push handler — every push MUST show a visible notification
        (Apple revokes permission for invisible pushes on iOS).
        Payload shape (built once by the send-push Edge Function and
        stored on the alerts row, so push and card never disagree):
          { title, body, icon?, tag?, badge?, url }
        url is same-origin, e.g. /?screen=project&id=<uuid>&alert=<id>
     2. notificationclick — focus an existing EZBot window and hand it
        the deep link via postMessage {type:'EZ_DEEP_LINK', url};
        if no window is open, clients.openWindow(url).
   Deliberately NO cache-first fetch strategy: the app version-busts
   its assets (?v=…) and a stale cache would fight that. The fetch
   handler is a plain network pass-through so the worker qualifies
   as a real fetch-capable SW without ever serving old files.
   ===================================================================== */

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  /* Network pass-through only — never cache, never serve stale. */
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {
    try { data = { body: event.data ? event.data.text() : "" }; } catch (e2) { data = {}; }
  }
  const title = data.title || "EZBot";
  const options = {
    body: data.body || "",
    icon: data.icon || "icon-192.png",
    tag: data.tag || undefined,
    data: { url: data.url || "/?screen=alerts" },
  };
  if (typeof data.badge === "number" && self.registration && "setAppBadge" in self.registration) {
    /* Badging from the SW is best-effort; the app re-syncs the exact
       unread count on every open (navigator.setAppBadge). */
  }
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || "/?screen=alerts";
  const target = new URL(raw, self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const hit = wins.find((w) => new URL(w.url).origin === self.location.origin);
    if (hit) {
      await hit.focus();
      hit.postMessage({ type: "EZ_DEEP_LINK", url: target });
      return;
    }
    return self.clients.openWindow(target);
  })());
});
