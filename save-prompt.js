// "Save your progress": a compact inline section on the landing page and on course dashboards
// (markup, unit list and pre-paint script: scripts/build-site.mjs ensureSavePrompt). A student picks a
// real unit and marks it done right here, without an account; Google sign-in is optional.
//
// Writes the same store and keys as "Mark unit done" on the unit-notes page (unit-progress.js):
// localStorage 'mapc-progress-local-v2' → { [course]: { [unit-block-B-unit-U]: { status, note, updated_at } } }.
// Only the chosen item changes; its note and every other item are kept. Signed in, account-sync.js pushes
// the change (MapcSync.schedule). Nothing is ever marked without a click. Events: save_click and
// save_success (usage.js: honours DNT, GPC, the opt-out and ?internal=1), sign_in_start via
// MapcAuth.signIn({ source: 'save_section' }). No igk:action is dispatched, so feedback.js never opens its
// floating sign-in card after a save here: this section already offers the optional sign-in.
(() => {
  const LOCAL_KEY = 'mapc-progress-local-v2';
  const STATUSES = ['not-started', 'in-progress', 'done', 'revise', 'ignored'];
  const ITEM_RE = /^unit-block-(\d+)-unit-(\d+)$/;
  const root = document.querySelector('[data-save-prompt]');
  if (!root || root.dataset.savePromptReady) return;
  root.dataset.savePromptReady = '1';

  const surface = /^[a-z_]{1,16}$/.test(root.dataset.surface || '') ? root.dataset.surface : 'other';
  const courseSel = root.querySelector('[data-save-course]');
  const unitSel = root.querySelector('[data-save-unit]');
  const toggle = root.querySelector('.igk-save-toggle');
  const label = root.querySelector('.igk-save-label');
  const undoBtn = root.querySelector('.igk-save-undo');
  const status = root.querySelector('.igk-save-status');
  const count = root.querySelector('.igk-save-count');
  const openLink = root.querySelector('[data-save-open]');
  const google = root.querySelector('.igk-save-google');
  if (!unitSel || !toggle || !label || !status) return;

  let courses = [];
  try {
    const data = JSON.parse(document.getElementById('igk-save-data')?.textContent || '{}');
    if (data && Array.isArray(data.courses)) courses = data.courses.filter(c => c && typeof c.k === 'string' && typeof c.b === 'string' && Array.isArray(c.u));
  } catch {}
  if (!courses.length) { root.hidden = true; return; }
  const byKey = new Map(courses.map(c => [c.k, c]));

  const auth = () => window.MapcAuth || null;
  const currentUser = () => auth()?.getUser?.() || null;
  const syncer = () => window.MapcSync || null;
  const track = (name, props) => { try { window.igkTrack?.(name, props); } catch {} };

  function readAll() {
    try { const all = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch { return {}; }
  }
  function writeAll(all) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); return true; } catch { return false; }
  }

  const course = () => byKey.get(courseSel ? courseSel.value : courses[0].k) || null;
  const itemKey = ([bu]) => { const [b, u] = String(bu).split('-'); return `unit-block-${b}-unit-${u}`; };
  const unitName = item => { const m = String(item).match(ITEM_RE); return m ? `Block ${m[1]}, Unit ${m[2]}` : 'this unit'; };
  const programmeOf = key => (/^bp/.test(key) ? 'bapch' : /^meg/.test(key) ? 'meg' : 'mapc');
  const isDone = (all, c, item) => all[c]?.[item]?.status === 'done';

  // ---------- Painting ----------
  function fillUnits(c) {
    unitSel.replaceChildren();
    if (!c) {
      const o = new Option('Choose a course first', '');
      unitSel.append(o);
      unitSel.disabled = true;
      return;
    }
    const all = readAll();
    for (const u of c.u) unitSel.append(new Option(optionText(c, u, all), itemKey(u)));
    unitSel.disabled = false;
    // Start on the first unit not marked done yet (or the first unit). Selecting never marks anything.
    const next = c.u.find(u => !isDone(all, c.k, itemKey(u)));
    unitSel.value = itemKey(next || c.u[0]);
  }
  const optionText = (c, u, all) => {
    const [b] = String(u[0]).split('-');
    return `Block ${b} · ${u[1] || unitName(itemKey(u))}${isDone(all, c.k, itemKey(u)) ? ' (done)' : ''}`;
  };

  const hasUnitRows = (all, k) => { const rows = all[k]; return !!rows && typeof rows === 'object' && Object.keys(rows).some(item => ITEM_RE.test(item) && STATUSES.includes(rows[item]?.status)); };
  let justSaved = ''; // course key of the last successful save made in this section

  function syncWord() {
    if (!currentUser()) return 'saved on this device';
    const state = syncer()?.status?.().state;
    if (state === 'syncing') return 'syncing…';
    if (state === 'offline') return 'offline: saved on this device, will sync when back online';
    if (state === 'error') return 'not synced yet: saved on this device, will retry';
    return 'saved to your account';
  }

  function paint() {
    const c = course();
    const all = readAll();
    if (c) [...unitSel.options].forEach((o, i) => { const u = c.u[i]; if (u && o.value === itemKey(u)) { const t = optionText(c, u, all); if (o.text !== t) o.text = t; } });
    const item = c ? unitSel.value : '';
    const ready = !!(c && item);
    const done = ready && isDone(all, c.k, item);
    toggle.disabled = !ready;
    toggle.setAttribute('aria-pressed', String(done));
    if (done) root.dataset.done = '1'; else delete root.dataset.done;
    const text = done ? 'Done — marked as done' : 'Mark unit done';
    if (label.textContent !== text) label.textContent = text;
    if (openLink) {
      if (ready) { openLink.href = `${c.b}block-${item.match(ITEM_RE)[1]}-unit-${item.match(ITEM_RE)[2]}.html`; openLink.hidden = false; }
      else { openLink.removeAttribute('href'); openLink.hidden = true; }
    }
    if (count) {
      const n = c ? c.u.filter(u => isDone(all, c.k, itemKey(u))).length : 0;
      // "saved …" only once this course has unit progress in the store (or a save here just happened);
      // before that, "0 of 16 units marked done · saved on this device" would claim a save that never was.
      const saved = c && (justSaved === c.k || hasUnitRows(all, c.k));
      const t = c ? `${c.c}: ${n} of ${c.u.length} units marked done${saved ? ` · ${syncWord()}` : ''}` : 'Free. No account needed.';
      if (count.textContent !== t) count.textContent = t;
    }
    paintAuth();
  }

  // Google sign-in shows only when signed out and available. Until auth resolves, a session saved on this
  // device (data-session, set before first paint) keeps it hidden so it never flashes in and out.
  function paintAuth() {
    const a = auth();
    if (!a?.signIn || !window.MapcSupabase?.url) { root.dataset.noSignin = '1'; return; }
    delete root.dataset.noSignin;
    if (a.isReady?.()) { if (currentUser()) root.dataset.session = '1'; else delete root.dataset.session; }
  }

  let say = 0;
  const setStatus = text => { say++; status.textContent = text; };
  const clearStatus = () => { say++; status.textContent = ''; };

  // ---------- Saving ----------
  let undo = null; // { course, item, status } for the last change made here
  let seq = 0; // a newer save supersedes an older one's late sync answer

  function save(c, item, nextStatus, props) {
    const signedIn = !!currentUser();
    const base = { course: c.k, programme: programmeOf(c.k), unit: item.replace(/^unit-/, ''), surface, signed_in: signedIn, ...props };
    track('save_click', base);
    const all = readAll();
    const prev = all[c.k]?.[item];
    // Same shape as unit-progress.js: keep the note, stamp now (a newer "not started" is a deliberate un-mark
    // that account-sync.js lets win over an older "done").
    (all[c.k] ||= {})[item] = { status: nextStatus, note: (prev && prev.note) || '', updated_at: new Date().toISOString() };
    if (!writeAll(all)) {
      paint();
      setStatus('Could not save on this device (browser storage is unavailable).');
      return null;
    }
    justSaved = c.k;
    track('save_success', signedIn ? base : { ...base, where: 'device' });
    return { prevStatus: prev && STATUSES.includes(prev.status) ? prev.status : 'not-started', signedIn };
  }

  function afterSave(message, signedIn) {
    paint();
    const mine = ++seq;
    if (!signedIn || !syncer()?.schedule) { setStatus(`${message} Saved on this device.`); return; }
    setStatus(`${message} Syncing…`);
    syncer().schedule().then(result => {
      if (mine !== seq) return;
      setStatus(result === 'account' ? `${message} Saved to your account.` : `${message} Saved on this device; it will sync when you are back online.`);
      paint();
    }, () => { if (mine === seq) { setStatus(`${message} Saved on this device.`); paint(); } });
  }

  toggle.addEventListener('click', () => {
    const c = course();
    const item = c ? unitSel.value : '';
    if (!c || !item) { setStatus('Choose a course and a unit first.'); return; }
    const done = !isDone(readAll(), c.k, item);
    const result = save(c, item, done ? 'done' : 'not-started', { action: done ? 'done' : 'undone' });
    if (!result) return;
    undo = { course: c.k, item, status: result.prevStatus };
    if (undoBtn) undoBtn.hidden = false;
    afterSave(done ? `Marked ${unitName(item)} done.` : `${unitName(item)} is no longer marked done.`, result.signedIn);
  });

  undoBtn?.addEventListener('click', () => {
    if (!undo) { undoBtn.hidden = true; return; }
    const c = byKey.get(undo.course);
    const { item, status: back } = undo;
    undo = null;
    undoBtn.hidden = true;
    if (!c) return;
    if (courseSel && courseSel.value !== c.k) { courseSel.value = c.k; fillUnits(c); }
    unitSel.value = item;
    const result = save(c, item, back, { action: back === 'done' ? 'done' : 'undone', undo: true });
    if (!result) return;
    afterSave(`Undone: ${unitName(item)} is ${back === 'done' ? 'marked done again' : 'no longer marked done'}.`, result.signedIn);
    toggle.focus();
  });

  const dropUndo = () => { undo = null; if (undoBtn) undoBtn.hidden = true; };
  courseSel?.addEventListener('change', () => { dropUndo(); clearStatus(); fillUnits(course()); paint(); });
  unitSel.addEventListener('change', () => { dropUndo(); clearStatus(); paint(); });

  google?.addEventListener('click', async () => {
    const a = auth();
    if (typeof a?.signIn !== 'function') { setStatus('Sign-in is unavailable right now. Everything still works without an account.'); return; }
    google.disabled = true;
    setStatus('Opening Google sign-in…');
    const mine = say;
    let ok = false;
    try { ok = await a.signIn({ source: 'save_section' }); } catch {}
    if (!ok) {
      google.disabled = false;
      if (mine === say) setStatus('Sign-in is unavailable right now. Your progress is still saved on this device.');
    }
  });

  // ---------- Start ----------
  // Landing page: start on the course the student was last studying, else the one they saved progress in
  // most recently; otherwise nothing is chosen (BA and MA students pick their own course).
  function initialCourse() {
    if (!courseSel) return;
    let pick = null;
    try { const last = JSON.parse(localStorage.getItem('ignou-last-page') || 'null'); if (last && byKey.has(last.key)) pick = last.key; } catch {}
    if (!pick) {
      const all = readAll();
      let latest = 0;
      for (const c of courses) for (const row of Object.values(all[c.k] || {})) {
        const t = Date.parse(row?.updated_at || '') || 0;
        if (row?.status && row.status !== 'not-started' && t > latest) { latest = t; pick = c.k; }
      }
    }
    if (pick) courseSel.value = pick;
  }

  initialCourse();
  fillUnits(course());
  paint();
  const start = () => {
    paint();
    const a = auth();
    a?.onChange?.(() => { seq++; paint(); });
    a?.whenReady?.(() => paint());
    syncer()?.onStatus?.(() => paint());
  };
  // Unit pages, other tabs, account merges and back/forward cache restores can change the store.
  addEventListener('mapc-sync', () => paint());
  addEventListener('storage', event => { if (event.key === LOCAL_KEY || event.key === null) paint(); });
  addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (google) google.disabled = false;
    clearStatus();
    paint();
  });
  if (window.MapcAuth || document.readyState !== 'loading') start();
  else addEventListener('DOMContentLoaded', start, { once: true });
})();
