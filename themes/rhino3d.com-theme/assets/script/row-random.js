/*
 * row-random.js — random columns for {{< row random="N" >}}.
 *
 * Loaded by partials/js-scripts.html when a page rendered at least one row
 * with a random param (the shortcode sets the "has_row_random" page store
 * flag). The stylesheet shows only the first N columns of such a row; this
 * moves N columns picked at random to the front, so each page load shows a
 * different set.
 *
 *   <div class="flex-container" data-random="3">
 *     <div class="column">…</div> × any number
 *   </div>
 */
(function () {
  'use strict';

  document.querySelectorAll('.flex-container[data-random]').forEach(function (row) {
    var count = parseInt(row.getAttribute('data-random'), 10);
    var columns = Array.prototype.filter.call(row.children, function (child) {
      return child.classList.contains('column');
    });

    // Partial Fisher–Yates: the first `count` entries end up a random pick.
    for (var i = 0; i < Math.min(count, columns.length); i++) {
      var j = i + Math.floor(Math.random() * (columns.length - i));
      var picked = columns[j];
      columns[j] = columns[i];
      columns[i] = picked;
    }

    // Insert in reverse so the picks keep their shuffled order at the front.
    for (var k = Math.min(count, columns.length) - 1; k >= 0; k--) {
      row.insertBefore(columns[k], row.firstChild);
    }
  });
})();
