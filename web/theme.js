/* Appearance theme: one choice stored in localStorage, applied on every page.
   This script runs in <head> before the stylesheets so the saved theme is
   already on <html data-theme="..."> when the page paints. */
(function () {
  var KEY = 'cm_theme';
  var VALID = ['black', 'navy', 'forest', 'plum', 'light'];

  function storedTheme() {
    try {
      var value = window.localStorage.getItem(KEY);
      return VALID.indexOf(value) !== -1 ? value : 'black';
    } catch (e) { /* storage may be unavailable */ }
    return 'black';
  }

  function applyTheme(value) {
    var theme = VALID.indexOf(value) !== -1 ? value : 'black';
    document.documentElement.setAttribute('data-theme', theme);
    try { window.localStorage.setItem(KEY, theme); } catch (e) { /* storage may be unavailable */ }
    return theme;
  }

  applyTheme(storedTheme());

  window.campusTheme = {
    themes: VALID,
    get: function () { return document.documentElement.getAttribute('data-theme') || 'black'; },
    set: applyTheme
  };

  /* Keep other open tabs/pages in sync when the theme changes in one of them. */
  window.addEventListener('storage', function (e) {
    if (e.key === KEY && VALID.indexOf(e.newValue) !== -1) {
      document.documentElement.setAttribute('data-theme', e.newValue);
    }
  });
})();
