/*
 * search-filter.js — live card filter for {{< search-box filter="true" >}}.
 *
 * Loaded by partials/js-scripts.html when a page rendered at least one such
 * search box (the shortcode sets the "has_search_filter" page store flag).
 * As you type, every card in the page's .gallery-container grids whose text
 * doesn't contain all the typed words is hidden. A grid left with no cards is
 * hidden too, with the headings right above it and their table-of-contents
 * links; the "no matches" note after the box shows when nothing is left.
 *
 *   <form class="rh-search-box" data-search-filter>…</form>
 *   <p class="rh-search-box__empty" hidden>…</p>
 */
(function () {
  'use strict';

  function normalize(text) {
    // Case- and accent-insensitive, so "fillet" also finds "Fillét".
    return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  // The headings directly above a grid, plus their table-of-contents entries.
  function headingsAbove(gallery) {
    var found = [];
    var el = gallery.previousElementSibling;
    while (el && /^H[1-6]$/.test(el.tagName)) {
      found.push(el);
      if (el.id) {
        document.querySelectorAll('a[href="#' + CSS.escape(el.id) + '"]').forEach(function (link) {
          if (!el.contains(link)) found.push(link.closest('li') || link);
        });
      }
      el = el.previousElementSibling;
    }
    return found;
  }

  document.querySelectorAll('form[data-search-filter]').forEach(function (form) {
    var input = form.querySelector('input');
    var empty = form.nextElementSibling;
    var galleries = Array.prototype.map.call(
      document.querySelectorAll('.gallery-container'),
      function (gallery) {
        return {
          el: gallery,
          headings: headingsAbove(gallery),
          cards: Array.prototype.map.call(gallery.children, function (card) {
            return { el: card, text: normalize(card.textContent) };
          })
        };
      }
    );

    function apply() {
      var words = normalize(input.value).split(/\s+/).filter(Boolean);
      var total = 0;
      galleries.forEach(function (gallery) {
        var shown = 0;
        gallery.cards.forEach(function (card) {
          var match = words.every(function (word) { return card.text.indexOf(word) !== -1; });
          card.el.hidden = !match;
          if (match) shown++;
        });
        gallery.el.hidden = shown === 0;
        gallery.headings.forEach(function (el) { el.hidden = shown === 0; });
        total += shown;
      });
      if (empty && empty.classList.contains('rh-search-box__empty')) {
        empty.hidden = total > 0;
      }
    }

    input.addEventListener('input', apply);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      apply();
    });
  });
})();
