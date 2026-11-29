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
    if (!hasClient()) say('Account saving is unavailable right now. Your progress is still saved on this device.', 'info');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!hasClient()) { say('Account saving is unavailable right now. Your progress is still saved on this device.', 'error'); return; }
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

  // Homepage: inline optional form + profile bar. Never hides the library.
  function bindHomepageMarkup() {
    const shell = document.querySelector('#auth-shell');
    const bar = document.querySelector('#app-profile-bar');
    if (!shell && !bar) return;
    let mountedSignedOut = false;
    const render = () => {
      if (currentUser) {
        mountedSignedOut = false;
        if (shell) shell.hidden = true;
        if (bar) { bar.hidden = false; renderSignedIn(bar); }
      } else {
        if (bar) bar.hidden = true;
        if (shell) {
          shell.hidden = !hasClient() && ready;
          if (!mountedSignedOut) { mountForm(shell, { mode: shell.dataset.authMode || 'signin' }); mountedSignedOut = true; }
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
    style.textContent = `.mapc-auth-dialog{position:fixed;inset:0;z-index:9999;background:#0b132299;display:grid;place-items:center;padding:20px}.mapc-auth-dialog .auth-shell{background:#1c2d4a;border:1px solid rgba(248,242,232,.16);border-radius:14px;max-height:calc(100svh - 40px);max-width:430px;overflow:auto;padding:28px;position:relative;width:100%;color:#f8f2e8;font-family:ui-sans-serif,system-ui,sans-serif}.mapc-auth-dialog .auth-close{background:transparent!important;border:1px solid rgba(248,242,232,.32)!important;border-radius:50%!important;color:#f8f2e8!important;cursor:pointer;font:400 1.2rem/1 ui-sans-serif,system-ui,sans-serif!important;height:32px;margin:0!important;padding:0!important;position:absolute;right:14px;top:14px;width:32px!important}.mapc-auth-dialog .auth-kicker{color:#f5be55;font-size:.7rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase}.mapc-auth-dialog h2{font-family:Georgia,serif;font-size:1.7rem;line-height:1;margin:12px 0}.mapc-auth-dialog .auth-copy{color:#b9c5d4;line-height:1.55;margin:0 0 16px}.mapc-auth-dialog label{display:block;font-size:.82rem;font-weight:700;margin-top:14px}.mapc-auth-dialog label small{color:#b9c5d4;display:block;font-weight:400;margin-top:5px}.mapc-auth-dialog input{background:#0f1a2d;border:1px solid #61738d;border-radius:7px;box-sizing:border-box;color:#f8f2e8;display:block;font:inherit;margin-top:6px;padding:11px;width:100%}.mapc-auth-dialog button[type=submit]{background:#f5be55;border:0;border-radius:7px;color:#101827;cursor:pointer;font:700 .92rem ui-sans-serif,system-ui,sans-serif;margin-top:18px;padding:11px 14px;width:100%}.mapc-auth-dialog button[disabled]{cursor:wait;opacity:.65}.mapc-auth-dialog .text-button{background:transparent;border:0;color:#f5be55;cursor:pointer;font:inherit;padding:0;text-decoration:underline}.mapc-auth-dialog .auth-switch{color:#b9c5d4;font-size:.88rem;margin:18px 0 0}.mapc-auth-dialog .auth-message{font-size:.88rem;margin:13px 0 0;min-height:1.2em}.mapc-auth-dialog .auth-message[data-type="error"]{color:#fecaca}.mapc-auth-dialog .auth-message[data-type="success"]{color:#bbf7d0}.mapc-auth-dialog .auth-message[data-type="info"]{color:#bfdbfe}`;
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

  function injectChipStyle() {
    if (document.querySelector('#mapc-auth-chip-style')) return;
    const style = document.createElement('style');
    style.id = 'mapc-auth-chip-style';
    style.textContent = `.mapc-auth-chip{position:fixed;bottom:14px;right:14px;z-index:50;display:flex;align-items:center;gap:9px;background:#1c2d4aee;border:1px solid rgba(248,242,232,.2);border-radius:999px;padding:5px 6px 5px 13px;color:#f8f2e8;font:600 .8rem ui-sans-serif,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.35)}.mapc-auth-chip[hidden]{display:none}.mapc-auth-chip .chip-mark{align-items:center;background:#f5be55;border-radius:50%;color:#101827;display:grid;flex:0 0 24px;font-weight:800;height:24px;place-items:center;width:24px}.mapc-auth-chip small{color:#dfe6ef;font-weight:600;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mapc-auth-chip button{background:transparent;border:1px solid rgba(248,242,232,.32);border-radius:999px;color:#f8f2e8;cursor:pointer;font:700 .76rem ui-sans-serif,system-ui,sans-serif;padding:6px 12px}.mapc-auth-chip button.solid{background:#f5be55;border-color:#f5be55;color:#101827}.mapc-auth-chip button:hover{border-color:#f5be55;color:#f5be55}.mapc-auth-chip button.solid:hover{color:#101827;opacity:.9}@media print{.mapc-auth-chip{display:none}}`;
    document.head.append(style);
  }

  // Small corner chip for course pages (non-blocking).
  function renderAuthChip() {
    if (window.self !== window.top) return; // inside an iframe (e.g. dashboard tab); the parent shows the chip
    if (document.querySelector('#app-profile-bar')) return; // homepage has its own profile bar
    injectChipStyle();
    let chip = document.querySelector('.mapc-auth-chip');
    if (!chip) { chip = document.createElement('div'); chip.className = 'mapc-auth-chip'; document.body.append(chip); }
    const render = () => {
      if (!ready || !hasClient()) { chip.hidden = true; return; }
      chip.hidden = false;
      if (currentUser) {
        const name = displayName() || currentUser.email || 'Student';
        chip.innerHTML = `<span class="chip-mark" aria-hidden="true">${esc(name[0].toUpperCase())}</span><small>${esc(name)}</small><button type="button" data-chip-signout>Log out</button>`;
        chip.querySelector('[data-chip-signout]').addEventListener('click', async () => { if (window.confirm('Log out of your study profile?')) { try { await window.sb.auth.signOut(); } catch {} } });
      } else {
        chip.innerHTML = `<small>Optional: sync progress</small><button type="button" class="solid" data-chip-login>Log in</button>`;
        chip.querySelector('[data-chip-login]').addEventListener('click', () => openAuthDialog('signin'));
      }
    };
    listeners.push(render);
    render();
  }

  async function bootstrap() {
    if (!hasClient()) { ready = true; notify(); return; }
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

  window.MapcAuth = {
    isReady: () => ready,
    isAvailable: hasClient,
    getUser: () => currentUser,
    getProfile: () => currentProfile || (currentUser ? { full_name: displayName() || null } : null),
    onChange: cb => listeners.push(cb),
    signOut: () => (hasClient() ? window.sb.auth.signOut() : Promise.resolve()),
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
