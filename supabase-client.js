// Optional Supabase client for Google sign-in and syncing study progress.
// Pages never include the supabase-js library: load() fetches it on demand (the
// "Sign in with Google" button, a saved session restored at idle time, or the
// return from Google's sign-in page). Never throws and never logs: if the library
// is missing or blocked, window.sb stays undefined and progress stays on this device.
(() => {
  const PROJECT_REF = 'ftlqbshgdtwrnkaafqul';
  const SUPABASE_URL = `https://${PROJECT_REF}.supabase.co`;
  // Publishable (public) browser key. Row-level security limits every table to the signed-in user.
  const SUPABASE_KEY = 'sb_publishable_88ddZsYZ3oC2HDyXW7dVHw_mirvzesE';
  // Pinned: a new supabase-js release never changes the site without a code change.
  const LIBRARY_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
  // supabase-js keeps the session under sb-<project ref>-auth-token (and the PKCE verifier under
  // the same key + "-code-verifier" while Google's sign-in page is open).
  const SESSION_KEY = `sb-${PROJECT_REF}-auth-token`;
  const LEGACY_SESSION_KEY = 'sb-dhvpdopwsmupuqkbujsd-auth-token'; // previous project; its sessions no longer work
  const LOAD_TIMEOUT_MS = 8000;
  const OAUTH_QUERY = ['code', 'error', 'error_code', 'error_description', 'state'];
  const OAUTH_HASH = /(?:^|&)(?:access_token|refresh_token|provider_token|error|error_description|error_code)=/;

  try { localStorage.removeItem(LEGACY_SESSION_KEY); } catch {}

  const create = () => {
    if (window.sb) return window.sb;
    try {
      if (typeof window.supabase?.createClient === 'function') {
        window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
          auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
        });
      }
    } catch { /* stays signed out on this device */ }
    return window.sb || null;
  };

  let pending = null;
  // Resolves to the client, or null if the library cannot be loaded.
  const load = () => {
    if (create()) return Promise.resolve(window.sb);
    if (pending) return pending;
    pending = new Promise(resolve => {
      const done = () => { clearTimeout(timer); resolve(create()); };
      const timer = setTimeout(done, LOAD_TIMEOUT_MS);
      // A tag from an earlier failed attempt never fires again; replace it.
      document.querySelector(`script[src="${LIBRARY_URL}"]`)?.remove();
      const tag = document.createElement('script');
      tag.src = LIBRARY_URL;
      tag.async = true;
      tag.crossOrigin = 'anonymous';
      tag.addEventListener('load', done, { once: true });
      tag.addEventListener('error', done, { once: true });
      document.head.append(tag);
    }).then(client => { if (!client) pending = null; return client; });
    return pending;
  };

  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const hasSavedSession = () => !!read(SESSION_KEY);

  // supabase-js keeps a PKCE verifier (sb-<ref>-auth-token…code-verifier; newer versions add per-flow keys)
  // from the click on "Sign in" until the code is exchanged.
  const hasVerifier = () => {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || '';
        if (key.startsWith(SESSION_KEY) && key.endsWith('code-verifier') && localStorage.getItem(key)) return true;
      }
    } catch {}
    return false;
  };

  // True while the page is the return from Google's sign-in page (PKCE ?code=… or an ?error=…).
  const isOAuthReturn = () => {
    const query = new URLSearchParams(location.search);
    if (query.has('code') && hasVerifier()) return true;
    if (query.has('error') && query.has('error_description')) return true;
    return OAUTH_HASH.test(location.hash.slice(1));
  };

  // The error code and description Google/Supabase returned, if any (e.g. access_denied when the visitor cancelled).
  const oauthError = () => {
    const query = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.slice(1));
    return [query.get('error'), query.get('error_description'), hash.get('error'), hash.get('error_description')].filter(Boolean).join(' ');
  };

  // Removes the sign-in parameters from the address bar, keeping every other query parameter.
  const cleanUrl = () => {
    try {
      const url = new URL(location.href);
      let changed = false;
      OAUTH_QUERY.forEach(name => { if (url.searchParams.has(name)) { url.searchParams.delete(name); changed = true; } });
      if (OAUTH_HASH.test(url.hash.slice(1))) { url.hash = ''; changed = true; }
      if (changed) history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    } catch {}
  };

  window.MapcSupabase = { url: SUPABASE_URL, key: SUPABASE_KEY, sessionKey: SESSION_KEY, load, hasSavedSession, isOAuthReturn, oauthError, cleanUrl };
  create();
})();
