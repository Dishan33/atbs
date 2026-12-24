// "Mark unit done" on unit-notes pages. The markup (section[data-unit-progress]) and an inline
// pre-paint state script are added by the build (scripts/build-site.mjs ensureUnitProgress), so this
// file only wires behaviour. Progress lives in this device's store (mapc-progress-local-v2, shared
// with study-progress.js); signed in with Google, account-sync.js pushes it to the account.
(() => {
  const LOCAL_KEY = 'mapc-progress-local-v2'; // { [course]: { [item_key]: { status, note, updated_at } } }
  const root = document.querySelector('[data-unit-progress]');
  if (!root || root.dataset.unitProgressReady) return;
  root.dataset.unitProgressReady = '1';

  const course = root.dataset.course;
  const item = root.dataset.item;
  const toggle = root.querySelector('.unit-progress-toggle');
  const label = root.querySelector('.unit-progress-label');
  const status = root.querySelector('.unit-progress-status');
  const google = root.querySelector('.unit-progress-google');
  if (!course || !item || !toggle || !label || !status) return;

  const auth = () => window.MapcAuth || null;
  const currentUser = () => auth()?.getUser?.() || null;
  const syncer = () => window.MapcSync || null;
  const programme = /^bpc/.test(course) ? 'bapch' : /^meg/.test(course) ? 'meg' : 'mapc';
  const unit = item.replace(/^unit-/, '');
  const track = (name, props) => { try { window.igkTrack?.(name, props); } catch {} };

  function readAll() {
    try { const all = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch { return {}; }
  }
  function writeAll(all) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); return true; } catch { return false; }
  }
  const isDone = () => readAll()[course]?.[item]?.status === 'done';

  function paintToggle(done) {
    if (done) root.dataset.done = '1'; else delete root.dataset.done;
    toggle.setAttribute('aria-pressed', String(done));
    const text = done ? 'Done — marked as done' : 'Mark unit done';
    if (label.textContent !== text) label.textContent = text;
  }

  // Wording matches the account menu (app-auth.js syncText) and the revision panels.
  function steadyText() {
    if (!currentUser()) return 'Saved on this device';
    const state = syncer()?.status?.().state;
    if (state === 'syncing') return 'Syncing…';
    if (state === 'offline') return 'Offline: saved on this device, will sync when back online';
    if (state === 'error') return 'Not synced yet: saved on this device, will retry';
    return 'Saved to your account';
  }
  const setStatus = text => { if (status.textContent !== text) status.textContent = text; };

  // The sign-in prompt shows only when signed out. Until auth has resolved, a session saved on this
  // device (data-session, set before first paint) keeps it hidden so it never flashes in and out.
  function paintAuth() {
    const a = auth();
    if (a?.isReady?.()) {
      if (currentUser()) root.dataset.session = '1'; else delete root.dataset.session;
    }
  }

  let seq = 0; // a newer toggle supersedes an older one's late sync answer
  function paint() {
    paintToggle(isDone());
    paintAuth();
    setStatus(steadyText());
  }

  toggle.addEventListener('click', () => {
    const done = !isDone();
    const signedIn = !!currentUser();
    const action = done ? 'done' : 'undone';
    track('save_click', { course, programme, unit, action, signed_in: signedIn });
    const all = readAll();
    const prev = all[course]?.[item];
    (all[course] ||= {})[item] = { status: done ? 'done' : 'not-started', note: (prev && prev.note) || '', updated_at: new Date().toISOString() };
    if (!writeAll(all)) {
      paintToggle(!done);
      setStatus('Could not save on this device (browser storage is unavailable)');
      return;
    }
    paintToggle(done);
    const props = { course, programme, unit, action, signed_in: signedIn };
    if (!signedIn) props.where = 'device';
    track('save_success', props);
    const mine = ++seq;
    const sync = syncer();
    if (!signedIn) {
      setStatus(steadyText());
      // Saved on this device only: let feedback.js offer its dismissible sign-in card (it decides whether
      // it may show: once per session, not after a recent dismissal, never while signed in). Not while a
      // session saved on this device is still resolving, and never for "undone".
      const a = auth();
      const resolving = root.dataset.session === '1' && !(a?.isReady?.());
      if (done && !resolving) {
        try { dispatchEvent(new CustomEvent('igk:action', { detail: { type: 'progress_save', tool: 'unit', programme, course, returnFocus: toggle, anchor: root } })); } catch {}
      }
      return;
    }
    if (!sync?.schedule) { setStatus(steadyText()); return; }
    setStatus('Syncing…');
    // 'account' once the batch with this change lands; 'failed' leaves it pending (account-sync.js
    // retries), and the sync status then says offline / not synced yet.
    sync.schedule().then(result => {
      if (mine !== seq) return;
      const steady = steadyText();
      setStatus(result === 'account' || steady !== 'Saved to your account' ? steady : 'Not synced yet: saved on this device, will retry');
    }, () => { if (mine === seq) setStatus(steadyText()); });
  });

  google?.addEventListener('click', () => { auth()?.signIn?.({ source: 'unit_block' }); });

  const start = () => {
    paint();
    const a = auth();
    a?.onChange?.(() => { seq++; paint(); });
    a?.whenReady?.(() => paint());
    syncer()?.onStatus?.(() => setStatus(steadyText()));
  };
  // Account merges (account-sync.js), other tabs and back/forward cache restores can change the store.
  addEventListener('mapc-sync', () => paint());
  addEventListener('storage', event => { if (event.key === LOCAL_KEY || event.key === null) paint(); });
  addEventListener('pageshow', event => { if (event.persisted) paint(); });
  if (window.MapcAuth || document.readyState !== 'loading') start();
  else addEventListener('DOMContentLoaded', start, { once: true });
})();
