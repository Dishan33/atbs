// Progressive-enhancement "Share with your batch" control for .igk-share blocks (markup: scripts/discovery.mjs
// shareLink; without JavaScript it stays a plain WhatsApp link).
// Phones and tablets (touch-first pointer, Web Share API available): the native share sheet. Cancelling it does
// nothing: no copy, no menu. A share sheet that fails for another reason opens the options below instead.
// Everywhere else (and as that fallback): "Copy link" and WhatsApp. If the clipboard is unavailable or refuses,
// the link is shown in a read-only, labelled field, selected, for the student to copy by hand.
// The shared URL is always the production page URL (https://igknow.com + the page's canonical path) with
// ?ref=share&utm_source=share&utm_medium=<native|whatsapp|copy>: every other query parameter (internal=1,
// sign-in codes, views, sessions) and the #fragment are dropped. The share text comes from the page's markup
// (course code, unit heading): never anything about the student.
// Event: share_click (usage.js igkTrack, which honours DNT, GPC, the opt-out, bots and ?internal=1) with props
// method (native | copy | whatsapp), result (shared | cancelled | failed | copied | manual | opened) and page
// (the page-type tag from data-share-page). No URL, text or personal detail is sent.
(() => {
  const blocks = [...document.querySelectorAll('.igk-share[data-share-url]')];
  if (!blocks.length) return;

  const ORIGIN = 'https://igknow.com';
  const SHARE_ICON = '<svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';
  const PAGE_RE = /^[a-z_]{1,16}$/;

  // Path of the page's canonical URL (data-share-url), else of this page; always on the production host.
  const buildUrl = (base, medium) => {
    let pathname = '/';
    try { pathname = new URL(String(base || ''), ORIGIN).pathname || '/'; } catch { try { pathname = location.pathname || '/'; } catch {} }
    const url = new URL(pathname, ORIGIN);
    url.searchParams.set('ref', 'share');
    url.searchParams.set('utm_source', 'share');
    url.searchParams.set('utm_medium', medium);
    return url.href;
  };

  const waHref = (text, url) => `https://wa.me/?text=${encodeURIComponent(`${text}: ${url}`)}`;

  // Touch-first devices only: desktop browsers that also expose navigator.share get the copy-link menu.
  const touchFirst = () => { try { return !!window.matchMedia?.('(pointer: coarse)').matches; } catch { return false; } };
  const nativeShareFor = data => {
    if (typeof navigator.share !== 'function' || !touchFirst()) return false;
    try { return typeof navigator.canShare !== 'function' || navigator.canShare(data); } catch { return false; }
  };

  function fallbackCopy(value, returnFocusTo) {
    try {
      if (typeof document.execCommand !== 'function') return false;
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.setAttribute('aria-hidden', 'true');
      ta.tabIndex = -1;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.append(ta);
      ta.select();
      ta.setSelectionRange(0, value.length);
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
      if (returnFocusTo && typeof returnFocusTo.focus === 'function') returnFocusTo.focus();
      return !!ok;
    } catch {
      return false;
    }
  }

  async function copyText(value, returnFocusTo) {
    try {
      if (window.isSecureContext !== false && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {}
    return fallbackCopy(value, returnFocusTo);
  }

  blocks.forEach((root, index) => {
    const baseUrl = root.dataset.shareUrl;
    const shareText = root.dataset.shareText || document.title;
    const shareTitle = root.dataset.shareTitle || shareText;
    const page = PAGE_RE.test(root.dataset.sharePage || '') ? root.dataset.sharePage : 'other';
    if (!baseUrl) return;

    const track = (method, result) => {
      try { if (typeof window.igkTrack === 'function') window.igkTrack('share_click', { method, result, page }); } catch {}
    };

    const n = index + 1;
    const menuId = `igk-share-options-${n}`;
    const manualId = `igk-share-manual-${n}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'igk-share-btn';
    btn.innerHTML = `${SHARE_ICON}<span>Share with your batch</span>`;

    const menu = document.createElement('div');
    menu.className = 'igk-share-options';
    menu.id = menuId;
    menu.hidden = true;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'igk-share-opt';
    copyBtn.textContent = 'Copy link';

    const wa = document.createElement('a');
    wa.className = 'igk-share-opt';
    wa.href = waHref(shareText, buildUrl(baseUrl, 'whatsapp'));
    wa.target = '_blank';
    wa.rel = 'noopener noreferrer';
    wa.innerHTML = 'WhatsApp<span class="visually-hidden"> (opens in a new tab)</span>';
    wa.addEventListener('click', () => track('whatsapp', 'opened'));

    // Manual copy: shown only when copying to the clipboard failed.
    const manual = document.createElement('div');
    manual.className = 'igk-share-manual';
    manual.hidden = true;
    const manualLabel = document.createElement('label');
    manualLabel.className = 'igk-share-manual-label';
    manualLabel.htmlFor = manualId;
    manualLabel.textContent = 'Link to copy';
    const manualField = document.createElement('input');
    manualField.type = 'text';
    manualField.id = manualId;
    manualField.className = 'igk-share-manual-field';
    manualField.readOnly = true;
    manualField.spellcheck = false;
    manualField.setAttribute('autocapitalize', 'off');
    manualField.setAttribute('autocomplete', 'off');
    manualField.addEventListener('focus', () => manualField.select());
    manual.append(manualLabel, manualField);

    const status = document.createElement('span');
    status.className = 'igk-share-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    let statusTimer = null;
    const announce = msg => {
      clearTimeout(statusTimer);
      status.textContent = '';
      statusTimer = setTimeout(() => { status.textContent = msg; }, 30);
    };

    let nativeMode = nativeShareFor({ title: shareTitle, text: shareText, url: buildUrl(baseUrl, 'native') });
    const paintMode = () => {
      if (nativeMode) { btn.removeAttribute('aria-expanded'); btn.removeAttribute('aria-controls'); }
      else { btn.setAttribute('aria-expanded', String(!menu.hidden)); btn.setAttribute('aria-controls', menuId); }
    };
    const setOpen = open => {
      menu.hidden = !open;
      paintMode();
    };
    paintMode();

    const showManual = url => {
      manualField.value = url;
      manual.hidden = false;
      manualField.focus();
      manualField.select();
      try { manualField.setSelectionRange(0, url.length); } catch {}
      announce('Could not copy automatically. The link is selected in the box: copy it from there.');
    };

    copyBtn.addEventListener('click', async () => {
      const url = buildUrl(baseUrl, 'copy');
      const ok = await copyText(url, copyBtn);
      if (ok) {
        manual.hidden = true;
        track('copy', 'copied');
        announce('Link copied');
      } else {
        track('copy', 'manual');
        showManual(url);
      }
    });

    btn.addEventListener('click', async () => {
      if (!nativeMode) { setOpen(menu.hidden); return; }
      const url = buildUrl(baseUrl, 'native');
      try {
        await navigator.share({ title: shareTitle, text: shareText, url });
        track('native', 'shared');
      } catch (err) {
        // The student closed the share sheet: nothing else happens (no copy, no menu).
        if (err && err.name === 'AbortError') { track('native', 'cancelled'); return; }
        // Any other failure (not allowed here, no share target): offer Copy link and WhatsApp instead.
        track('native', 'failed');
        nativeMode = false;
        setOpen(true);
        copyBtn.focus();
      }
    });

    root.addEventListener('keydown', event => {
      if (event.key === 'Escape' && (!menu.hidden || !manual.hidden)) {
        event.preventDefault();
        manual.hidden = true;
        setOpen(false);
        btn.focus();
      }
    });

    document.addEventListener('click', event => {
      if (!menu.hidden && !root.contains(event.target)) { manual.hidden = true; setOpen(false); }
    });

    menu.append(copyBtn, wa);
    root.replaceChildren(btn, menu, manual, status);
  });
})();
