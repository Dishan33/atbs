// Cross-device sync for signed-in visitors (Google sign-in, app-auth.js). Signed out, nothing here
// runs and this device's localStorage stays the only copy, exactly as before. Signed in:
//   1. On sign-in and on every page load with a session, pull the account's rows, MERGE them with
//      this device, write the merged result to this device and push only the differences up.
//   2. After that, local changes are pushed in debounced batches (1.5 s). A change is "pending" while
//      its local timestamp is newer than the one last pushed (kept in mapc-sync-meta-v1), so nothing
//      is lost if the network fails or the tab closes: it is retried on the 'online' event, when the
//      page is hidden, and on the next page load. Never throws to the page and never logs.
//
// What syncs (local key -> table):
//   mapc-progress-local-v2   -> public.progress   (one row per course + item: status, note, updated_at)
//   ignou-bookmarks          -> public.user_state (key 'ignou-bookmarks', value = the saved array)
//   ignou-block-checklist-v1 -> public.user_state (key 'ignou-block-checklist-v1', value = the object)
//   ignou-last-page          -> public.user_state (key 'ignou-last-page', value = { key, href, title, time }),
//                               so "Continue where you left off" follows you: the newer `time` wins (mergeLastPage)
// Everything else stays on this device only (theme, text size, last course, onboarding, layout
// caches). Local key names and formats are unchanged.
(() => {
  const PROGRESS_KEY = 'mapc-progress-local-v2'; // { [course]: { [item_key]: { status, note, updated_at } } }
  const LAST_PAGE_KEY = 'ignou-last-page'; // common-chrome.js: { key, href, title, time (ms) }
  const STATE_KEYS = ['ignou-bookmarks', 'ignou-block-checklist-v1', LAST_PAGE_KEY];
  const META_KEY = 'mapc-sync-meta-v1'; // { user, progress: { 'course|item': pushedAt }, state: { key: { at, hash, pushed } } }
  // Old single-page profile ({ items: { 'm004-3': { status, note } } }), folded into the merge once.
  const LEGACY_KEY = 'mapc-study-profile-v1';
  const LEGACY_FLAG = 'mapc-legacy-v1-merged';
  const STATUSES = ['not-started', 'in-progress', 'done', 'revise', 'ignored'];
  const DEBOUNCE_MS = 1500;
  const TIMEOUT_MS = 10000;
  const PAGE = 1000; // PostgREST returns at most 1000 rows per request
  const BATCH = 500;

  // ---------- Pure merge rules (no storage, no network; in Node, require() returns them) ----------
  // Postgres sends microseconds (…12.345678+00:00); trim to milliseconds so every browser parses it.
  const time = iso => { const t = Date.parse(String(iso || '').replace(/(\.\d{3})\d+/, '$1')); return Number.isFinite(t) ? t : null; };
  const cleanStatus = status => (STATUSES.includes(status) ? status : 'not-started');
  const isDefault = item => cleanStatus(item?.status) === 'not-started' && !(item?.note || '');

  // Progress, per (course, item_key):
  //  - Union: an item on only one side is kept (remote-only items are written to this device,
  //    local-only items are pushed unless they are still the default "not started, no note").
  //  - Both sides: the newer updated_at wins (equal: the account copy, so nothing is re-pushed).
  //    A local item with no timestamp (written by an old version) counts as older than the account
  //    only when it is still the default; otherwise it is kept and stamped now, so a status the
  //    student set on this device is never silently replaced.
  //  - A stale "not started" never wipes "done": if one side is done and the winner is "not started"
  //    with no stored timestamp (old version) or one that is not strictly newer (a tie), the item
  //    stays done. A timestamped, strictly newer "not started" is a deliberate un-mark (Mark unit
  //    done, the revision status select) and wins, as does any newer status (in progress, revise…).
  // Returns { merged, push: [{ course, item_key, status, note, updated_at }], changed }.
  function mergeProgress(local, remoteRows, now = new Date().toISOString()) {
    const merged = {};
    const push = [];
    let changed = false;
    Object.entries(local || {}).forEach(([course, items]) => {
      if (!items || typeof items !== 'object') return;
      Object.entries(items).forEach(([key, item]) => { if (item && typeof item === 'object') (merged[course] ||= {})[key] = { ...item }; });
    });
    const remote = new Map();
    (remoteRows || []).forEach(row => { if (row && row.course && row.item_key) remote.set(`${row.course}\u0000${row.item_key}`, row); });
    remote.forEach(row => {
      const l = merged[row.course]?.[row.item_key];
      const r = { status: cleanStatus(row.status), note: row.note || '', updated_at: row.updated_at || now };
      if (!l) { (merged[row.course] ||= {})[row.item_key] = r; changed = true; return; }
      const lt = time(l.updated_at), rt = time(r.updated_at);
      let localWins;
      if (lt === null) localWins = !isDefault(l);
      else localWins = rt === null || lt > rt;
      const winner = localWins ? { status: cleanStatus(l.status), note: l.note || '', updated_at: lt === null ? now : l.updated_at } : { ...r };
      const loser = localWins ? r : l;
      // A "not started" winner beats a "done" only as a deliberate un-mark: its own timestamp (as
      // stored, not one filled in here) is strictly newer than the done side's.
      const winnerAt = localWins ? lt : time(row.updated_at);
      const loserAt = localWins ? time(row.updated_at) : lt;
      const deliberate = winnerAt !== null && (loserAt === null || winnerAt > loserAt);
      if (cleanStatus(loser.status) === 'done' && winner.status === 'not-started' && !deliberate) { winner.status = 'done'; winner.updated_at = now; }
      const sameAsLocal = winner.status === cleanStatus(l.status) && winner.note === (l.note || '') && winner.updated_at === l.updated_at;
      if (!sameAsLocal) { merged[row.course][row.item_key] = winner; changed = true; }
      if (winner.status !== r.status || winner.note !== r.note) push.push({ course: row.course, item_key: row.item_key, status: winner.status, note: winner.note, updated_at: winner.updated_at });
    });
    Object.entries(merged).forEach(([course, items]) => Object.entries(items).forEach(([key, item]) => {
      if (remote.has(`${course}\u0000${key}`) || isDefault(item)) return;
      if (!time(item.updated_at)) { item.updated_at = now; changed = true; }
      push.push({ course, item_key: key, status: cleanStatus(item.status), note: item.note || '', updated_at: item.updated_at });
    }));
    return { merged, push, changed };
  }

  // First merge of a key on a device that has never synced it: keep both sides (arrays: union in
  // order; objects: union of keys, recursively), so bookmarks or ticked blocks from either device
  // survive. After that the newer updated_at wins, so removing a bookmark syncs too.
  function unionValue(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) {
      const seen = new Set(a.map(x => JSON.stringify(x)));
      return [...a, ...b.filter(x => !seen.has(JSON.stringify(x)))];
    }
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      const out = { ...b };
      Object.entries(a).forEach(([k, v]) => { out[k] = k in b ? unionValue(v, b[k]) : v; });
      return out;
    }
    return a ?? b;
  }

  // Scalar state (one user_state row per key). local: { value, at } where at is null if this device
  // has never synced the key; remote: { value, updated_at } or undefined.
  // Returns { value, writeLocal, push } (push: the value to upsert, or undefined).
  function mergeState(local, remote) {
    const hasLocal = local && local.value !== undefined && local.value !== null;
    if (!remote) return { value: hasLocal ? local.value : undefined, writeLocal: false, push: hasLocal ? local.value : undefined };
    if (!hasLocal) return { value: remote.value, writeLocal: remote.value !== null && remote.value !== undefined, push: undefined };
    const same = JSON.stringify(local.value) === JSON.stringify(remote.value);
    if (same) return { value: local.value, writeLocal: false, push: undefined };
    if (!time(local.at)) {
      const value = unionValue(local.value, remote.value);
      const v = JSON.stringify(value);
      return { value, writeLocal: v !== JSON.stringify(local.value), push: v !== JSON.stringify(remote.value) ? value : undefined };
    }
    if (time(local.at) > (time(remote.updated_at) || 0)) return { value: local.value, writeLocal: false, push: local.value };
    return { value: remote.value, writeLocal: true, push: undefined };
  }

  // "Where you left off" (one record, not a collection): never a union. The record whose own `time`
  // (ms since epoch, set by common-chrome.js on each visit) is newer wins, on the first merge and every
  // later one, so the page visited most recently on any device is the one offered. A malformed side
  // (not an object, no usable time) loses to a well-formed one; equal times keep the account copy.
  // Same { value, writeLocal, push } contract as mergeState. Never throws.
  function lastPageTime(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const t = Number(value.time);
    return Number.isFinite(t) && t > 0 ? t : null;
  }
  function mergeLastPage(local, remote) {
    try {
      const lv = local && local.value !== undefined && local.value !== null ? local.value : undefined;
      const rv = remote && remote.value !== undefined && remote.value !== null ? remote.value : undefined;
      const lt = lastPageTime(lv), rt = lastPageTime(rv);
      if (rv === undefined || rt === null) {
        // Nothing usable in the account: push a well-formed local record, keep this device as it is.
        return { value: lv, writeLocal: false, push: lt !== null && JSON.stringify(lv) !== JSON.stringify(rv) ? lv : undefined };
      }
      if (lt === null || rt >= lt) {
        const same = lv !== undefined && JSON.stringify(lv) === JSON.stringify(rv);
        return { value: rv, writeLocal: !same, push: undefined };
      }
      return { value: lv, writeLocal: false, push: lv };
    } catch {
      return { value: local?.value, writeLocal: false, push: undefined };
    }
  }
  const mergeKey = (key, local, remote) => (key === LAST_PAGE_KEY ? mergeLastPage(local, remote) : mergeState(local, remote));

  // Legacy v1 profile -> v2 local items (course m00x, item pyq-<n>), only where v2 has nothing yet.
  function foldLegacy(local, legacy) {
    const items = legacy?.items || {};
    let added = 0;
    Object.entries(items).forEach(([key, item]) => {
      const match = key.match(/^(m\d{3})-(.+)$/);
      if (!match || !item) return;
      const course = match[1], itemKey = `pyq-${match[2]}`;
      if (local[course]?.[itemKey]) return;
      const next = { status: cleanStatus(item.status), note: item.note || '' };
      if (isDefault(next)) return;
      (local[course] ||= {})[itemKey] = next; // no timestamp: see mergeProgress
      added++;
    });
    return added;
  }

  const api = { mergeProgress, mergeState, mergeLastPage, unionValue, foldLegacy };
  if (typeof window === 'undefined' || !window.document) { if (typeof module !== 'undefined') module.exports = api; return; }

  // ---------- Storage ----------
  const readJSON = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v ?? fallback; } catch { return fallback; } };
  const readRaw = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const writeRaw = (key, value) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
  const hash = text => { let h = 5381; for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) | 0; return `${text.length}:${h >>> 0}`; };
  const readMeta = () => { const m = readJSON(META_KEY, {}); return { user: m.user || null, progress: m.progress || {}, state: m.state || {} }; };
  const writeMeta = meta => writeRaw(META_KEY, JSON.stringify(meta));

  // A user_state key's local value and when it last changed on this device. The other scripts write
  // these keys directly, so a change is noticed by comparing with the hash recorded at the last check.
  function localState(meta, key) {
    const raw = readRaw(key);
    const h = raw === null ? null : hash(raw);
    const rec = meta.state[key] || {};
    if (rec.hash !== h) { rec.at = rec.hash === undefined && !rec.pushed ? null : new Date().toISOString(); rec.hash = h; meta.state[key] = rec; }
    let value = null;
    if (raw !== null) { try { value = JSON.parse(raw); } catch { value = null; } }
    return { value, at: rec.at || null };
  }

  // ---------- Network ----------
  const client = () => (window.sb && typeof window.sb.from === 'function' ? window.sb : null);
  const withTimeout = promise => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS))]);
  async function run(query) { const { data, error } = await withTimeout(query); if (error) throw error; return data; }

  async function pullProgress(sb, userId) {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      const page = await run(sb.from('progress').select('course,item_key,status,note,updated_at').eq('user_id', userId).order('course').order('item_key').range(from, from + PAGE - 1));
      rows.push(...(page || []));
      if (!page || page.length < PAGE) return rows;
    }
  }
  async function upsertAll(sb, table, rows, onConflict) {
    for (let i = 0; i < rows.length; i += BATCH) await run(sb.from(table).upsert(rows.slice(i, i + BATCH), { onConflict }));
  }

  // ---------- Engine ----------
  let userId = null;
  let fullPromise = null;   // the running/last full merge for this user: resolves true (synced) or false
  let pushing = null;
  let timer = null;
  let waiters = [];
  let status = { state: 'idle', at: null };
  const statusListeners = [];
  const setStatus = (state, extra = {}) => {
    status = { ...status, state, ...extra };
    statusListeners.slice().forEach(cb => { try { cb(status); } catch {} });
  };
  const settle = result => { const list = waiters; waiters = []; list.forEach(resolve => resolve(result)); };

  async function fullSync() {
    const sb = client();
    if (!sb || !userId) return false;
    const id = userId;
    setStatus('syncing');
    try {
      const [rows, stateRows] = await Promise.all([
        pullProgress(sb, id),
        run(sb.from('user_state').select('key,value,updated_at').eq('user_id', id).in('key', STATE_KEYS)),
      ]);
      if (id !== userId) return false;
      // Merge synchronously against a fresh read, so a change made while the request ran is included.
      const meta = readMeta();
      if (meta.user !== id) { meta.user = id; meta.progress = {}; Object.values(meta.state).forEach(rec => { rec.pushed = null; rec.at = null; }); }
      const local = readJSON(PROGRESS_KEY, {});
      let legacyAdded = 0;
      if (!readRaw(LEGACY_FLAG)) legacyAdded = foldLegacy(local, readJSON(LEGACY_KEY, {}));
      const { merged, push, changed } = mergeProgress(local, rows);
      if (changed || legacyAdded) writeRaw(PROGRESS_KEY, JSON.stringify(merged));
      const statePush = [];
      let stateChanged = false;
      const stateKeysWritten = [];
      const remoteState = Object.fromEntries((stateRows || []).map(row => [row.key, row]));
      STATE_KEYS.forEach(key => {
        const result = mergeKey(key, localState(meta, key), remoteState[key]);
        if (result.writeLocal) {
          const raw = JSON.stringify(result.value);
          if (writeRaw(key, raw)) { meta.state[key] = { ...meta.state[key], hash: hash(raw), at: remoteState[key]?.updated_at || new Date().toISOString() }; stateChanged = true; stateKeysWritten.push(key); }
        }
        if (result.push !== undefined) statePush.push({ user_id: id, key, value: result.push, updated_at: meta.state[key]?.at || new Date().toISOString() });
      });
      writeMeta(meta);
      await upsertAll(sb, 'progress', push.map(row => ({ user_id: id, ...row })), 'user_id,course,item_key');
      await upsertAll(sb, 'user_state', statePush, 'user_id,key');
      if (id !== userId) return false;
      // Everything on this device is now in the account: record what was pushed.
      const after = readMeta();
      after.user = id;
      Object.entries(merged).forEach(([course, items]) => Object.entries(items).forEach(([key, item]) => { after.progress[`${course}|${key}`] = item.updated_at || ''; }));
      STATE_KEYS.forEach(key => { if (after.state[key]) after.state[key].pushed = after.state[key].hash; });
      writeMeta(after);
      if (!readRaw(LEGACY_FLAG)) writeRaw(LEGACY_FLAG, '1');
      setStatus('synced', { at: new Date().toISOString() });
      if (changed || legacyAdded || stateChanged) dispatchEvent(new CustomEvent('mapc-sync', { detail: { changed: true, keys: [...(changed || legacyAdded ? [PROGRESS_KEY] : []), ...stateKeysWritten] } }));
      // Anything changed while the merge ran goes out in the next batch.
      schedule();
      return true;
    } catch {
      if (id === userId) setStatus(navigator.onLine === false ? 'offline' : 'error');
      return false;
    }
  }

  // Local changes not yet in the account: progress items newer than last pushed, changed state keys.
  function pending(meta) {
    const rows = [];
    const local = readJSON(PROGRESS_KEY, {});
    Object.entries(local).forEach(([course, items]) => Object.entries(items || {}).forEach(([key, item]) => {
      if (!item || typeof item !== 'object') return;
      const pushed = meta.progress[`${course}|${key}`];
      if (pushed !== undefined && pushed === (item.updated_at || '')) return;
      if (pushed === undefined && isDefault(item)) return;
      rows.push({ course, item_key: key, status: cleanStatus(item.status), note: item.note || '', updated_at: item.updated_at || new Date().toISOString() });
    }));
    const state = [];
    STATE_KEYS.forEach(key => {
      const { value } = localState(meta, key);
      const rec = meta.state[key];
      if (rec && rec.hash !== null && rec.hash !== rec.pushed) state.push({ key, value, updated_at: rec.at || new Date().toISOString(), hash: rec.hash });
    });
    return { rows, state };
  }

  async function pushPending() {
    const sb = client();
    if (!sb || !userId) return false;
    // Until the first merge of this page load succeeds, pushing could overwrite newer account data.
    if (!(await fullPromise)) return false;
    const id = userId;
    const meta = readMeta();
    if (meta.user !== id) return false;
    const { rows, state } = pending(meta);
    writeMeta(meta);
    if (!rows.length && !state.length) { setStatus('synced', { at: status.at || new Date().toISOString() }); return true; }
    setStatus('syncing');
    try {
      await upsertAll(sb, 'progress', rows.map(row => ({ user_id: id, ...row })), 'user_id,course,item_key');
      await upsertAll(sb, 'user_state', state.map(({ key, value, updated_at }) => ({ user_id: id, key, value, updated_at })), 'user_id,key');
      const after = readMeta();
      rows.forEach(row => { after.progress[`${row.course}|${row.item_key}`] = row.updated_at; });
      // Items that had no timestamp were pushed with one; store it locally so they are not re-sent.
      const local = readJSON(PROGRESS_KEY, {});
      let stamped = false;
      rows.forEach(row => { const item = local[row.course]?.[row.item_key]; if (item && !item.updated_at) { item.updated_at = row.updated_at; stamped = true; } });
      if (stamped) writeRaw(PROGRESS_KEY, JSON.stringify(local));
      // Record the version that was sent; a change made during the request stays pending.
      state.forEach(row => { const rec = after.state[row.key]; if (rec) rec.pushed = row.hash; });
      writeMeta(after);
      setStatus('synced', { at: new Date().toISOString() });
      return true;
    } catch {
      setStatus(navigator.onLine === false ? 'offline' : 'error');
      return false;
    }
  }

  // Pushes run one at a time; each resolves only the saves that were waiting when it started.
  function flush() {
    clearTimeout(timer); timer = null;
    const mine = waiters; waiters = [];
    const done = result => { mine.forEach(resolve => resolve(result)); return result; };
    if (!userId) return Promise.resolve(done('device'));
    pushing = (pushing || Promise.resolve()).then(() => pushPending()).then(ok => done(ok ? 'account' : 'failed'));
    return pushing;
  }

  // Debounced push. Resolves 'account' when the batch with this change reaches the account,
  // 'failed' if it could not (it stays pending and is retried), or 'device' when signed out.
  function schedule() {
    if (!userId) return Promise.resolve('device');
    clearTimeout(timer);
    timer = setTimeout(flush, DEBOUNCE_MS);
    return new Promise(resolve => waiters.push(resolve));
  }

  // Called by app-auth.js whenever the signed-in user is known (id) or signed out (null).
  // The same id twice does nothing, so auth events can never start a sync loop.
  function setUser(id) {
    if (id === userId) return fullPromise || Promise.resolve(false);
    userId = id || null;
    clearTimeout(timer); timer = null;
    if (!userId) { fullPromise = null; settle('device'); setStatus('idle', { at: null }); return Promise.resolve(false); }
    fullPromise = fullSync();
    return fullPromise;
  }

  // Re-run the full merge (menu "Sync now", back online).
  function syncNow() {
    if (!userId) return Promise.resolve(false);
    fullPromise = fullSync();
    return fullPromise;
  }

  const whenSynced = () => (userId ? (fullPromise || Promise.resolve(false)) : Promise.resolve(false));

  addEventListener('online', () => { if (userId) syncNow(); });
  addEventListener('offline', () => { if (userId) setStatus('offline'); });
  // Best effort when the tab is hidden or closed: send what is pending now rather than in 1.5 s.
  // ignou-last-page is written on page load (common-chrome.js), not on a click, so pending state counts too.
  const flushSoon = () => { if (!userId) return; const meta = readMeta(); const p = pending(meta); writeMeta(meta); if (timer || p.rows.length || p.state.length) flush(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSoon(); });
  addEventListener('pagehide', flushSoon);
  // Bookmarks, block checklists and the flashcard bar's fallback write localStorage directly on
  // click/change; look for unsent changes right after those handlers have run.
  const noticeState = () => { if (userId && !timer) setTimeout(() => { const meta = readMeta(); const p = pending(meta); writeMeta(meta); if (p.state.length || p.rows.length) schedule(); }, 0); };
  document.addEventListener('click', noticeState, true);
  document.addEventListener('change', noticeState, true);

  window.MapcSync = {
    setUser, schedule, flush, syncNow, whenSynced,
    status: () => status,
    onStatus: cb => { statusListeners.push(cb); },
    _merge: api,
  };
})();
