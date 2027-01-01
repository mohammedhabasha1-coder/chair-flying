/*
  Lets the app open with no internet (after the first visit).
  It always tries the internet first, so your edits show up right away.
*/
var CACHE = "chair-flying-v283";
var FILES = [
  "./", "./index.html", "./style.css", "./game.js", "./data.js", "./scene.js", "./sound.js",
  "./holding.css", "./holding-data.js", "./holding-math.js", "./holding-vor.js", "./holding.js",
  "./cockpit.css", "./avionics.js", "./gps-data.js", "./gps-obst.js", "./gps.js", "./gps-more.js", "./gps-procdata.js", "./gps-proc.js", "./gps-near.js", "./gps-world.js", "./gps-world/world.json", "./g3x.js", "./g3x-pages.js", "./g3x-more.js", "./radios.js", "./autopilot.js", "./g5.js", "./gps-font.woff2", "./gps-terrain0.webp", "./gps-terrain1.webp", "./gps-terrain2.webp", "./panel3d.js", "./freecam.js", "./film.js", "./cockpit-data.js", "./cockpit.js",
  "./look.js", "./sky.css", "./sky-data.js", "./sky.js", "./clouds.webp", "./ifr.css", "./ifr-data.js", "./ifr.js", "./plates/ils18.webp", "./plates/rnav18.webp", "./plates/rnav36.webp", "./plates/vordme-a.webp", "./plates/garland6.webp", "./plates/joepool8.webp", "./plates/kingdom5.webp", "./plates/texoma5.webp", "./plates/airport.webp",
  "./manifest.json", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"
];

// Saves a list of files, six at a time. One that fails is tried once more, then skipped (it is saved when it's first used).
function save(c, list) {
  var at = 0;
  function one(f, again) {
    return fetch(f, { cache: "no-store" }).then(function (r) { if (!r.ok) throw r.status; return c.put(f, r); })
      .catch(function () { return again ? one(f, false) : null; });
  }
  function next() { return at < list.length ? one(list[at++], true).then(next) : null; }
  return Promise.all([0, 1, 2, 3, 4, 5].map(next));
}

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return save(c, FILES).then(function () {
      // Holding Practice's chart pictures: whatever holding-data.js lists.
      return fetch("./holding-data.js", { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (t) {
        return save(c, t.match(/chart\/[\w-]+\.webp/g));
      }).catch(function () {});
    }).then(function () {
      // The radio voice clips: whatever voices/index.json lists (skipped if it's missing).
      return fetch("./voices/index.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (idx) {
        var clips = Object.keys(idx).map(function (k) { return "./voices/" + idx[k]; })
          .filter(function (f, i, all) { return all.indexOf(f) === i; });
        return save(c, ["./voices/index.json"].concat(clips));
      }).catch(function () {});
    }).then(function () {
      // And the ones for Cockpit and Radios.
      return fetch("./voices/cockpit/index.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (list) {
        return save(c, list.map(function (f) { return "./voices/cockpit/" + f; }));
      }).catch(function () {});
    }).then(function () {
      // And Garmin and IFR practice's.
      return fetch("./voices/ifr/index.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (idx) {
        return save(c, Object.keys(idx).map(function (k) { return "./voices/ifr/" + k; }));
      }).catch(function () {});
    }).then(function () {
      // And the preflight's voice guide.
      return fetch("./voices/preflight/index.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (idx) {
        return save(c, ["./voices/preflight/index.json"].concat(Object.keys(idx).map(function (k) { return "./voices/preflight/" + idx[k]; })));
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
      if (res.status === 200) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true });
    })
  );
});
