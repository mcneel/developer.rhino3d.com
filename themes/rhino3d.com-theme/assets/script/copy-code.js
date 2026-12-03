// Code block buttons: copy to clipboard, and expand a tall or wide block to full screen (WWW-2803).
(function() {
  'use strict';

  var CONTEXT = '.highlight, .line-numbers, .modern-guide';
  // Also catches a tab that shows its block, where there is no hover on touch screens.
  var resizeObserver = window.ResizeObserver ? new ResizeObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.target._codeBlockUpdate) entry.target._codeBlockUpdate();
    });
  }) : null;
  var overlay = null;      // the full-screen view, made on first use
  var lastExpandButton = null;

  // Translated labels come from data attributes on the <script> tag (partials/highlightjs.html).
  var script = document.currentScript;
  function label(name, fallback) {
    return (script && script.getAttribute('data-' + name + '-label')) || fallback;
  }

  // A Chroma block with line numbers is a table of two <pre>s; treat the whole table as one panel.
  function panelFor(pre) {
    var highlight = pre.closest('.highlight');
    if (highlight && highlight.querySelectorAll('pre').length > 1 && highlight.querySelector('table')) {
      return highlight;
    }
    return pre;
  }

  // The code column only, so that line numbers are not copied.
  function codeText(panel) {
    var codes = panel.querySelectorAll('pre code');
    var code = codes.length ? codes[codes.length - 1] : panel;
    // highlightjs-line-numbers makes a table; innerText of a table adds tabs and blank lines (WWW-3959).
    var lines = code.querySelectorAll('td.hljs-ln-code');
    if (lines.length) {
      return Array.prototype.map.call(lines, function(td) {
        // The plugin draws an empty line as one space.
        return td.textContent === ' ' ? '' : td.textContent;
      }).join('\n');
    }
    return code.innerText;
  }

  function makeButton(className, label, icon) {
    var button = document.createElement('button');
    button.className = 'code-block-button ' + className;
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.innerHTML = '<i class="fas ' + icon + '"></i>';
    return button;
  }

  function makeCopyButton(getText) {
    var button = makeButton('copy-code-button', label('copy', 'Copy code to clipboard'), 'fa-copy');
    button.addEventListener('click', function() {
      var text = getText();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function() {
          showCopySuccess(button);
        }).catch(function(err) {
          console.error('Failed to copy: ', err);
          fallbackCopy(text, button);
        });
      } else {
        fallbackCopy(text, button);
      }
    });
    return button;
  }

  function addButtons() {
    var panels = [];
    document.querySelectorAll('pre code').forEach(function(code) {
      var panel = panelFor(code.parentElement);
      if (panels.indexOf(panel) < 0 && !panel.closest('.code-block, .code-expand-overlay')) {
        panels.push(panel);
      }
    });

    panels.forEach(function(panel) {
      // The buttons sit on a wrapper, so they stay in place when the panel scrolls.
      var wrapper = document.createElement('div');
      wrapper.className = 'code-block';
      panel.parentNode.insertBefore(wrapper, panel);
      wrapper.appendChild(panel);
      panel.classList.add('code-block-panel');

      var buttons = document.createElement('div');
      buttons.className = 'code-block-buttons';
      var expandButton = makeButton('expand-code-button', label('expand', 'Show code in full screen'), 'fa-expand');
      expandButton.hidden = true;
      expandButton.addEventListener('click', function() {
        openOverlay(panel, expandButton);
      });
      buttons.appendChild(makeCopyButton(function() { return codeText(panel); }));
      buttons.appendChild(expandButton);
      wrapper.appendChild(buttons);

      var update = function() { updateBlock(panel, buttons, expandButton); };
      // Hidden tabs have no size until they show, so check again when the reader gets to the block.
      wrapper.addEventListener('mouseenter', update);
      wrapper.addEventListener('focusin', update);
      wrapper._codeBlockUpdate = update;
      panel._codeBlockUpdate = update;
      if (resizeObserver) resizeObserver.observe(panel);
      update();
    });
  }

  // Show "expand" only when the block scrolls, and keep the buttons clear of the scroll bar.
  function updateBlock(panel, buttons, expandButton) {
    if (!panel.offsetParent) return;
    var style = getComputedStyle(panel);
    var scrollBar = panel.offsetWidth - panel.clientWidth -
      parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
    buttons.style.right = (8 + Math.max(0, scrollBar)) + 'px';
    expandButton.hidden = !(panel.scrollHeight > panel.clientHeight + 1 || panel.scrollWidth > panel.clientWidth + 1);
  }

  function updateAll() {
    document.querySelectorAll('.code-block').forEach(function(wrapper) {
      if (wrapper._codeBlockUpdate) wrapper._codeBlockUpdate();
    });
  }

  function buildOverlay() {
    overlay = document.createElement('div');
    overlay.className = 'code-expand-overlay';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Code');
    overlay.innerHTML = '<div class="code-expand-dialog"><div class="code-block-buttons"></div><div class="code-expand-body"></div></div>';

    var buttons = overlay.querySelector('.code-block-buttons');
    var closeButton = makeButton('close-code-button', label('close', 'Close full screen'), 'fa-times');
    closeButton.addEventListener('click', closeOverlay);
    buttons.appendChild(makeCopyButton(function() {
      return codeText(overlay.querySelector('.code-expand-body'));
    }));
    buttons.appendChild(closeButton);

    overlay.addEventListener('click', function(e) {
      if (e.target === overlay) closeOverlay();
    });
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && !overlay.hidden) closeOverlay();
    });
    document.body.appendChild(overlay);
  }

  function openOverlay(panel, expandButton) {
    if (!overlay) buildOverlay();
    var clone = panel.cloneNode(true);
    clone.classList.remove('code-block-panel');
    clone.classList.add('code-expand-clone');
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(function(el) { el.removeAttribute('id'); });

    // Code styles depend on these parents (font size, line numbers, colors), so copy them too.
    var content = clone;
    for (var el = panel.parentElement; el && el !== document.body; el = el.parentElement) {
      if (el.matches(CONTEXT)) {
        var shell = document.createElement(el.tagName);
        shell.className = el.className + ' code-expand-context';
        shell.appendChild(content);
        content = shell;
      }
    }

    var body = overlay.querySelector('.code-expand-body');
    body.innerHTML = '';
    body.appendChild(content);
    overlay.querySelector('.code-expand-dialog').style.backgroundColor = getComputedStyle(panel).backgroundColor;

    lastExpandButton = expandButton;
    overlay.hidden = false;
    document.documentElement.classList.add('code-expand-open');
    overlay.querySelector('.close-code-button').focus();
  }

  function closeOverlay() {
    overlay.hidden = true;
    overlay.querySelector('.code-expand-body').innerHTML = '';
    document.documentElement.classList.remove('code-expand-open');
    if (lastExpandButton) lastExpandButton.focus();
  }

  // Fallback copy method for older browsers
  function fallbackCopy(text, button) {
    var textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();

    try {
      document.execCommand('copy');
      showCopySuccess(button);
    } catch (err) {
      console.error('Fallback copy failed: ', err);
    }

    document.body.removeChild(textArea);
  }

  // Show success feedback
  function showCopySuccess(button) {
    var originalHTML = button.innerHTML;
    button.innerHTML = '<i class="fas fa-check"></i>';
    button.classList.add('copied');

    setTimeout(function() {
      button.innerHTML = originalHTML;
      button.classList.remove('copied');
    }, 2000);
  }

  var resizeQueued = false;
  window.addEventListener('resize', function() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(function() { resizeQueued = false; updateAll(); });
  });
  // Fonts and line numbers can change the size of a block after it is made.
  window.addEventListener('load', updateAll);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addButtons);
  } else {
    addButtons();
  }
})();
