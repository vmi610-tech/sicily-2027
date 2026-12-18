// Sicilia 2027 — offline support.
// The app's own files are saved on the phone so the itinerary opens with no signal.
// When online, the newest version is fetched first (so updates still show up),
// falling back to the saved copy if the network is slow or missing.
// Live extras (weather, Google Maps) are not saved: they need a connection.

var CACHE = 'sicilia-2027-v1';
var APP_FILES = ['./', './index.html', './manifest.json', './sicily-icon.png', './sicily-maps.js'];
var FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
var NETWORK_TIMEOUT_MS = 3000;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(APP_FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function fromCache(req) {
  return caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      return hit || (req.mode === 'navigate' ? c.match('./index.html') : undefined);
    });
  });
}

// App files: try the network (max 3 s), save what comes back, else use the saved copy.
function networkFirst(req) {
  return new Promise(function (resolve) {
    var done = false;
    function finish(res) { if (!done && res) { done = true; resolve(res); } }
    var timer = setTimeout(function () { fromCache(req).then(finish); }, NETWORK_TIMEOUT_MS);
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req.url.split('?')[0], copy); });
      }
      clearTimeout(timer);
      if (res && res.ok) { finish(res); } else { fromCache(req).then(function (hit) { finish(hit || res); }); }
    }).catch(function () {
      clearTimeout(timer);
      fromCache(req).then(function (hit) { finish(hit || Response.error()); });
    });
  });
}

// Fonts never change: use the saved copy, fetch and save it the first time.
function cacheFirst(req) {
  return caches.open(CACHE).then(function (c) {
    return c.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { c.put(req, res.clone()); return res; });
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin === self.location.origin) { e.respondWith(networkFirst(req)); return; }
  if (FONT_HOSTS.indexOf(url.hostname) !== -1) { e.respondWith(cacheFirst(req)); }
  // Everything else (weather, Google Maps) goes straight to the network.
});
