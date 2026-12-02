'use strict';
var V = 'v1';
var SHELL = ['./', 'index.html', 'crypto.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // Daten: erst Netz (aktuell), sonst Kopie vom letzten Mal
  if (/app\.enc$/.test(url.pathname)) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(function (r) {
      if (r.ok) { var cp = r.clone(); caches.open(V).then(function (c) { c.put('app.enc', cp); }); }
      return r;
    }).catch(function () { return caches.match('app.enc'); }));
    return;
  }
  // Rahmen: erst Netz, bei Fehler Cache (so kommen Änderungen an der Entsperr-Seite an)
  e.respondWith(fetch(req).then(function (r) {
    if (r.ok) { var cp = r.clone(); caches.open(V).then(function (c) { c.put(req, cp); }); }
    return r;
  }).catch(function () { return caches.match(req, { ignoreSearch: true }); }));
});
