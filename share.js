// Progressive-enhancement "Share with your batch" control for .igk-share blocks.
// Uses navigator.share where available; otherwise reveals WhatsApp and Copy link options.
// Always appends ?ref=share&utm_source=share&utm_medium=<native|whatsapp|copy> to the canonical URL.
(() => {
  const blocks = [...document.querySelectorAll('.igk-share[data-share-url]')];
  if (!blocks.length) return;

  const SHARE_ICON = '<svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';

  const buildUrl = (base, medium) => {
    const clean = String(base || '').split(/[?#]/)[0];
    return `${clean}?ref=share&utm_source=share&utm_medium=${encodeURIComponent(medium)}`;
  };

  const waHref = (text, url) => `https://wa.me/?text=${encodeURIComponent(`${text}: ${url}`)}`;

  const track = method => {
    try { if (typeof window.igkTrack === 'function') window.igkTrack('share_click', { method }); } catch {}
  };

  function fallbackCopy(value, returnFocusTo) {
    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.append(ta);
      ta.select();
      ta.setSelectionRange(0, value.length);
      const ok = document.execCommand('copy');
      ta.remove();
      if (returnFocusTo && typeof returnFocusTo.focus === 'function') returnFocusTo.focus();
      return !!ok;
    } catch {
      return false;
    }
  }

  async function copyText(value, returnFocusTo) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {}
    return fallbackCopy(value, returnFocusTo);
  }

  blocks.forEach((root, index) => {
    const baseUrl = root.dataset.shareUrl;
    const shareText = root.dataset.shareText || document.title;
    const shareTitle = root.dataset.shareTitle || document.title;
    if (!baseUrl) return;

    const menuId = `igk-share-options-${index + 1}`;
    const canNative = typeof navigator.share === 'function';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'igk-share-btn';
    btn.innerHTML = `${SHARE_ICON}<span>Share with your batch</span>`;
    if (!canNative) {
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', menuId);
    }

    const menu = document.createElement('div');
    menu.className = 'igk-share-options';
    menu.id = menuId;
    menu.hidden = true;

    const wa = document.createElement('a');
    wa.className = 'igk-share-opt';
    wa.href = waHref(shareText, buildUrl(baseUrl, 'whatsapp'));
    wa.target = '_blank';
    wa.rel = 'noopener noreferrer';
    wa.innerHTML = 'WhatsApp<span class="visually-hidden"> (opens in a new tab)</span>';
    wa.addEventListener('click', () => track('whatsapp'));

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'igk-share-opt';
    copyBtn.textContent = 'Copy link';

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

    const setOpen = open => {
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-controls', menuId);
    };

    copyBtn.addEventListener('click', async () => {
      const url = buildUrl(baseUrl, 'copy');
      const ok = await copyText(url, copyBtn);
      track('copy');
      announce(ok ? 'Link copied' : 'Copy the link from the address bar');
    });

    btn.addEventListener('click', async () => {
      if (canNative && !btn.hasAttribute('aria-expanded')) {
        const url = buildUrl(baseUrl, 'native');
        track('native');
        try {
          await navigator.share({ title: shareTitle, text: shareText, url });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          // Non-abort failure: fall back to WhatsApp + Copy link options.
          setOpen(true);
          return;
        }
      }
      setOpen(menu.hidden);
    });

    root.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !menu.hidden) {
        event.preventDefault();
        setOpen(false);
        btn.focus();
      }
    });

    document.addEventListener('click', event => {
      if (!menu.hidden && !root.contains(event.target)) setOpen(false);
    });

    menu.append(wa, copyBtn);
    root.replaceChildren(btn, menu, status);
  });
})();
