// Optional Google sign-in. Study content never waits on this file: signed-out visitors keep full
// access and progress stays on this device. There are no pop-ups or gates: entry points are the
// header button (mountHeader, called by common-chrome.js), the "Sign in to sync" link on revision
// panels (study-progress.js), the unit progress block (unit-progress.js), and the light inline entry
// and dismissible after-save card (feedback.js). All of them call signIn({ source }).
(() => {
  const AUTH_TIMEOUT_MS = 6000;
  const PROFILE_KEY = 'mapc-profile-synced-v1'; // fingerprint of the last profile upsert, to avoid one per page view
  const PROFILE_REFRESH_MS = 7 * 24 * 3600 * 1000;
  let currentUser = null;
  let ready = false;
  let fallbackTimer = null;
  const listeners = [];
  const headers = [];

  const clearFallback = () => { if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; } };
  const scheduleFallback = ms => {
    clearFallback();
    fallbackTimer = setTimeout(() => { if (!ready) setUser(null, 'INITIAL'); }, ms);
  };

  // Read before the library loads: supabase-js removes the PKCE verifier once it has used it.
  const RETURNING = !!window.MapcSupabase?.isOAuthReturn?.();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const supa = () => window.MapcSupabase || null;
  const sync = () => window.MapcSync || null;
  const hasClient = () => !!(window.sb && window.sb.auth);
  const withTimeout = (promise, ms = AUTH_TIMEOUT_MS) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
  const notify = () => listeners.slice().forEach(cb => { try { cb(currentUser); } catch {} });

  // Google account details from the session (user_metadata is filled from Google's openid/email/profile).
  const meta = () => currentUser?.user_metadata || {};
  const displayName = () => String(meta().full_name || meta().name || '').trim();
  const avatarUrl = () => { const url = String(meta().avatar_url || meta().picture || ''); return /^https:\/\//.test(url) ? url : ''; };
  const brokenAvatars = new Set(); // pictures that failed to load are not requested again on this page
  const userEmail = () => currentUser?.email || meta().email || '';

  // ---------- Polite announcements (one shared live region) ----------
  let live = null;
  function announce(text) {
    if (!document.body) return;
    if (!live) {
      live = document.createElement('div');
      live.className = 'visually-hidden';
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      document.body.append(live);
    }
    live.textContent = '';
    setTimeout(() => { live.textContent = text; }, 50);
  }

  // The library is loaded lazily by supabase-client.js; resolve to the client or null.
  const ensureClient = () => (hasClient() ? Promise.resolve(window.sb) : (supa()?.load?.() || Promise.resolve(null)))
    .then(client => { if (client) connect(); return hasClient() ? window.sb : null; });

  // ---------- Actions ----------
  // Google returns to this page's path (redirectTo); its query and hash are restored afterwards.
  const RETURN_KEY = 'mapc-auth-return';
  const SIGNIN_PENDING_KEY = 'igknow-signin-pending';
  const SIGNIN_TRACKED_KEY = 'igknow-signin-tracked';
  const SIGNIN_SOURCE_KEY = 'igknow-signin-source';
  // Where a sign-in started (header, unit_block, prompt, entry, revision_panel, …), for the funnel events.
  const sourceOf = opts => (opts && typeof opts.source === 'string' && /^[a-z_]{1,24}$/.test(opts.source) ? opts.source : 'other');
  let trackedSignIn = false;
  let signingIn = false;
  async function signIn(opts) {
    if (signingIn) return false;
    signingIn = true;
    setTimeout(() => { signingIn = false; }, 4000);
    trackedSignIn = false;
    const source = sourceOf(opts);
    try {
      sessionStorage.setItem(RETURN_KEY, JSON.stringify({ path: location.pathname, search: location.search, hash: location.hash }));
      sessionStorage.setItem(SIGNIN_PENDING_KEY, '1');
      sessionStorage.setItem(SIGNIN_SOURCE_KEY, source);
      sessionStorage.removeItem(SIGNIN_TRACKED_KEY);
    } catch {}
    if (window.igkTrack) window.igkTrack('sign_in_start', { method: 'google', source });
    paintHeaders({ busy: 'Opening Google…' });
    const client = await ensureClient();
    if (!client) {
      paintHeaders();
      announce('Sign-in is unavailable right now. Your progress is still saved on this device.');
      return false;
    }
    try {
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
      if (error) throw error;
      announce('Opening Google sign-in.');
      return true; // the browser now leaves for Google
    } catch {
      paintHeaders();
      announce('Could not open Google sign-in. Please try again; your progress is still saved on this device.');
      return false;
    }
  }

  async function signOut() {
    if (!hasClient()) return;
    // Best effort: send pending changes first, but never wait long. Data on this device is kept.
    try { await withTimeout(sync()?.flush?.() || Promise.resolve(), 3000); } catch {}
    try { await withTimeout(window.sb.auth.signOut({ scope: 'local' })); } catch {}
    trackedSignIn = false;
    try { sessionStorage.removeItem(SIGNIN_PENDING_KEY); sessionStorage.removeItem(SIGNIN_TRACKED_KEY); } catch {}
    if (currentUser) setUser(null, 'SIGNED_OUT');
  }

  // Keeps public.profiles in step with the Google account (name and picture can change).
  async function upsertProfile() {
    if (!currentUser || !hasClient()) return;
    const row = { id: currentUser.id, email: userEmail() || null, full_name: displayName() || null, avatar_url: avatarUrl() || null };
    const fingerprint = JSON.stringify(row);
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
      if (saved && saved.f === fingerprint && Date.now() - saved.t < PROFILE_REFRESH_MS) return;
    } catch {}
    try {
      const { error } = await withTimeout(window.sb.from('profiles').upsert(row, { onConflict: 'id' }));
      if (!error) localStorage.setItem(PROFILE_KEY, JSON.stringify({ f: fingerprint, t: Date.now() }));
    } catch {}
  }

  function setUser(user, event) {
    clearFallback();
    const previousId = currentUser?.id || null;
    currentUser = user || null;
    ready = true;
    const id = currentUser?.id || null;
    if (id !== previousId) {
      if (id) {
        upsertProfile();
        sync()?.setUser?.(id);
        if (event === 'SIGNED_IN') {
          announce(`Signed in as ${displayName() || userEmail()}. Syncing your progress.`);
          let pending = false, already = false, source = null;
          try {
            pending = sessionStorage.getItem(SIGNIN_PENDING_KEY) === '1';
            already = sessionStorage.getItem(SIGNIN_TRACKED_KEY) === id;
            source = sessionStorage.getItem(SIGNIN_SOURCE_KEY);
          } catch {}
          if (!trackedSignIn && !already && (RETURNING || pending)) {
            trackedSignIn = true;
            try { sessionStorage.removeItem(SIGNIN_PENDING_KEY); sessionStorage.removeItem(SIGNIN_SOURCE_KEY); sessionStorage.setItem(SIGNIN_TRACKED_KEY, id); } catch {}
            const props = { method: 'google' };
            if (source && /^[a-z_]{1,24}$/.test(source)) props.source = source;
            if (window.igkTrack) window.igkTrack('sign_in_complete', props);
          }
        }
      } else {
        sync()?.setUser?.(null);
        if (event === 'SIGNED_OUT') announce('Signed out. Your progress stays on this device.');
      }
    }
    paintHeaders();
    notify();
  }

  // Connects auth state once a client exists (immediately, or after lazy load).
  let connected = false;
  async function connect() {
    if (connected || !hasClient()) return;
    connected = true;
    const returning = RETURNING;
    let user = null;
    try {
      // getSession waits for supabase-js to finish reading the URL (detectSessionInUrl) on a return from Google.
      const { data } = await withTimeout(window.sb.auth.getSession(), returning ? 15000 : AUTH_TIMEOUT_MS);
      user = data?.session?.user || null;
    } catch { user = null; }
    if (returning) { supa()?.cleanUrl?.(); restoreReturnUrl(); }
    setUser(user, returning && user ? 'SIGNED_IN' : 'INITIAL');
    try {
      window.sb.auth.onAuthStateChange((event, session) => {
        // Defer: Supabase recommends not awaiting other client calls inside this callback.
        // setUser ignores repeats (TOKEN_REFRESHED, USER_UPDATED with the same id), so no sync loops.
        setTimeout(() => {
          const next = session?.user || null;
          if ((next?.id || null) === (currentUser?.id || null)) { if (next) currentUser = next; paintHeaders(); return; }
          setUser(next, event);
        }, 0);
      });
    } catch {}
  }

  function restoreReturnUrl() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(RETURN_KEY) || 'null');
      sessionStorage.removeItem(RETURN_KEY);
      if (saved && saved.path === location.pathname && !location.search && !location.hash && (saved.search || saved.hash)) {
        history.replaceState(history.state, '', location.pathname + (saved.search || '') + (saved.hash || ''));
      }
    } catch {}
  }

  // Runs cb once the page has loaded and the main thread is idle, so the optional
  // library never competes with first paint.
  function whenIdle(cb) {
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 2000 }) : setTimeout(cb, 200));
    if (document.readyState === 'complete') idle();
    else addEventListener('load', idle, { once: true });
  }

  async function bootstrap() {
    if (hasClient()) { scheduleFallback(AUTH_TIMEOUT_MS + 2000); await connect(); return; }
    const s = supa();
    // Back from Google with an error (for example the visitor cancelled): say so, tidy the URL.
    const error = s?.oauthError?.() || '';
    if (RETURNING && !new URLSearchParams(location.search).has('code') && error) {
      s.cleanUrl?.();
      restoreReturnUrl();
      try { sessionStorage.removeItem(SIGNIN_PENDING_KEY); } catch {}
      announce(/access_denied|cancel/i.test(error) ? 'Google sign-in was cancelled. You can keep studying signed out.' : 'Google sign-in did not complete. You can keep studying signed out.');
    }
    // The library is fetched only when needed: on the return from Google (right away, to finish
    // sign-in) or when a saved session exists (at idle time). Everyone else gets it on demand.
    if (RETURNING && new URLSearchParams(location.search).has('code')) {
      scheduleFallback(18000);
      try {
        const client = await ensureClient();
        if (!client) { s.cleanUrl?.(); setUser(null, 'INITIAL'); }
      } catch {
        if (!ready) setUser(null, 'INITIAL');
      }
      return;
    }
    if (s?.hasSavedSession?.()) {
      scheduleFallback(12000);
      whenIdle(async () => {
        try {
          if (!(await ensureClient())) setUser(null, 'INITIAL');
        } catch {
          if (!ready) setUser(null, 'INITIAL');
        }
      });
      return;
    }
    setUser(null, 'INITIAL');
  }

  // ---------- Header control ----------
  // Google "G" mark (inline SVG, no external asset).
  const G_MARK = '<svg class="site-account-g" viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

  const ago = iso => {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };
  function syncText() {
    const st = sync()?.status?.() || { state: 'idle' };
    if (st.state === 'syncing') return 'Syncing…';
    if (st.state === 'synced') return `Synced ${ago(st.at)}`.trim();
    if (st.state === 'offline') return 'Offline: saved on this device, will sync when back online';
    if (st.state === 'error') return 'Not synced yet: saved on this device, will retry';
    return 'Waiting to sync';
  }

  function mountHeader(slot) {
    if (!slot || slot.dataset.accountMounted) return;
    slot.dataset.accountMounted = '1';
    const uid = `site-account-${headers.length + 1}`;
    slot.innerHTML = `<span class="site-account-placeholder" aria-hidden="true"></span><button class="site-account-button" type="button" id="${uid}-button" hidden></button><div class="site-account-menu" id="${uid}-menu" role="menu" aria-labelledby="${uid}-button" hidden></div>`;
    const placeholder = slot.querySelector('.site-account-placeholder');
    const button = slot.querySelector('.site-account-button');
    const menu = slot.querySelector('.site-account-menu');
    const items = () => [...menu.querySelectorAll('[role="menuitem"]')];
    const isOpen = () => button.getAttribute('aria-expanded') === 'true';
    const close = (focus = false) => {
      if (!isOpen()) return;
      button.setAttribute('aria-expanded', 'false');
      menu.hidden = true;
      if (focus) button.focus();
    };
    const open = (which = 0) => {
      renderMenu();
      button.setAttribute('aria-expanded', 'true');
      menu.hidden = false;
      const list = items();
      list[which < 0 ? list.length - 1 : which]?.focus();
    };
    function renderMenu() {
      // The "Signed in as" line is visual only (a menu may contain only menu items); the button's
      // accessible name already says who is signed in.
      menu.innerHTML = `<div class="site-account-who" role="none" aria-hidden="true">Signed in as<strong>${esc(userEmail() || displayName())}</strong></div>`
        + `<button type="button" role="menuitem" tabindex="-1" data-account-sync><span>Sync status</span><small data-account-sync-text>${esc(syncText())}</small></button>`
        + '<button type="button" role="menuitem" tabindex="-1" data-account-signout><span>Sign out</span><small>Your progress stays on this device</small></button>';
    }
    // Re-render the button only when its content changes (sync status updates repaint often).
    let rendered = '';
    const setHTML = html => { if (html === rendered) return false; rendered = html; button.innerHTML = html; return true; };
    const header = {
      slot,
      paint(opts = {}) {
        // While a saved session or OAuth return is still resolving, hold the slot with a neutral,
        // non-focusable placeholder instead of flashing "Sign in" (no misleading button or SR text).
        if (!ready && !opts.busy) {
          close();
          slot.classList.add('is-loading');
          slot.classList.remove('is-signed-in');
          slot.setAttribute('aria-busy', 'true');
          placeholder.hidden = false;
          button.hidden = true;
          setHTML('');
          return;
        }
        slot.classList.remove('is-loading');
        slot.removeAttribute('aria-busy');
        placeholder.hidden = true;
        button.hidden = false;
        slot.classList.toggle('is-signed-in', !!currentUser);
        if (!currentUser) {
          close();
          button.removeAttribute('aria-haspopup');
          button.removeAttribute('aria-expanded');
          button.removeAttribute('aria-controls');
          button.setAttribute('aria-busy', String(!!opts.busy));
          setHTML(`${G_MARK}<span class="site-account-label">${esc(opts.busy || 'Sign in')}</span><span class="visually-hidden"> with Google (optional, syncs your progress)</span>`);
          return;
        }
        button.removeAttribute('aria-busy');
        button.setAttribute('aria-haspopup', 'menu');
        button.setAttribute('aria-controls', menu.id);
        if (!button.hasAttribute('aria-expanded')) button.setAttribute('aria-expanded', 'false');
        const name = displayName() || userEmail() || 'Account';
        const initial = esc((name.trim()[0] || '?').toUpperCase());
        const pic = brokenAvatars.has(avatarUrl()) ? '' : avatarUrl();
        if (setHTML(`<span class="site-account-avatar" aria-hidden="true">${pic ? `<img src="${esc(pic)}" alt="" width="28" height="28" referrerpolicy="no-referrer" decoding="async">` : ''}<span>${initial}</span></span><span class="site-account-label">${esc(name)}</span><span class="visually-hidden">: account menu, signed in as ${esc(userEmail() || name)}</span>`)) {
          // If Google's picture fails to load, the initial underneath shows instead.
          button.querySelector('img')?.addEventListener('error', event => { brokenAvatars.add(pic); event.currentTarget.remove(); }, { once: true });
        }
        const text = menu.querySelector('[data-account-sync-text]');
        if (text) text.textContent = syncText();
      },
    };
    button.addEventListener('click', () => {
      if (!currentUser) { signIn({ source: 'header' }); return; }
      if (isOpen()) close(); else open(0);
    });
    button.addEventListener('keydown', event => {
      if (!currentUser) return;
      if (event.key === 'ArrowDown') { event.preventDefault(); open(0); }
      else if (event.key === 'ArrowUp') { event.preventDefault(); open(-1); }
    });
    menu.addEventListener('keydown', event => {
      const list = items();
      const at = list.indexOf(document.activeElement);
      if (event.key === 'ArrowDown') { event.preventDefault(); list[(at + 1) % list.length]?.focus(); }
      else if (event.key === 'ArrowUp') { event.preventDefault(); list[(at - 1 + list.length) % list.length]?.focus(); }
      else if (event.key === 'Home') { event.preventDefault(); list[0]?.focus(); }
      else if (event.key === 'End') { event.preventDefault(); list[list.length - 1]?.focus(); }
      else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
      else if (event.key === 'Tab') close();
    });
    menu.addEventListener('click', async event => {
      const item = event.target.closest('[role="menuitem"]');
      if (!item) return;
      if (item.hasAttribute('data-account-signout')) { close(true); await signOut(); return; }
      if (item.hasAttribute('data-account-sync')) {
        announce('Syncing your progress.');
        const ok = await (sync()?.syncNow?.() || Promise.resolve(false));
        announce(ok ? 'Your progress is synced.' : 'Could not sync right now. Your progress is saved on this device and will sync later.');
      }
    });
    document.addEventListener('click', event => { if (!slot.contains(event.target)) close(); });
    slot.addEventListener('focusout', event => { if (event.relatedTarget && !slot.contains(event.relatedTarget)) close(); });
    headers.push(header);
    header.paint();
  }

  function paintHeaders(opts) { headers.forEach(h => h.paint(opts)); }

  // Sync status changes: refresh the menu text; announce only problems and recoveries.
  let lastState = null;
  function watchSync() {
    if (!sync()?.onStatus || watchSync.done) return;
    watchSync.done = true;
    sync().onStatus(st => {
      paintHeaders();
      if (st.state === lastState) return;
      if (st.state === 'offline' && currentUser) announce('You are offline. Changes are saved on this device and will sync when you are back online.');
      if (st.state === 'synced' && (lastState === 'offline' || lastState === 'error')) announce('Back online. Your progress is synced.');
      if (st.state !== 'syncing') lastState = st.state;
    });
  }

  window.MapcAuth = {
    isReady: () => ready,
    isAvailable: hasClient,
    getUser: () => currentUser,
    getProfile: () => (currentUser ? { full_name: displayName() || null, email: userEmail() || null, avatar_url: avatarUrl() || null } : null),
    onChange: cb => listeners.push(cb),
    signIn,
    signOut,
    ensureClient,
    mountHeader,
    // Fires once auth state is known (signed in or out). Never prompts for sign-in.
    whenReady(cb) {
      if (ready) { cb(currentUser); return; }
      let fired = false;
      listeners.push(() => { if (!fired && ready) { fired = true; cb(currentUser); } });
    },
  };

  // account-sync.js may load after this file (it is appended by the build on pages that list their
  // own scripts); hand it the current user once it exists.
  const start = () => {
    watchSync();
    if (!sync()) addEventListener('DOMContentLoaded', () => { watchSync(); if (currentUser) sync()?.setUser?.(currentUser.id); }, { once: true });
    bootstrap();
  };
  start();
})();
