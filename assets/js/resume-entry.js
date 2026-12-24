/* "Continue where you left off" / "Track your progress" entry on /, /coursework.html and /assignments.html.
 * Read only: localStorage 'ignou-last-page' (common-chrome.js) and 'mapc-progress-local-v2' (unit-progress.js,
 * study-progress.js). Never writes storage, sends nothing, opens nothing.
 * Mount: [data-resume-entry] (index.html via scripts/build-landing.mjs, assignments.html). It ships hidden with the
 * new-visitor sentence inside, and an inline script unhides it before first paint, so new visitors see no shift.
 * coursework.html renders <main> from coursework.js, so here the entry is created after its intro (catalogue view only).
 * On / the entry stays hidden while the study-kit card (#igknow-study-kit-mount) is showing.
 * On / returning visitors get the entry at the top of the hero instead ([data-resume-top], filled before first paint
 * by the inline script from scripts/resume-inline.mjs, which mirrors lastPage() and doneUnits()): this script refills
 * it (MAPC course links need window.IGNOU_COURSES) and keeps the lower [data-resume-entry] hidden. */
(() => {
  'use strict';
  const LAST = 'ignou-last-page', KIT = 'igknow-study-kit-mount';
  const BAPCH_NOTES = /^(?:bpcc1(?:0[1-9]|1[0-4])|bpce14[1-3])$/; // BAPCH courses with unit notes (ba-psychology/bpcc-101 … bpcc-114, bpce-141 … bpce-143)

  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };

  // Mirrors lastPage() in assets/js/onboarding.js, and also resolves the URL so "//host" cannot leave the site.
  const lastPage = () => {
    try {
      const raw = (read(LAST) || '').trim();
      if (!raw) return null;
      let url = raw, title = '';
      if (raw[0] === '{') {
        const o = JSON.parse(raw);
        if (!o || typeof o !== 'object') return null;
        url = o.url || o.path || o.href || '';
        title = o.title || o.name || o.label || '';
      }
      if (typeof url !== 'string' || !(url = url.trim()) || /^(javascript|data|vbscript):/i.test(url)) return null;
      if (!/^https?:\/\//i.test(url) && url[0] !== '/') url = '/' + url;
      const u = new URL(url, location.href);
      if (!/^https?:$/.test(u.protocol) || u.origin !== location.origin) return null;
      return { href: u.pathname + u.search + u.hash, title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 160) : 'Your last study page' };
    } catch { return null; }
  };

  // Units marked done whose course key matches `re`: total count and the course of the most recent one.
  // Single source of truth: scripts/resume-inline.mjs extracts this function at build time (keep self-contained, no comments inside).
  // @shared:doneUnits:start
  function doneUnits(re = /^[a-z]{1,5}\d{3}$/) {
    let data;
    try { data = JSON.parse(localStorage.getItem('mapc-progress-local-v2') || '{}'); } catch (e) { return { count: 0, course: null }; }
    let count = 0, course = null, latest = -1;
    if (!data || typeof data !== 'object') return { count, course };
    for (const [key, items] of Object.entries(data)) {
      if (!re.test(key) || !items || typeof items !== 'object') continue;
      for (const [item, row] of Object.entries(items)) {
        if (!/^unit-block-\d+-unit-\d+$/.test(item) || !row || row.status !== 'done') continue;
        count++;
        const at = Date.parse(row.updated_at || '') || 0;
        if (at > latest) { latest = at; course = key; }
      }
    }
    return { count, course };
  }
  // @shared:doneUnits:end

  // Course key → { href, label }. MAPC via window.IGNOU_COURSES; BAPCH by pattern; otherwise the programme hub.
  const coursePage = key => {
    if (/^m(?:pce)?\d{3}$/.test(key)) {
      const c = (Array.isArray(window.IGNOU_COURSES) ? window.IGNOU_COURSES : []).find(x => x && x.key === key);
      if (c && typeof c.path === 'string' && /^[\w%.\- /]+\.html$/.test(c.path)) return { href: '/' + c.path, label: `Continue with ${c.code || key.toUpperCase()}` };
      return { href: '/mapc/', label: 'Open your MAPC courses' };
    }
    if (BAPCH_NOTES.test(key)) { const code = `${key.slice(0, 4)}-${key.slice(4)}`; return { href: `/ba-psychology/${code}.html`, label: `Continue with ${code.toUpperCase()}` }; }
    if (/^bp[a-z]{1,3}\d{3}$/.test(key)) return { href: '/ba-psychology/', label: 'Open your BAPCH courses' };
    return { href: '/coursework.html', label: 'Continue studying' };
  };

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const units = n => `${n} unit${n === 1 ? '' : 's'}`;

  // compact (the top entry on /): with a saved page, no units-done line, so the card stays short.
  const fillReturning = (mount, last, done, compact = false) => {
    const target = last ? { href: last.href, label: 'Continue studying' } : coursePage(done.course);
    const card = el('div', 'igk-resume-card');
    card.append(el('p', 'igk-resume-title', 'Continue where you left off'));
    if (last) card.append(el('p', 'igk-resume-page', last.title));
    if (done.count && !(compact && last)) card.append(el('p', 'igk-resume-meta', `You have marked ${units(done.count)} done on this device.`));
    const link = el('a', 'igk-resume-link', target.label);
    link.href = target.href;
    const arrow = el('span', null, ' →'); arrow.setAttribute('aria-hidden', 'true');
    link.append(arrow);
    card.append(link);
    mount.replaceChildren(card);
    mount.classList.add('igk-resume--back');
    mount.setAttribute('aria-label', 'Continue studying');
  };

  // coursework.html: no static mount (coursework.js rewrites <main>); add one after the catalogue intro.
  const courseworkMount = () => {
    const main = document.getElementById('content');
    if (!main || new URLSearchParams(location.search).has('course') || document.documentElement.classList.contains('igk-embedded')) return null;
    const intros = main.querySelectorAll(':scope > h1 ~ p.intro');
    if (!intros.length) return null;
    let after = intros[0];
    while (after.nextElementSibling && after.nextElementSibling.matches('p.intro')) after = after.nextElementSibling;
    const mount = el('section', 'igk-resume');
    mount.dataset.resumeEntry = '';
    mount.setAttribute('aria-label', 'Track your progress');
    const p = el('p', 'igk-resume-hint');
    p.append('Track your progress: open any unit’s notes and tap “Mark unit done”. It stays on this device, no account needed.');
    mount.append(p);
    after.after(mount);
    return mount;
  };

  // Created as soon as this script runs (it is loaded after coursework.js), so the hint lands with the catalogue.
  let early = null;
  try { if (/\/coursework(?:\.html)?$/.test(location.pathname) && !document.querySelector('[data-resume-entry]')) early = courseworkMount(); } catch {}

  const init = () => {
    const mount = document.querySelector('[data-resume-entry]') || early;
    if (!mount) return;
    const last = lastPage(), done = doneUnits();
    // On /, returning visitors see the entry at the top of the hero; the lower one then stays hidden.
    const top = document.querySelector('[data-resume-top]');
    const atTop = !!(top && (last || done.count));
    if (atTop) { fillReturning(top, last, done, true); top.hidden = false; }
    else if (last || done.count) fillReturning(mount, last, done);
    // On /, the study-kit card already offers "Continue where you left off": stay hidden while it shows.
    const kit = document.getElementById(KIT);
    const sync = () => {
      mount.hidden = atTop || !!(kit && !kit.hidden && kit.innerHTML.trim());
      if (atTop && kit) kit.querySelectorAll('.ob-cn').forEach(n => n.remove());
    };
    sync();
    if (kit && 'MutationObserver' in window) new MutationObserver(sync).observe(kit, { attributes: true, attributeFilter: ['hidden'], childList: true });
  };

  // Run once every deferred script has run (course-registry.js and coursework.js may come later in the page,
  // onboarding.js has rendered the kit card): DOMContentLoaded, not the 'interactive' state deferred scripts see.
  let ran = false;
  const start = () => { if (ran) return; ran = true; try { init(); } catch {} };
  try {
    if (document.readyState === 'complete') start();
    else { document.addEventListener('DOMContentLoaded', start); window.addEventListener('load', start); }
  } catch {}
})();
