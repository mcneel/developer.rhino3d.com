// WWW-3899: swap {{< win >}} for {{< mac >}} content on a Mac computer.
(function () {
  'use strict';
  var p = (navigator.userAgentData && navigator.userAgentData.platform) ||
          navigator.platform || '';
  // iPadOS reports a Mac platform too; a touch screen rules it out (same test as segmented.js).
  if (/^mac/i.test(p) && !(navigator.maxTouchPoints > 1)) {
    document.documentElement.classList.add('os-mac');
  }
})();
