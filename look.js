/* Dark or light: what you picked on the home page, or else what your device uses. It puts "dark" on <html>; the colors are in
   style.css (:root.dark) and sky.css (html.dark). Loads first, so a page never flashes in the wrong colors. */
window.ChairFlyingLook = (function () {
  "use strict";
  var KEY = "chairFlyingLook", dark = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : { matches: false }, now = "auto";
  try { now = localStorage.getItem(KEY) || now; } catch (e) { /* private window */ }
  function show() { document.documentElement.classList.toggle("dark", now === "dark" || (now !== "light" && dark.matches)); }
  show();
  if (dark.addEventListener) dark.addEventListener("change", show);
  window.addEventListener("storage", function (e) { if (e.key === KEY) { now = e.newValue || "auto"; show(); } });
  return {
    get: function () { return now; },
    set: function (v) { now = v; show(); try { localStorage.setItem(KEY, v); } catch (e) { /* until you close it */ } }
  };
})();
