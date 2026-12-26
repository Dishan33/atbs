/* /my-progress.html: the visitor's study progress in one place, read from this browser.
 *   Continue where you left off: localStorage 'ignou-last-page' (common-chrome.js), validated as resume-entry.js lastPage().
 *   Units done: 'mapc-progress-local-v2' items unit-block-B-unit-U with status 'done' (unit-progress.js), per course,
 *     linked to the unit-notes pages listed in #mp-units-data (scripts/build-site.mjs: only pages in the release).
 *   Bookmarked pages: 'ignou-bookmarks' (common-chrome.js: 'ignou-reader:' + location.pathname).
 * Signed in with Google, account-sync.js merges the account copy into the same keys; this page renders again on its
 * 'mapc-sync' event, on auth changes and on 'storage' (other tabs). Free and complete signed out: the sign-in card is an
 * optional offer, dismissible for this tab session. Never writes progress; text from storage is set with textContent
 * only; links are same-origin paths only. Events: sign_in_start (source 'my_progress') from MapcAuth.signIn only. */
(() => {
  'use strict';
  const LAST = 'ignou-last-page', PROGRESS = 'mapc-progress-local-v2', BOOKMARKS = 'ignou-bookmarks';
  const NOT_NOW = 'igknow-mp-signin-notnow'; // sessionStorage: "Not now" chosen in this tab session
  const UNIT = /^unit-block-(\d+)-unit-(\d+)$/;
  const BM_PREFIX = 'ignou-reader:';
  const $ = sel => document.querySelector(sel);

  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const readJSON = (key, fallback) => { try { const v = JSON.parse(read(key) || 'null'); return v ?? fallback; } catch { return fallback; } };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const arrow = () => { const s = el('span', null, '→'); s.setAttribute('aria-hidden', 'true'); return s; };

  // Same rules as lastPage() in assets/js/resume-entry.js (and lp() in scripts/resume-inline.mjs): keep them in step.
  const lastPage = () => {
    try {
      const raw = (read(LAST) || '').trim();
      if (!raw) return null;
      let url = raw, title = '', time = null;
      if (raw[0] === '{') {
        const o = JSON.parse(raw);
        if (!o || typeof o !== 'object') return null;
        url = o.url || o.path || o.href || '';
        title = o.title || o.name || o.label || '';
        time = Number(o.time);
      }
      if (typeof url !== 'string' || !(url = url.trim()) || /^(javascript|data|vbscript):/i.test(url)) return null;
      if (!/^https?:\/\//i.test(url) && url[0] !== '/') url = '/' + url;
      const u = new URL(url, location.href);
      if (!/^https?:$/.test(u.protocol) || u.origin !== location.origin) return null;
      return {
        href: u.pathname + u.search + u.hash,
        title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 160) : 'Your last study page',
        time: Number.isFinite(time) && time > 0 ? time : null,
      };
    } catch { return null; }
  };

  // Units built into this release: { [course]: { b: '/folder/', u: { 'B-U': 'Unit U: title' } } }.
  let unitPages = {};
  try { const d = JSON.parse($('#mp-units-data')?.textContent || '{}'); if (d && typeof d === 'object') unitPages = d; } catch {}
  const unitPage = (course, b, u) => {
    const c = unitPages[course];
    if (!c || typeof c.b !== 'string' || !c.u || !Object.prototype.hasOwnProperty.call(c.u, `${b}-${u}`)) return null;
    return { href: `${c.b}block-${b}-unit-${u}.html`, title: typeof c.u[`${b}-${u}`] === 'string' ? c.u[`${b}-${u}`] : '' };
  };

  // Course key (m001, mpce031, bpcc101 …) → { code, name, href } from course-registry.js; unknown keys get the key only.
  const courseInfo = key => {
    const mapc = (Array.isArray(window.IGNOU_COURSES) ? window.IGNOU_COURSES : []).find(c => c && c.key === key);
    if (mapc) return { code: mapc.code || key.toUpperCase(), name: mapc.name || '', href: typeof mapc.path === 'string' ? '/' + mapc.path : null };
    for (const p of Array.isArray(window.IGNOU_PROGRAMMES) ? window.IGNOU_PROGRAMMES : []) {
      const c = (p && Array.isArray(p.courses) ? p.courses : []).find(x => x && typeof x.code === 'string' && x.code.toLowerCase().replace(/[^a-z0-9]/g, '') === key);
      if (c) return { code: c.code, name: c.name || '', href: typeof c.path === 'string' ? '/' + c.path : null };
    }
    const m = key.match(/^([a-z]+)(\d+)$/);
    return { code: m ? `${m[1]}-${m[2]}`.toUpperCase() : key.toUpperCase(), name: '', href: null };
  };

  // Units marked done, per course, most recent course first; units in block/unit order.
  const doneByCourse = () => {
    const data = readJSON(PROGRESS, {});
    const out = [];
    if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
    for (const [course, items] of Object.entries(data)) {
      if (!/^[a-z]{1,5}\d{3}$/.test(course) || !items || typeof items !== 'object') continue;
      const units = [];
      let latest = 0;
      for (const [item, row] of Object.entries(items)) {
        const m = item.match(UNIT);
        if (!m || !row || row.status !== 'done') continue;
        units.push({ b: Number(m[1]), u: Number(m[2]) });
        latest = Math.max(latest, Date.parse(row.updated_at || '') || 0);
      }
      if (units.length) out.push({ course, units: units.sort((x, y) => x.b - y.b || x.u - y.u), latest });
    }
    return out.sort((x, y) => y.latest - x.latest || x.course.localeCompare(y.course));
  };

  // Bookmarks → same-origin paths, newest first (the array is in the order they were added).
  const bookmarks = () => {
    const list = readJSON(BOOKMARKS, []);
    if (!Array.isArray(list)) return [];
    const seen = new Set(), out = [];
    for (const item of list.slice().reverse()) {
      if (typeof item !== 'string' || !item.startsWith(BM_PREFIX)) continue;
      const p = item.slice(BM_PREFIX.length);
      if (p[0] !== '/' || p[1] === '/' || p[1] === '\\') continue;
      try {
        const u = new URL(p, location.origin);
        if (u.origin !== location.origin || seen.has(u.pathname)) continue;
        seen.add(u.pathname);
        out.push(u.pathname);
      } catch {}
    }
    return out;
  };

  // A readable label from the path: a known unit page's title, else the file name tidied up.
  const decode = s => { try { return decodeURIComponent(s); } catch { return s; } };
  const knownUnitLabel = pathname => {
    const unit = pathname.match(/^(.*\/)block-(\d+)-unit-(\d+)\.html$/);
    if (!unit) return '';
    for (const [course, c] of Object.entries(unitPages)) {
      if (c && c.b === unit[1] && c.u && c.u[`${unit[2]}-${unit[3]}`]) return `${courseInfo(course).code} · Block ${unit[2]} · ${c.u[`${unit[2]}-${unit[3]}`]}`;
    }
    return '';
  };
  const pathLabel = pathname => {
    const known = knownUnitLabel(pathname);
    if (known) return known;
    const parts = decode(pathname).split('/').filter(Boolean);
    if (!parts.length) return 'Home page';
    let name = parts[parts.length - 1].replace(/\.html?$/i, '');
    if (name === 'index') name = parts[parts.length - 2] || 'Home page';
    name = name.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    const folder = parts.length > 1 ? parts[0].replace(/\s+-\s+.*$/, '') : '';
    return (folder && !name.toLowerCase().includes(folder.toLowerCase().replace(/\s+/g, '')) && folder !== name ? `${folder} · ` : '') + (name || 'Bookmarked page');
  };

  // Page titles fetched once per path (same origin only), to replace the path label.
  const titles = new Map();
  const cleanTitle = t => t.replace(/\s*[|·]\s*igknow\s*$/i, '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const fetchTitle = pathname => {
    if (titles.has(pathname)) return titles.get(pathname);
    const p = (typeof fetch === 'function' ? fetch(pathname, { credentials: 'same-origin' }) : Promise.reject(new Error('no fetch')))
      .then(r => (r.ok && r.url && new URL(r.url).origin === location.origin && /html/i.test(r.headers.get('content-type') || 'text/html') ? r.text() : ''))
      .then(html => {
        const m = String(html).match(/<title>([^<]*)<\/title>/i);
        if (!m) return '';
        const box = document.createElement('textarea');
        box.innerHTML = m[1];
        return cleanTitle(box.value);
      })
      .catch(() => '');
    titles.set(pathname, p);
    return p;
  };

  const units = n => `${n} unit${n === 1 ? '' : 's'} done`;
  const when = t => {
    try { return new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch { return ''; }
  };

  function renderLast(box, last) {
    const card = el('div', 'mp-card');
    card.append(el('p', 'mp-page', last.title));
    if (last.time) { const w = when(last.time); if (w) card.append(el('p', 'mp-muted', `Last opened ${w}`)); }
    const a = el('a', 'mp-link', 'Continue studying ');
    a.href = last.href;
    a.append(arrow());
    card.append(a);
    box.replaceChildren(card);
  }

  function renderUnits(box, list) {
    if (!list.length) {
      const card = el('div', 'mp-card');
      card.append(el('p', 'mp-muted', 'No units marked done yet. Open any unit’s notes and tap “Mark unit done” near the top of the page.'));
      box.replaceChildren(card);
      return;
    }
    const cards = list.map(({ course, units: done }) => {
      const info = courseInfo(course);
      const card = el('article', 'mp-card');
      const headId = `mp-course-${course}`;
      card.setAttribute('aria-labelledby', headId);
      const head = el('div', 'mp-course-head');
      const h3 = el('h3', null, info.name ? `${info.code} · ${info.name}` : info.code);
      h3.id = headId;
      head.append(h3);
      card.append(head, el('p', 'mp-count', units(done.length)));
      const ul = el('ul', 'mp-list');
      for (const { b, u } of done) {
        const li = el('li');
        const page = unitPage(course, b, u);
        const label = page && page.title ? `Block ${b} · ${page.title}` : `Block ${b}, Unit ${u}`;
        if (page) {
          const a = el('a');
          a.href = page.href;
          const tick = el('span', 'mp-tick', '✓'); tick.setAttribute('aria-hidden', 'true');
          a.append(tick, label);
          li.append(a);
        } else {
          const span = el('span', 'mp-item');
          const tick = el('span', 'mp-tick', '✓'); tick.setAttribute('aria-hidden', 'true');
          span.append(tick, label);
          li.append(span);
        }
        ul.append(li);
      }
      card.append(ul);
      if (info.href) {
        const a = el('a', 'mp-link', `Open ${info.code} `);
        a.href = info.href;
        a.append(arrow());
        card.append(a);
      }
      return card;
    });
    box.replaceChildren(...cards);
  }

  function renderBookmarks(box, list) {
    const card = el('div', 'mp-card');
    if (!list.length) {
      card.append(el('p', 'mp-muted', 'No bookmarks yet. On a notes page, use the bookmark button (“Bookmark this page”) at the top.'));
      box.replaceChildren(card);
      return;
    }
    const ul = el('ul', 'mp-list');
    list.forEach((pathname, i) => {
      const li = el('li');
      const a = el('a', null, pathLabel(pathname));
      a.href = pathname;
      li.append(a);
      ul.append(li);
      // Only a reasonable number of title requests; the rest keep their path label.
      if (i < 40 && !knownUnitLabel(pathname)) {
        fetchTitle(pathname).then(t => { if (t && a.isConnected) a.textContent = t; });
      }
    });
    card.append(ul);
    box.replaceChildren(card);
  }

  function render() {
    const last = lastPage(), done = doneByCourse(), marks = bookmarks();
    const empty = !last && !done.length && !marks.length;
    document.querySelectorAll('[data-mp-filled]').forEach(s => { s.hidden = empty; });
    const emptyBox = $('[data-mp-empty]');
    if (emptyBox) emptyBox.hidden = !empty;
    if (empty) return;
    const lastBox = $('[data-mp-last]');
    if (lastBox) {
      if (last) renderLast(lastBox, last);
      else {
        const card = el('div', 'mp-card');
        card.append(el('p', 'mp-muted', 'No study page saved yet. Open a course or unit page and it will show here.'));
        lastBox.replaceChildren(card);
      }
    }
    const unitsBox = $('[data-mp-units]');
    if (unitsBox) renderUnits(unitsBox, done);
    const bmBox = $('[data-mp-bookmarks]');
    if (bmBox) renderBookmarks(bmBox, marks);
  }

  // ---------- Optional sign-in card / signed-in status ----------
  const UNAVAILABLE = 'Sign-in is unavailable right now. Everything still works without an account.';
  const notNow = () => { try { return sessionStorage.getItem(NOT_NOW) === '1'; } catch { return false; } };
  const available = () => typeof window.MapcAuth?.signIn === 'function' && !!window.MapcSupabase?.url;
  const ago = iso => {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };
  // Wording matches the account menu (app-auth.js syncText).
  const syncText = () => {
    const st = window.MapcSync?.status?.() || { state: 'idle' };
    if (st.state === 'syncing') return 'Syncing…';
    if (st.state === 'synced') return `Synced ${ago(st.at)}`.trim() + '.';
    if (st.state === 'offline') return 'Offline: saved on this device, will sync when back online.';
    if (st.state === 'error') return 'Not synced yet: saved on this device, will retry.';
    return '';
  };

  function paintAccount() {
    const card = $('[data-mp-signin]'), signed = $('[data-mp-signed-in]'), text = $('[data-mp-sync-text]');
    const a = window.MapcAuth;
    const user = a?.getUser?.() || null;
    if (card) {
      if (!available() || user || notNow()) card.hidden = true;
      else if (a?.isReady?.()) card.hidden = false;
      // Not ready yet: leave it as the inline script set it (hidden while a saved session resolves).
    }
    if (signed) {
      signed.hidden = !user;
      if (text) { const t = user ? syncText() : ''; if (text.textContent !== t) text.textContent = t; }
    }
  }

  function setupAccount() {
    const card = $('[data-mp-signin]');
    const btn = $('[data-mp-signin-btn]'), later = $('[data-mp-notnow]'), status = $('[data-mp-signin-status]');
    btn?.addEventListener('click', async () => {
      if (!available()) { if (status) status.textContent = UNAVAILABLE; return; }
      btn.disabled = true;
      if (status) status.textContent = 'Opening Google sign-in…';
      let ok = false;
      try { ok = await window.MapcAuth.signIn({ source: 'my_progress' }); } catch {}
      if (!ok) { btn.disabled = false; if (status) status.textContent = UNAVAILABLE; }
    });
    later?.addEventListener('click', () => {
      try { sessionStorage.setItem(NOT_NOW, '1'); } catch {}
      if (card) card.hidden = true;
      // Focus stays on the page: move it to the heading so keyboard users are not dropped at the top.
      $('#content h1')?.focus();
    });
    addEventListener('pageshow', event => {
      if (!event.persisted) return;
      if (btn) btn.disabled = false;
      if (status) status.textContent = '';
      paintAccount();
      render();
    });
    const a = window.MapcAuth;
    try { a?.onChange?.(() => { paintAccount(); render(); }); } catch {}
    try { a?.whenReady?.(paintAccount); } catch {}
    try { window.MapcSync?.onStatus?.(paintAccount); } catch {}
    paintAccount();
  }

  const start = () => {
    try { render(); } catch {}
    try { setupAccount(); } catch {}
  };
  // Account merges (account-sync.js) and other tabs can change the store.
  addEventListener('mapc-sync', () => { try { render(); } catch {} });
  addEventListener('storage', event => {
    if (event.key === null || event.key === LAST || event.key === PROGRESS || event.key === BOOKMARKS) { try { render(); } catch {} }
  });
  // DOMContentLoaded: course-registry.js, app-auth.js and account-sync.js (deferred, appended after this file by the
  // build) have run by then. Not readyState: deferred scripts already see 'interactive'.
  let ran = false;
  const once = () => { if (ran) return; ran = true; start(); };
  if (document.readyState === 'complete') once();
  else { document.addEventListener('DOMContentLoaded', once, { once: true }); addEventListener('load', once, { once: true }); }
})();
