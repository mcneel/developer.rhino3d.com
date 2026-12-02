// {{< tabs >}} / {{< tab >}} behaviour (layouts/shortcodes/tabs.html). Loaded once
// by partials/js-scripts.html when the page has a tabs control — after the
// content, so every control on the page is in the DOM when this runs.
(function () {
  function tabsOf(root) {
    return Array.prototype.slice.call(root.querySelectorAll(':scope > .modern-tabs__list > .modern-tabs__tab'));
  }
  function activate(btn, focus) {
    var root = btn.closest('.modern-tabs');
    tabsOf(root).forEach(function (b) {
      var on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(b.getAttribute('aria-controls'));
      if (panel) { panel.hidden = !on; panel.classList.toggle('is-active', on); }
    });
    if (focus) btn.focus();
  }
  document.querySelectorAll('.modern-tabs').forEach(function (root) {
    var btns = tabsOf(root);
    btns.forEach(function (btn, i) {
      btn.addEventListener('click', function () {
        activate(btn);
        if (history.replaceState) history.replaceState(null, '', '#' + btn.id);
      });
      btn.addEventListener('keydown', function (e) {
        var j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: btns.length - 1 }[e.key];
        if (j === undefined) return;
        e.preventDefault();
        activate(btns[(j + btns.length) % btns.length], true);
      });
    });
  });
  // Deep link: #<tab id>, #<panel id>, or any element inside a (hidden) panel.
  function openFromHash() {
    var hash = decodeURIComponent(location.hash.slice(1));
    var el = hash && document.getElementById(hash);
    if (!el) return;
    var btn = el.classList.contains('modern-tabs__tab') ? el : null;
    if (!btn) {
      var panel = el.closest('.modern-tabs__panel');
      btn = panel && document.getElementById(panel.getAttribute('aria-labelledby'));
    }
    if (!btn || btn.classList.contains('is-active')) return;
    activate(btn);
    if (el !== btn) el.scrollIntoView();
  }
  openFromHash();
  window.addEventListener('hashchange', openFromHash);
})();
