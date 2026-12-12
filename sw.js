/* غِراس — service worker للإشعارات */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (event) {
  var d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch (e) { d = { body: event.data ? event.data.text() : '' }; }

  event.waitUntil(self.registration.showNotification(d.title || 'غِراس', {
    body: d.body || '',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: d.tag || 'ghiras',
    lang: 'ar',
    dir: 'rtl',
    renotify: false,
    data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil((async function () {
    var list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c && 'focus' in c) return c.focus();
    }
    return self.clients.openWindow(url);
  })());
});

/* لما المتصفح يجدّد الاشتراك من نفسه وهو التطبيق مقفول: نعمل اشتراك جديد
   بنفس مفتاح VAPID، ونحفظه، ونبلّغ أي صفحة مفتوحة عشان تسجّله في سوبابوس. */
self.addEventListener('pushsubscriptionchange', function (event) {
  var VAPID_PUB = 'BI6fE21QKh1jq2loHd65gR8bL349s6CODbuF3z1zpdFj6Wv-gHXQSYc7bUu5Qn3vb9HMuzwyO_bCdkxC-1CQvTU';

  function b64u(s) {
    var p = '='.repeat((4 - (s.length % 4)) % 4);
    var b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(b, function (c) { return c.charCodeAt(0); });
  }

  function remember(sub) {
    return new Promise(function (resolve) {
      try {
        var j = sub.toJSON();
        var req = indexedDB.open('gh-sw', 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
        req.onsuccess = function () {
          try {
            var db = req.result;
            var tx = db.transaction('kv', 'readwrite');
            tx.objectStore('kv').put({ endpoint: j.endpoint, keys: j.keys, at: Date.now() }, 'pending-sub');
            tx.oncomplete = function () { db.close(); resolve(true); };
            tx.onerror = function () { db.close(); resolve(false); };
          } catch (e) { resolve(false); }
        };
        req.onerror = function () { resolve(false); };
      } catch (e) { resolve(false); }
    });
  }

  event.waitUntil((async function () {
    var sub = event.newSubscription || null;
    if (!sub) {
      try { sub = await self.registration.pushManager.getSubscription(); } catch (e) { sub = null; }
    }
    if (!sub) {
      try {
        sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUB) });
      } catch (e) { sub = null; }
    }
    if (!sub) return;
    await remember(sub);
    try {
      var list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (var i = 0; i < list.length; i++) {
        try { list[i].postMessage({ type: 'gh:resubscribed', subscription: sub.toJSON() }); } catch (e) {}
      }
    } catch (e) {}
  })());
});
