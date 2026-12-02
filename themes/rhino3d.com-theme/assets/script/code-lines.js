// Line highlights in code blocks (WWW-2802): hl_lines from the code fence, and
// links like #add-circle-L5-L7, #code-2-L5 or #L5 (first block). Click a line
// number to make a link; shift-click to make a range.
// Works with Chroma (Hugo) output and with highlight.js + its line-numbers plugin.
(function (w, d) {
  'use strict';
  if (w.codeLines) return;

  var HL = 'code-line-hl';
  var TARGET = 'code-line-target';
  var LINK = 'code-line-link';
  var HASH_RE = /^(?:(.+?)-)?L(\d+)(?:-L(\d+))?$/;
  var MAX_TRIES = 50;

  var blocks = [];
  var rangeStart = null;

  // Call before hljs.highlightAll(): highlight.js cannot read Chroma's line-number
  // markup, so give it plain code and let its line-numbers plugin draw the numbers.
  function prepareHljs() {
    each(d.querySelectorAll('div.highlight'), function (wrap) {
      var table = chromaTable(wrap);
      var inline = wrap.getAttribute('data-linenos') === 'inline';
      if (!table && !inline) return;

      var code, start;
      if (table) {
        var pres = table.querySelectorAll('pre');
        start = parseInt(pres[0].textContent, 10);
        code = pres[pres.length - 1].querySelector('code');
        var plain = d.createElement('code');
        plain.className = code.className;
        plain.textContent = code.textContent;
        var pre = d.createElement('pre');
        pre.appendChild(plain);
        wrap.innerHTML = '';
        wrap.appendChild(pre);
        code = plain;
      } else {
        code = wrap.querySelector('pre > code');
        start = parseInt(code.textContent, 10);
        each(code.children, function (row) {
          if (row.children.length > 1) row.removeChild(row.firstElementChild);
        });
      }
      code.setAttribute('data-ln-start-from', isFinite(start) ? start : 1);
      wrap.classList.add('line-numbers');
    });
  }

  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  // Chroma's linenos=table output: one <pre> for the numbers, one for the code.
  function chromaTable(wrap) {
    var table = wrap.querySelector('table:not(.hljs-ln)');
    return table && table.querySelector('pre') ? table : null;
  }

  function lineCount(code) {
    return code.textContent.replace(/\n$/, '').split('\n').length;
  }

  // False while highlight.js or its line-numbers plugin has not finished the block.
  function isReady(code) {
    if (!w.hljs || code.classList.contains('nohighlight')) return true;
    if (!code.classList.contains('hljs')) {
      // highlight.js skips languages it does not know (for example "fallback").
      var lang = /\blanguage-(\S+)/.exec(code.className);
      return !!lang && !w.hljs.getLanguage(lang[1]);
    }
    if (w.hljs.lineNumbersBlock && lineCount(code) > 1 && !code.querySelector('table.hljs-ln')) return false;
    return true;
  }

  // Maps each shown line number to the elements that draw that line.
  function readLines(wrap, code) {
    var lines = {};
    var nums = {};
    function add(n, els, num) {
      if (!isFinite(n)) return;
      lines[n] = els;
      if (num) nums[n] = num;
    }

    var rows = code.querySelectorAll('table.hljs-ln tr');
    if (rows.length) {
      each(rows, function (tr) {
        var td = tr.querySelector('td.hljs-ln-numbers');
        add(parseInt(td.getAttribute('data-line-number'), 10), [tr], td);
      });
    } else if (code.classList.contains('hljs')) {
      add(parseInt(code.getAttribute('data-ln-start-from'), 10) || 1, [code]);
    } else if (chromaTable(wrap)) {
      var pres = chromaTable(wrap).querySelectorAll('pre');
      var numRows = pres[0].querySelector('code').children;
      var codeRows = pres[pres.length - 1].querySelector('code').children;
      each(numRows, function (num, i) {
        add(parseInt(num.textContent, 10), [num, codeRows[i]], num);
      });
    } else if (wrap.getAttribute('data-linenos') === 'inline') {
      each(code.children, function (row) {
        var num = row.firstElementChild;
        add(parseInt(num.textContent, 10), [row], num);
      });
    } else {
      each(code.children, function (row, i) { add(i + 1, [row]); });
    }
    return { lines: lines, nums: nums };
  }

  function findBlocks() {
    var found = [];
    var seen = [];
    each(d.querySelectorAll('pre > code'), function (code) {
      var wrap = code.closest('div.highlight') || code.parentElement;
      if (seen.indexOf(wrap) !== -1) return;
      // Skip the number column of a Chroma table.
      var table = chromaTable(wrap);
      if (table) {
        var pres = table.querySelectorAll('pre');
        code = pres[pres.length - 1].querySelector('code');
      }
      seen.push(wrap);
      found.push({ wrap: wrap, code: code });
    });
    return found;
  }

  function parseRanges(text) {
    var out = [];
    each(String(text || '').split(','), function (part) {
      var m = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(part);
      if (m) out.push([+m[1], m[2] ? +m[2] : +m[1]]);
    });
    return out;
  }

  function mark(block, from, to, cls) {
    var marked = [];
    // Clamp, so a link like #L1-L999999 does not loop for long.
    var last = Math.min(Math.max(from, to), block.end);
    for (var n = Math.max(Math.min(from, to), block.start); n <= last; n++) {
      each(block.lines[n] || [], function (el) {
        el.classList.add(cls);
        marked.push(el);
      });
    }
    return marked;
  }

  function blockById(id) {
    for (var i = 0; i < blocks.length; i++) if (blocks[i].id === id) return blocks[i];
    return null;
  }

  function readHash() {
    var hash;
    try { hash = decodeURIComponent(w.location.hash.slice(1)); } catch (e) { return null; }
    if (!hash) return null;
    var m = HASH_RE.exec(hash);
    if (m) {
      var block = m[1] ? blockById(m[1]) : blocks[0];
      if (block) return { block: block, from: +m[2], to: m[3] ? +m[3] : +m[2] };
    }
    return null;
  }

  function applyHash(scroll) {
    each(d.querySelectorAll('.' + TARGET), function (el) { el.classList.remove(TARGET); });
    var sel = readHash();
    if (!sel) return;
    var marked = mark(sel.block, sel.from, sel.to, TARGET);
    if (scroll && marked.length) marked[0].scrollIntoView({ block: 'center' });
  }

  function onClick(e) {
    var num = e.target.closest && e.target.closest('.' + LINK);
    if (!num || !num._codeLine) return;
    e.preventDefault();
    var here = num._codeLine;
    var from = here.n;
    var to = here.n;
    if (e.shiftKey && rangeStart && rangeStart.block === here.block) {
      from = Math.min(rangeStart.n, here.n);
      to = Math.max(rangeStart.n, here.n);
    } else {
      rangeStart = here;
    }
    var hash = here.block.id + '-L' + from + (to !== from ? '-L' + to : '');
    w.history.replaceState(null, '', '#' + hash);
    applyHash(false);
  }

  function init(tries) {
    var found = findBlocks();
    var waiting = found.some(function (f) { return !isReady(f.code); });
    if (waiting && tries < MAX_TRIES) {
      w.setTimeout(function () { init(tries + 1); }, 40);
      return;
    }

    blocks = found.map(function (f, i) {
      var info = readLines(f.wrap, f.code);
      var id = f.wrap.id;
      if (!id) {
        id = 'code-' + (i + 1);
        if (!d.getElementById(id)) f.wrap.id = id;
      }
      var keys = Object.keys(info.lines).map(Number);
      var block = {
        id: id,
        lines: info.lines,
        start: keys.length ? Math.min.apply(null, keys) : 1,
        end: keys.length ? Math.max.apply(null, keys) : 0
      };
      Object.keys(info.nums).forEach(function (n) {
        info.nums[n].classList.add(LINK);
        info.nums[n]._codeLine = { block: block, n: +n };
      });
      // hl_lines counts from the first line of the block, as in Hugo.
      parseRanges(f.wrap.getAttribute('data-hl-lines')).forEach(function (r) {
        mark(block, block.start + r[0] - 1, block.start + r[1] - 1, HL);
      });
      return block;
    });

    applyHash(true);
    w.addEventListener('hashchange', function () { applyHash(true); });
    d.addEventListener('click', onClick);
  }

  w.codeLines = { prepareHljs: prepareHljs };

  // Wait one turn so highlight.js (DOMContentLoaded) runs first.
  function start() { w.setTimeout(function () { init(0); }, 0); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start);
  else start();
})(window, document);
