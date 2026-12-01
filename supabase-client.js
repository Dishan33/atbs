// Optional Supabase client for saving study progress to an account.
// Never throws: if the supabase-js library is missing or blocked, window.sb stays
// undefined and app-auth.js keeps progress on this device only.
(() => {
  const SUPABASE_URL = 'https://dhvpdopwsmupuqkbujsd.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_rSh97IPrEnz0LM1jKCp-sQ_hJltMb8P';
  const LIBRARY_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  const SESSION_KEY = 'sb-dhvpdopwsmupuqkbujsd-auth-token';
  const LOAD_TIMEOUT_MS = 8000;

  const create = () => {
    if (window.sb) return window.sb;
    try {
      if (typeof window.supabase?.createClient === 'function') window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } catch (err) {
      console.warn('[MapcSupabase] client unavailable; progress stays on this device', err);
    }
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
      let tag = document.querySelector(`script[src="${LIBRARY_URL}"]`);
      if (!tag) { tag = document.createElement('script'); tag.src = LIBRARY_URL; tag.async = true; document.head.append(tag); }
      tag.addEventListener('load', done, { once: true });
      tag.addEventListener('error', done, { once: true });
    }).then(client => { if (!client) pending = null; return client; });
    return pending;
  };

  const hasSavedSession = () => { try { return !!localStorage.getItem(SESSION_KEY); } catch { return false; } };

  window.MapcSupabase = { load, hasSavedSession };
  create();
})();
