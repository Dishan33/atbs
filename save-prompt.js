// First step into a unit's notes, with "Mark unit done" right beside it: one compact inline entry on the landing
// page, coursework.html, assignments.html and course dashboards (markup, unit list and pre-paint script:
// scripts/build-site.mjs ensureSavePrompt). A direct link to a real unit's notes page comes first; a returning
// student gets the first unit not marked done yet in the course they were last studying. The student can mark that
// unit done right here, without an account; Google sign-in is optional. "Choose another unit" holds the lists.
//
// Writes the same store and keys as "Mark unit done" on the unit-notes page (unit-progress.js):
// localStorage 'mapc-progress-local-v2' → { [course]: { [unit-block-B-unit-U]: { status, note, updated_at } } }.
// Only the chosen item changes; its note and every other item are kept. Signed in, account-sync.js pushes
// the change (MapcSync.schedule). Nothing is ever marked without a click. Events (usage.js igkTrack: honours DNT,
// GPC, the opt-out, bots and ?internal=1): save_prompt_shown once per page view when the link and the "Mark unit
// done" control are fully on screen in a visible tab; save_click and save_success; sign_in_start via
// MapcAuth.signIn({ source: 'save_section' }). Props are the surface, course key, programme, unit key and states:
// never personal details or note text. No igk:action is dispatched, so feedback.js never opens its floating
// sign-in card after a save here: this section already offers the optional sign-in.
(() => {
  const LOCAL_KEY = 'mapc-progress-local-v2';
  const STATUSES = ['not-started', 'in-progress', 'done', 'revise', 'ignored'];
  const ITEM_RE = /^unit-block-(\d+)-unit-(\d+)$/;
  const root = document.querySelector('[data-save-prompt]');
  if (!root || root.dataset.savePromptReady) return;
  root.dataset.savePromptReady = '1';

  const surface = /^[a-z_]{1,16}$/.test(root.dataset.surface || '') ? root.dataset.surface : 'other';
  const heading = root.querySelector('.igk-save-h');
  const courseSel = root.querySelector('[data-save-course]');
  const unitSel = root.querySelector('[data-save-unit]');
  const toggle = root.querySelector('.igk-save-toggle');
  const label = root.querySelector('.igk-save-label');
  const undoBtn = root.querySelector('.igk-save-undo');
  const status = root.querySelector('.igk-save-status');
  const count = root.querySelector('.igk-save-count');
  const openLink = root.querySelector('[data-save-open]');
  const openTitle = root.querySelector('.igk-save-open-t');
  const actions = root.querySelector('.igk-save-row');
  const google = root.querySelector('.igk-save-google');
  if (!unitSel || !toggle || !label || !status) return;

  let courses = [];
  try {
    const data = JSON.parse(document.getElementById('igk-save-data')?.textContent || '{}');
    if (data && Array.isArray(data.courses)) courses = data.courses.filter(c => c && typeof c.k === 'string' && typeof c.b === 'string' && Array.isArray(c.u) && c.u.length);
  } catch {}
  if (!courses.length) { root.hidden = true; return; }
  const byKey = new Map(courses.map(c => [c.k, c]));
  const byCode = new Map(courses.map(c => [c.c, c]));

  // coursework.html renders its <main> from script: the section ships before it and moves to the named spot
  // (right after the page heading), then shows. Never in a frame or without storage (as the pre-paint script).
  const after = root.dataset.saveAfter;
  if (after) {
    let spot = null;
    try { if (window.self === window.top) { localStorage.getItem(LOCAL_KEY); spot = document.querySelector(after); } } catch {}
    if (!spot) { root.hidden = true; return; }
    spot.after(root);
    root.hidden = false;
  }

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

  // Dashboards carry one course and no course list; the other pages start on data-save-default (MPC-001).
  let single = courseSel ? null : courses[0];
  const course = () => single || byKey.get(courseSel.value) || byKey.get(root.dataset.saveDefault) || courses[0];
  const itemKey = ([bu]) => { const [b, u] = String(bu).split('-'); return `unit-block-${b}-unit-${u}`; };
  const unitName = item => { const m = String(item).match(ITEM_RE); return m ? `Block ${m[1]}, Unit ${m[2]}` : 'this unit'; };
  const programmeOf = key => (/^bp/.test(key) ? 'bapch' : /^meg/.test(key) ? 'meg' : 'mapc');
  const isDone = (all, c, item) => all[c]?.[item]?.status === 'done';
  const unitOf = (c, item) => c.u.find(u => itemKey(u) === item) || null;
  // Same wording as scripts/build-site.mjs (unitOptionText) so the pre-paint HTML matches.
  const unitOption = u => `Block ${String(u[0]).split('-')[0]} · ${u[1] || unitName(itemKey(u))}`;
  const unitTitle = (c, u) => `${courseSel ? `${c.c} · ` : ''}${unitOption(u)}`;
  const unitHref = (c, item) => { const m = String(item).match(ITEM_RE); return m ? `${c.b}block-${m[1]}-unit-${m[2]}.html` : c.b; };

  // ---------- Painting ----------
  const optionText = (c, u, all) => `${unitOption(u)}${isDone(all, c.k, itemKey(u)) ? ' (done)' : ''}`;
  function fillUnits(c) {
    unitSel.replaceChildren();
    const all = readAll();
    for (const u of c.u) unitSel.append(new Option(optionText(c, u, all), itemKey(u)));
    // Start on the first unit not marked done yet (or the first unit). Selecting never marks anything.
    const next = c.u.find(u => !isDone(all, c.k, itemKey(u)));
    unitSel.value = itemKey(next || c.u[0]);
  }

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

  // 'start' (no unit of this course marked done), 'next' (some) or 'all_done'. Also the save_prompt_shown state.
  let shownState = 'start';
  function paint() {
    const c = course();
    const all = readAll();
    [...unitSel.options].forEach((o, i) => { const u = c.u[i]; if (u && o.value === itemKey(u)) { const t = optionText(c, u, all); if (o.text !== t) o.text = t; } });
    const item = unitSel.value || itemKey(c.u[0]);
    const u = unitOf(c, item) || c.u[0];
    const done = isDone(all, c.k, item);
    const n = c.u.filter(x => isDone(all, c.k, itemKey(x))).length;
    shownState = n === 0 ? 'start' : n === c.u.length ? 'all_done' : 'next';
    const head = shownState === 'start' ? 'Your first unit' : shownState === 'all_done' ? 'Every unit marked done' : 'Your next unit';
    if (heading && heading.textContent !== head) heading.textContent = head;
    if (openLink) {
      const href = unitHref(c, item);
      if (openLink.getAttribute('href') !== href) openLink.setAttribute('href', href);
      openLink.hidden = false;
    }
    if (openTitle) { const t = unitTitle(c, u); if (openTitle.textContent !== t) openTitle.textContent = t; }
    toggle.disabled = false;
    toggle.setAttribute('aria-pressed', String(done));
    if (done) root.dataset.done = '1'; else delete root.dataset.done;
    const text = done ? 'Done — marked as done' : 'Mark unit done';
    if (label.textContent !== text) label.textContent = text;
    if (count) {
      // "saved …" only once this course has unit progress in the store (or a save here just happened); before
      // that, a count would claim a save that never was.
      const saved = justSaved === c.k || hasUnitRows(all, c.k);
      const t = saved ? `${c.c}: ${n} of ${c.u.length} units marked done · ${syncWord()}` : 'Saves on this device. Free, no account needed.';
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

  let touched = false; // the student changed the course or unit, or saved, in this entry
  root.addEventListener('change', () => { touched = true; });
  root.addEventListener('click', event => { if (event.target.closest('button')) touched = true; });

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

  // Marking a unit done keeps it selected (so Undo and "Done" read naturally); the link and title stay on it too.
  toggle.addEventListener('click', () => {
    const c = course();
    const item = unitSel.value;
    if (!item) { setStatus('Choose a unit first.'); return; }
    const done = !isDone(readAll(), c.k, item);
    const result = save(c, item, done ? 'done' : 'not-started', { action: done ? 'done' : 'undone' });
    if (!result) return;
    undo = { course: c.k, item, status: result.prevStatus };
    if (undoBtn) undoBtn.hidden = false;
    afterSave(done ? `Marked ${unitName(item)} done.` : `${unitName(item)} is no longer marked done.`, result.signedIn);
  });

  function selectCourse(c) {
    if (!c || course() === c) return false;
    if (courseSel) courseSel.value = c.k; else single = c;
    fillUnits(c);
    return true;
  }

  undoBtn?.addEventListener('click', () => {
    if (!undo) { undoBtn.hidden = true; return; }
    const c = byKey.get(undo.course);
    const { item, status: back } = undo;
    undo = null;
    undoBtn.hidden = true;
    if (!c) return;
    selectCourse(c);
    unitSel.value = item;
    const result = save(c, item, back, { action: back === 'done' ? 'done' : 'undone', undo: true });
    if (!result) return;
    afterSave(`Undone: ${unitName(item)} is ${back === 'done' ? 'marked done again' : 'no longer marked done'}.`, result.signedIn);
    toggle.focus();
  });

  const dropUndo = () => { undo = null; if (undoBtn) undoBtn.hidden = true; };
  courseSel?.addEventListener('change', () => { dropUndo(); clearStatus(); fillUnits(course()); paint(); });
  unitSel.addEventListener('change', () => { dropUndo(); clearStatus(); paint(); });

  // The page's own course filter (coursework.html #course-picker, assignments.html #assignment-course; values are
  // course codes such as MPC-004): the entry follows the course chosen there. "All courses" leaves it as it is.
  const follow = (() => { try { return root.dataset.saveFollow ? document.querySelector(root.dataset.saveFollow) : null; } catch { return null; } })();
  const followed = () => (follow && byCode.get(follow.value)) || null;
  follow?.addEventListener('change', () => { const c = followed(); if (c && selectCourse(c)) { touched = true; dropUndo(); clearStatus(); paint(); } });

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
  // Pages with a course list: the course chosen in the page's own filter (?course=), else the course the student
  // was last studying, else the one they saved progress in most recently, else the default (MPC-001).
  function initialCourse() {
    if (!courseSel) return;
    let pick = followed()?.k || null;
    if (!pick) { try { const last = JSON.parse(localStorage.getItem('ignou-last-page') || 'null'); if (last && byKey.has(last.key)) pick = last.key; } catch {} }
    if (!pick) {
      const all = readAll();
      let latest = 0;
      for (const c of courses) for (const row of Object.values(all[c.k] || {})) {
        const t = Date.parse(row?.updated_at || '') || 0;
        if (row?.status && row.status !== 'not-started' && t > latest) { latest = t; pick = c.k; }
      }
    }
    courseSel.value = byKey.has(pick) ? pick : course().k;
  }

  // save_prompt_shown: once per page view, only when the actions row (the notes link and "Mark unit done") is
  // fully in the viewport, the section is showing and the tab is visible. Not for a sliver at the fold.
  function watchShown() {
    if (!actions || !('IntersectionObserver' in window)) return;
    let inView = false;
    let sent = false;
    const send = () => {
      if (sent || !inView || root.hidden || document.visibilityState !== 'visible') return;
      sent = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', send);
      const c = course();
      track('save_prompt_shown', { surface, course: c.k, programme: programmeOf(c.k), state: shownState });
    };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) inView = entry.isIntersecting && entry.intersectionRatio >= 0.98;
      send();
    }, { threshold: [0, 0.5, 0.98, 1] });
    observer.observe(actions);
    document.addEventListener('visibilitychange', send);
  }

  initialCourse();
  fillUnits(course());
  paint();
  watchShown();
  const start = () => {
    paint();
    const a = auth();
    a?.onChange?.(() => { seq++; paint(); });
    a?.whenReady?.(() => paint());
    syncer()?.onStatus?.(() => paint());
  };
  // Unit pages, other tabs, account merges and back/forward cache restores can change the store. Until the student
  // has used this entry, it moves on to the first unit still not marked done (e.g. after "Mark unit done" on the
  // unit page and Back); once they have, their choice stays.
  const refresh = () => { if (!touched) fillUnits(course()); paint(); };
  addEventListener('mapc-sync', refresh);
  addEventListener('storage', event => { if (event.key === LOCAL_KEY || event.key === null) refresh(); });
  addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (google) google.disabled = false;
    clearStatus();
    refresh();
  });
  if (window.MapcAuth || document.readyState !== 'loading') start();
  else addEventListener('DOMContentLoaded', start, { once: true });
})();
