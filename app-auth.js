// Optional study-profile auth. Study content never waits on this file:
// signed-out visitors keep full access and progress falls back to this device.
(() => {
  const LOCAL_STORE_KEY = 'mapc-study-profile-v1';
  const MIGRATION_FLAG = 'mapc-local-progress-migrated-v1';
  const AUTH_TIMEOUT_MS = 5000;
  let currentUser = null;
  let currentProfile = null;
  let ready = false;
  let dialogEl = null;
  let lastFocus = null;
  const listeners = [];

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hasClient = () => !!(window.sb && window.sb.auth);
  // The Supabase library is loaded lazily by supabase-client.js; resolve to the client or null.
  const ensureClient = () => (hasClient() ? Promise.resolve(window.sb) : (window.MapcSupabase?.load?.() || Promise.resolve(null))).then(client => { if (client) connect(); return hasClient() ? window.sb : null; });
  const UNAVAILABLE = 'Account saving is unavailable right now. Your progress is still saved on this device.';
  const withTimeout = (promise, ms = AUTH_TIMEOUT_MS) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out')), ms))]);
  const notify = () => listeners.slice().forEach(cb => { try { cb(currentUser); } catch (err) { console.warn('[MapcAuth] listener failed', err); } });
  const displayName = () => currentProfile?.full_name || currentUser?.user_metadata?.full_name || '';

  // One-time upload of the legacy v1 local profile (PYQ items) into the account.
  async function migrateLegacyLocalProgress(userId) {
    if (localStorage.getItem(MIGRATION_FLAG)) return;
    try {
      const raw = JSON.parse(localStorage.getItem(LOCAL_STORE_KEY) || '{}');
      const items = raw.items || {};
      const rows = Object.entries(items).map(([key, item]) => {
        const match = key.match(/^(m\d{3})-(.+)$/);
        if (!match) return null;
        return { user_id: userId, course: match[1], item_key: `pyq-${match[2]}`, status: item.status || 'not-started', note: item.note || '' };
      }).filter(Boolean);
      if (rows.length) {
        const { error } = await withTimeout(window.sb.from('progress').upsert(rows, { onConflict: 'user_id,course,item_key' }));
        if (error) throw error;
      }
      localStorage.setItem(MIGRATION_FLAG, '1');
    } catch (err) { console.warn('[MapcAuth] legacy progress migration skipped', err); }
  }

  async function afterSignIn(userId) {
    await migrateLegacyLocalProgress(userId);
    try { await window.MapcProgressStore?.pushLocalToAccount?.(userId); } catch (err) { console.warn('[MapcAuth] local progress sync skipped', err); }
  }

  async function refreshProfile() {
    if (!currentUser) { currentProfile = null; return; }
    try {
      const { data } = await withTimeout(window.sb.from('profiles').select('full_name').eq('id', currentUser.id).maybeSingle());
      currentProfile = data || null;
    } catch { currentProfile = null; }
  }

  function formHTML(mode, dismissible) {
    const signup = mode === 'signup';
    return `<form data-auth-form novalidate>
      ${dismissible ? '<button type="button" class="auth-close" data-auth-close aria-label="Close">×</button>' : ''}
      <p class="auth-kicker">Optional study profile</p>
      <h2>${signup ? 'Create an account.' : 'Welcome back.'}</h2>
      <p class="auth-copy">${signup
        ? 'Everything stays open without an account. Sign up only if you want your revision status and notes saved across devices.'
        : 'Log in to sync your revision status and notes. You can keep studying without logging in.'}</p>
      ${signup ? '<label>Name<input required name="name" type="text" autocomplete="name" maxlength="80"></label>' : ''}
      <label>Email<input required name="email" type="email" autocomplete="email"></label>
      <label>Password<input required name="password" type="password" minlength="6" autocomplete="${signup ? 'new-password' : 'current-password'}">${signup ? '<small>At least 6 characters.</small>' : ''}</label>
      <p class="auth-message" data-auth-message aria-live="polite"></p>
      <button type="submit">${signup ? 'Create account' : 'Log in'}</button>
      <p class="auth-switch">${signup
        ? 'Already have an account? <button type="button" class="text-button" data-auth-switch="signin">Log in</button>'
        : 'New here? <button type="button" class="text-button" data-auth-switch="signup">Create an account</button>'}</p>
    </form>`;
  }

  function mountForm(container, { mode = 'signin', dismissible = false, onClose } = {}) {
    container.innerHTML = formHTML(mode, dismissible);
    const form = container.querySelector('[data-auth-form]');
    const msg = container.querySelector('[data-auth-message]');
    const say = (text, type) => { msg.textContent = text; if (type) msg.dataset.type = type; else delete msg.dataset.type; };
    container.querySelector('[data-auth-switch]').addEventListener('click', event => {
      mountForm(container, { mode: event.currentTarget.dataset.authSwitch, dismissible, onClose });
      container.querySelector('input')?.focus();
    });
    container.querySelector('[data-auth-close]')?.addEventListener('click', () => onClose?.());
    if (!hasClient()) {
      ensureClient().then(client => { if (!client && form.isConnected) say(UNAVAILABLE, 'info'); });
    }
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!(await ensureClient())) { say(UNAVAILABLE, 'error'); return; }
      const values = new FormData(form);
      const name = String(values.get('name') || '').trim();
      const email = String(values.get('email') || '').trim();
      const password = String(values.get('password') || '');
      if (mode === 'signup' && !name) { say('Please enter your name.', 'error'); return; }
      if (!email || !password) { say('Please enter your email and password.', 'error'); return; }
      if (password.length < 6) { say('Password must be at least 6 characters.', 'error'); return; }
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      say(mode === 'signup' ? 'Creating your account…' : 'Logging in…', 'info');
      try {
        if (mode === 'signup') {
          const { data, error } = await withTimeout(window.sb.auth.signUp({ email, password, options: { data: { full_name: name } } }), 15000);
          if (error) throw error;
          if (data?.session && data.user) {
            try { await window.sb.from('profiles').upsert({ id: data.user.id, full_name: name }); } catch {}
            say('Account created. Your progress will now sync.', 'success');
          } else {
            mountForm(container, { mode: 'signin', dismissible, onClose });
            const next = container.querySelector('[data-auth-message]');
            next.textContent = 'Account created. Check your email to confirm it, then log in here.';
            next.dataset.type = 'success';
            const emailInput = container.querySelector('input[name="email"]');
            if (emailInput) emailInput.value = email;
          }
        } else {
          const { error } = await withTimeout(window.sb.auth.signInWithPassword({ email, password }), 15000);
          if (error) throw error;
          say('Logged in.', 'success');
        }
      } catch (err) {
        say(err?.message === 'Timed out' ? 'The account service is slow to respond. Please try again; your study pages still work.' : (err?.message || 'Something went wrong.'), 'error');
      } finally {
        button.disabled = false;
      }
    });
  }

  function renderSignedIn(container) {
    const name = displayName() || 'Student';
    const email = currentUser.email || '';
    container.innerHTML = `<div class="profile-identity"><span class="profile-mark" aria-hidden="true">${esc((name || email || '?')[0].toUpperCase())}</span><p><strong>${esc(name)}</strong><small>${esc(email)} · progress syncs to your account</small></p></div><button type="button" data-auth-signout>Log out</button>`;
    container.querySelector('[data-auth-signout]').addEventListener('click', async () => {
      if (!window.confirm('Log out of your study profile?')) return;
      try { await window.sb.auth.signOut(); } catch {}
    });
  }

  // Homepage: profile bar for signed-in users only. Never hides the library.
  function bindHomepageMarkup() {
    const shell = document.querySelector('#auth-shell');
    const bar = document.querySelector('#app-profile-bar');
    if (!shell && !bar) return;
    const render = () => {
      if (currentUser) {
        if (shell) shell.hidden = true;
        if (bar) { bar.hidden = false; renderSignedIn(bar); }
      } else {
        if (bar) bar.hidden = true;
        if (shell) {
          // No inline login form on the homepage (main 4815dc3); the header
          // account button opens the optional sign-in dialog instead.
          shell.hidden = true;
        }
      }
    };
    listeners.push(render);
    render();
  }

  function injectDialogStyle() {
    if (document.querySelector('#mapc-auth-dialog-style')) return;
    const style = document.createElement('style');
    style.id = 'mapc-auth-dialog-style';
    // Colours come from assets/css/tokens.css (fallbacks keep the dialog legible without it).
    style.textContent = `.mapc-auth-dialog{position:fixed;inset:0;z-index:9999;background:rgb(0 0 0 / 35%);display:grid;place-items:center;padding:20px}.mapc-auth-dialog .auth-shell{background:var(--surface,#fafafa);border:1px solid var(--line,#e5e5e5);border-radius:var(--radius-md,6px);max-height:calc(100svh - 40px);max-width:430px;overflow:auto;padding:28px;position:relative;width:100%;color:var(--text,#111);font-family:var(--font,Arial,sans-serif)}.mapc-auth-dialog .auth-close{background:transparent;border:1px solid var(--line-strong,#c9c9c9);border-radius:50%;color:var(--text,#111);cursor:pointer;font:400 1.2rem/1 var(--font,Arial,sans-serif);height:32px;margin:0;padding:0;position:absolute;right:14px;top:14px;width:32px}.mapc-auth-dialog .auth-kicker{color:var(--text-3,#686868);font-size:14px;font-weight:500}.mapc-auth-dialog h2{font-size:24px;font-weight:600;line-height:1.2;margin:8px 0 12px}.mapc-auth-dialog .auth-copy{color:var(--text-2,#454545);line-height:1.55;margin:0 0 16px}.mapc-auth-dialog label{display:block;font-size:15px;font-weight:600;margin-top:14px}.mapc-auth-dialog label small{color:var(--text-2,#454545);display:block;font-weight:400;margin-top:5px}.mapc-auth-dialog input{background:var(--bg,#fff);border:1px solid var(--line-strong,#c9c9c9);border-radius:var(--radius-md,6px);box-sizing:border-box;color:var(--text,#111);display:block;font:inherit;margin-top:6px;padding:11px;width:100%}.mapc-auth-dialog button[type=submit]{background:var(--primary,#0F5A52);border:0;border-radius:var(--radius-md,6px);color:#fff;cursor:pointer;font:600 15px var(--font,Arial,sans-serif);margin-top:18px;padding:11px 14px;width:100%}.mapc-auth-dialog button[disabled]{cursor:wait;opacity:.65}.mapc-auth-dialog .text-button{background:transparent;border:0;color:var(--primary,#0F5A52);cursor:pointer;font:inherit;padding:0;text-decoration:underline}.mapc-auth-dialog .auth-switch{color:var(--text-2,#454545);font-size:15px;margin:18px 0 0}.mapc-auth-dialog .auth-message{font-size:15px;margin:13px 0 0;min-height:1.2em}.mapc-auth-dialog .auth-message[data-type="error"]{color:var(--danger,#9d2525)}.mapc-auth-dialog .auth-message[data-type="success"]{color:var(--success,#1d5c37)}.mapc-auth-dialog .auth-message[data-type="info"]{color:var(--text-2,#454545)}`;
    document.head.append(style);
  }

  function onDialogKey(event) { if (event.key === 'Escape') closeAuthDialog(); }

  // Opened only by an explicit user click. Always dismissible (×, Escape, backdrop).
  function openAuthDialog(mode = 'signin') {
    if (dialogEl || currentUser) return;
    injectDialogStyle();
    lastFocus = document.activeElement;
    dialogEl = document.createElement('div');
    dialogEl.className = 'mapc-auth-dialog';
    dialogEl.setAttribute('role', 'dialog');
    dialogEl.setAttribute('aria-modal', 'true');
    dialogEl.setAttribute('aria-label', 'Optional study profile');
    dialogEl.innerHTML = '<div class="auth-shell"></div>';
    dialogEl.addEventListener('click', event => { if (event.target === dialogEl) closeAuthDialog(); });
    document.addEventListener('keydown', onDialogKey);
    document.body.append(dialogEl);
    mountForm(dialogEl.querySelector('.auth-shell'), { mode, dismissible: true, onClose: closeAuthDialog });
    dialogEl.querySelector('input')?.focus();
  }

  function closeAuthDialog() {
    if (!dialogEl) return;
    dialogEl.remove();
    dialogEl = null;
    document.removeEventListener('keydown', onDialogKey);
    lastFocus?.focus?.();
  }

  // Login and account controls live in the shared site header.
  function renderAuthChip() {
    return;
  }

  // Connects auth state once a client exists (immediately, or after lazy load).
  let connected = false;
  async function connect() {
    if (connected || !hasClient()) return;
    connected = true;
    try {
      const { data } = await withTimeout(window.sb.auth.getSession());
      currentUser = data?.session?.user || null;
      await refreshProfile();
    } catch (err) {
      console.warn('[MapcAuth] session check failed; continuing signed out', err);
      currentUser = null;
    }
    ready = true;
    notify();
    if (currentUser) afterSignIn(currentUser.id).then(notify);
    try {
      window.sb.auth.onAuthStateChange((_event, session) => {
        // Defer: Supabase recommends not awaiting other client calls inside this callback.
        setTimeout(async () => {
          const previousId = currentUser?.id || null;
          currentUser = session?.user || null;
          ready = true;
          await refreshProfile();
          if (currentUser) closeAuthDialog();
          notify();
          if (currentUser && currentUser.id !== previousId) afterSignIn(currentUser.id).then(notify);
        }, 0);
      });
    } catch (err) { console.warn('[MapcAuth] auth listener unavailable', err); }
  }

  // Runs cb once the page has loaded and the main thread is idle, so the
  // optional account library never competes with first paint.
  function whenIdle(cb) {
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 2000 }) : setTimeout(cb, 200));
    if (document.readyState === 'complete') idle();
    else addEventListener('load', idle, { once: true });
  }

  async function bootstrap() {
    if (hasClient()) { await connect(); return; }
    // Pages never include the library. Fetch it (after load, at idle time) only
    // if this browser has a saved session to restore; everyone else gets it on
    // demand from the login dialog. Until then the visitor is treated as signed out
    // for display, and progress keeps saving on this device.
    if (window.MapcSupabase?.hasSavedSession?.()) {
      whenIdle(async () => {
        const client = await ensureClient();
        if (!client) { ready = true; notify(); }
      });
      return;
    }
    ready = true;
    notify();
  }

  window.MapcAuth = {
    isReady: () => ready,
    isAvailable: hasClient,
    getUser: () => currentUser,
    getProfile: () => currentProfile || (currentUser ? { full_name: displayName() || null } : null),
    onChange: cb => listeners.push(cb),
    signOut: () => (hasClient() ? window.sb.auth.signOut() : Promise.resolve()),
    ensureClient,
    openAuthDialog,
    closeAuthDialog,
    // Fires once auth state is known (signed in or out). Never prompts for login.
    whenReady(cb) {
      if (ready) { cb(currentUser); return; }
      let fired = false;
      listeners.push(() => { if (!fired && ready) { fired = true; cb(currentUser); } });
    }
  };

  const start = () => { bindHomepageMarkup(); renderAuthChip(); bootstrap(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
