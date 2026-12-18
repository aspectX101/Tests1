'use strict';
// Runs in <head> before the first paint: selects the canvas boot animation (eye-boot.js, tree-boot.js in winter) so the old splash never
// flashes up first, and sets its length for app.js: 5.8 s, 1.4 s with reduced motion.
(() => {
  try {
    // Design before the first paint: dark (default), light (Settings > Design or the sun button) or winter.
    // Winter season 1 Dec – 6 Jan: the tweaker starts in the winter design (winter.css / winter.js) unless another
    // design was chosen this season (h1tWinterChoice). Outside the season winter is not offered.
    const d = new Date(), m = d.getMonth();
    const season = m === 11 ? d.getFullYear() : m === 0 && d.getDate() <= 6 ? d.getFullYear() - 1 : null;
    window.H1T_WINTER_SEASON = season;
    let theme = localStorage.getItem('h1tTheme');
    if (season !== null) {
      let pick = null;
      try { pick = JSON.parse(localStorage.getItem('h1tWinterChoice') || 'null'); } catch { pick = null; }
      theme = pick && pick.season === season ? pick.theme : 'winter';
    }
    if (theme === 'winter' && season === null) theme = 'dark';
    if (theme === 'light' || theme === 'winter') document.documentElement.classList.add(theme);
    // the start animation follows the design: the code eye (eye-boot.js), in winter the code Christmas tree (tree-boot.js)
    document.documentElement.classList.add(theme === 'winter' ? 'tree-boot' : 'eye-boot');
    window.H1T_BOOT_MS = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1400 : theme === 'winter' ? 6000 : 5800;
    // The Halloween mode (with its boot greeting) was removed in 1.0.39; its stored values are no longer needed.
    localStorage.removeItem('h1tHalloween'); localStorage.removeItem('h1tBootName');
  } catch { /* normal boot */ }
})();
