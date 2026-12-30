/*
  Lets the app open with no internet (after the first visit).
  It always tries the internet first, so your edits show up right away.
*/
var CACHE = "chair-flying-v246";
var FILES = [
  "./", "./index.html", "./style.css", "./game.js", "./data.js", "./scene.js", "./sound.js",
  "./holding.css", "./holding-data.js", "./holding-math.js", "./holding-vor.js", "./holding.js",
  "./cockpit.css", "./avionics.js", "./panel3d.js", "./freecam.js", "./cockpit-data.js", "./cockpit.js",
  "./manifest.json", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES).then(function () {
      // Holding Practice's chart pictures: whatever holding-data.js lists.
      return fetch("./holding-data.js", { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (t) {
        return c.addAll(t.match(/chart\/[\w-]+\.webp/g));
      }).catch(function () {});
    }).then(function () {
      // The radio voice clips: whatever voices/index.json lists (skipped if it's missing).
      return fetch("./voices/index.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (idx) {
        var clips = Object.keys(idx).map(function (k) { return "./voices/" + idx[k]; })
          .filter(function (f, i, all) { return all.indexOf(f) === i; });
        return c.addAll(["./voices/index.json"].concat(clips));
      }).catch(function () {});
    }).then(function () {
      // And the ones for Cockpit and Radios.
      return fetch("./voices/cockpit/index.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (list) {
        return c.addAll(list.map(function (f) { return "./voices/cockpit/" + f; }));
      }).catch(function () {});
    }).then(function () {
      // And the preflight's voice guide.
      return fetch("./voices/preflight/index.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (idx) {
        return c.addAll(["./voices/preflight/index.json"].concat(Object.keys(idx).map(function (k) { return "./voices/preflight/" + idx[k]; })));
      }).catch(function () {});
    });
  }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // "no-store" = always download the file fresh when online, never reuse an old copy.
    fetch(e.request, { cache: "no-store" }).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true });
    })
  );
});
