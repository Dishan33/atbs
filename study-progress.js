(() => {
  const states = ['not-started', 'in-progress', 'done', 'revise', 'ignored'];
  const labels = { 'not-started': 'Not started', 'in-progress': 'In progress', done: 'Done', revise: 'Need to revise', ignored: 'Ignoring' };

  function addStyle() {
    if (document.querySelector('#study-progress-style')) return;
    const s = document.createElement('style');
    s.id = 'study-progress-style';
    // Neutral, token-driven styling (assets/css/tokens.css); fallbacks keep it legible without it.
    s.textContent = `.study-profile,.study-item{background:var(--surface,#fafafa);border:1px solid var(--line,#e5e5e5);border-radius:var(--radius-md,6px);color:var(--text,#111)}.study-profile{align-items:center;display:flex;gap:4px 8px;margin:12px max(20px,calc((100% - 1120px)/2 + 20px)) 16px;min-height:52px;overflow:hidden;padding:5px 6px 8px 12px;position:relative}.study-profile .study-line{color:var(--text-2,#454545)!important;flex:1 1 auto;font-size:14px!important;line-height:1.4!important;margin:0;min-width:0}.study-profile .study-line *{color:inherit!important}.study-profile .study-sync{background:none!important;border:0!important;border-radius:var(--r-sm,6px)!important;color:var(--primary,#0F5A52)!important;cursor:pointer;flex:none;font-family:inherit!important;font-size:14px!important;font-weight:600!important;line-height:1.2!important;margin:0;min-height:44px!important;padding:0 8px!important;text-decoration:underline!important;text-underline-offset:2px}.study-profile .study-sync[hidden]{display:none!important}.study-profile .study-progress{bottom:0;height:3px;left:0;position:absolute;right:0;width:auto}.study-progress{background:var(--surface-2,#f5f5f5);border-radius:0;height:6px;overflow:hidden;width:180px}.study-progress i{background:var(--primary,#0F5A52);display:block;height:100%;transition:width .2s}.study-item{margin-top:12px;padding:10px}.study-item summary{cursor:pointer;font-weight:600}.study-item summary .study-sep{color:inherit!important}.study-controls{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px}.study-controls select,.study-controls textarea{background:var(--bg,var(--surface));border:1px solid var(--line-strong,#c9c9c9);border-radius:var(--radius-md,6px);color:var(--text,#111);font:inherit;padding:7px}.study-controls textarea{min-height:54px;resize:vertical;width:min(100%,420px)}.study-source{color:var(--text-3,#686868);font-size:14px;margin:8px 0 0}.study-visual{background:var(--surface,#fafafa);border:1px solid var(--line,#e5e5e5);border-radius:var(--radius-md,6px);color:var(--text,#111);margin:12px 0;padding:11px}.study-visual b{display:block;color:var(--text-2,#454545);font-size:14px;font-weight:600}.study-flow{align-items:center;display:flex;flex-wrap:wrap;font-size:14px;font-weight:600;gap:6px;margin-top:7px}.study-flow span{background:var(--bg,var(--surface));border:1px solid var(--line,#e5e5e5);border-radius:var(--radius-sm,3px);padding:5px}.study-flow em{color:var(--primary,#0F5A52);font-style:normal}.study-flashcard-progress{background:var(--surface,#fafafa);border:1px solid var(--line,#e5e5e5);border-radius:var(--radius-md,6px);color:var(--text,#111);margin-top:14px;padding:10px}.study-flashcard-progress .study-controls{margin-top:0}.study-item[class*=status-]{border-left:3px solid var(--line-strong,#c9c9c9)}.study-item.status-in-progress{border-left-color:var(--primary,#0F5A52)}.study-item.status-done{border-left-color:var(--success,#1d5c37)}.study-item.status-revise{border-left-color:var(--danger,#9d2525)}.study-item.status-ignored{opacity:.72}.line-visual svg{display:block;height:auto;margin-top:8px;width:100%}@media(min-width:720px){.study-profile{margin-inline:max(32px,calc((100% - 1120px)/2 + 32px))}}`;
    document.head.append(s);
  }

  // ---- Progress store: this device always; the Supabase account when signed in. ----
  const LOCAL_KEY = 'mapc-progress-local-v2'; // { [course]: { [item_key]: { status, note, updated_at } } }
  const REMOTE_TIMEOUT_MS = 6000;
  const withTimeout = (promise, ms = REMOTE_TIMEOUT_MS) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out')), ms))]);
  const auth = () => window.MapcAuth || null;
  const currentUser = () => auth()?.getUser?.() || null;
  const remoteOK = () => !!(window.sb && typeof window.sb.from === 'function');

  function readLocalAll() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') || {}; } catch { return {}; }
  }
  function writeLocalAll(all) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); } catch {}
  }
  const readLocal = course => ({ ...(readLocalAll()[course] || {}) });
  function writeLocal(course, itemKey, status, note) {
    const all = readLocalAll();
    (all[course] ||= {})[itemKey] = { status, note, updated_at: new Date().toISOString() };
    writeLocalAll(all);
  }

  async function fetchRemote(userId, course) {
    let query = window.sb.from('progress').select('course,item_key,status,note').eq('user_id', userId);
    if (course) query = query.eq('course', course);
    const { data, error } = await withTimeout(query);
    if (error) throw error;
    return data || [];
  }

  // Returns { byKey, source } where source is 'account' or 'device'.
  async function loadProgress(course) {
    const local = readLocal(course);
    const user = currentUser();
    if (!user || !remoteOK()) return { byKey: local, source: 'device' };
    try {
      const rows = await fetchRemote(user.id, course);
      const remote = Object.fromEntries(rows.map(row => [row.item_key, { status: row.status, note: row.note || '' }]));
      return { byKey: { ...local, ...remote }, source: 'account' };
    } catch (err) {
      console.warn('[study-progress] account load failed; using this device', err);
      return { byKey: local, source: 'device' };
    }
  }

  // Account copy only. Resolves to 'account' (synced), 'device' (not signed in) or 'failed'.
  async function saveRemote(course, itemKey, status, note) {
    const user = currentUser();
    if (!user || !remoteOK()) return 'device';
    try {
      const { error } = await withTimeout(window.sb.from('progress').upsert(
        { user_id: user.id, course, item_key: itemKey, status, note, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,course,item_key' }
      ));
      if (error) throw error;
      return 'account';
    } catch (err) {
      console.warn('[study-progress] account save failed; kept on this device', err);
      return 'failed';
    }
  }

  // Always saves locally (synchronously, before the first await); also syncs when signed in.
  // Resolves to 'account' | 'device'.
  async function saveProgress(course, itemKey, status, note) {
    writeLocal(course, itemKey, status, note);
    return (await saveRemote(course, itemKey, status, note)) === 'account' ? 'account' : 'device';
  }

  // Doherty: every change is on screen and in localStorage in the same task, before the network is
  // touched. A small polite pill then says where it lives: "Saved on this device", then "Synced" when
  // the account copy lands, or "Offline: kept on this device" if it does not. It sits on a line the
  // controls reserve, so it never moves anything. A newer save supersedes an older one's late answer.
  function savePill() {
    const node = document.createElement('p');
    node.className = 'study-save';
    node.setAttribute('role', 'status');
    node.setAttribute('aria-live', 'polite');
    const pill = document.createElement('span');
    pill.className = 'study-save-pill';
    node.append(pill);
    let seq = 0;
    const show = (text, state) => { pill.textContent = text; pill.dataset.state = state; };
    return {
      node,
      clear() { seq++; show('', ''); },
      track(remote) {
        const mine = ++seq;
        show('Saved on this device', 'local');
        remote.then(result => {
          if (mine !== seq) return;
          if (result === 'account') show('Synced', 'synced');
          else if (result === 'failed') show('Offline: kept on this device', 'offline');
        });
      },
    };
  }

  // Notes save 400 ms after typing stops, and at once when the field loses focus or the page is
  // hidden (tab switch, app switch, Android reclaiming the tab), so a note is never lost.
  const pendingFlushes = new Set();
  const flushAll = () => [...pendingFlushes].forEach(flush => flush());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
  addEventListener('pagehide', flushAll);
  function debounce(fn, ms = 400) {
    let timer = null;
    const flush = () => { if (timer === null) return; clearTimeout(timer); timer = null; pendingFlushes.delete(flush); fn(); };
    return { schedule() { clearTimeout(timer); timer = setTimeout(flush, ms); pendingFlushes.add(flush); }, flush };
  }

  // After login: upload device-only items the account does not have yet.
  async function pushLocalToAccount(userId) {
    if (!remoteOK()) return;
    const all = readLocalAll();
    if (!Object.keys(all).length) return;
    const existing = new Set((await fetchRemote(userId)).map(row => `${row.course}|${row.item_key}`));
    const rows = [];
    Object.entries(all).forEach(([course, items]) => Object.entries(items || {}).forEach(([itemKey, item]) => {
      if (existing.has(`${course}|${itemKey}`)) return;
      if ((item.status || 'not-started') === 'not-started' && !item.note) return;
      rows.push({ user_id: userId, course, item_key: itemKey, status: item.status || 'not-started', note: item.note || '', updated_at: item.updated_at || new Date().toISOString() });
    }));
    if (!rows.length) return;
    const { error } = await withTimeout(window.sb.from('progress').upsert(rows, { onConflict: 'user_id,course,item_key' }));
    if (error) throw error;
  }

  window.MapcProgressStore = { load: loadProgress, save: saveProgress, readLocal, pushLocalToAccount };

  // Calls cb now and again whenever the signed-in user changes (login/logout).
  function onUserChange(cb) {
    let lastId;
    const fire = () => {
      const id = currentUser()?.id || null;
      if (id === lastId) return;
      lastId = id;
      cb();
    };
    fire();
    auth()?.onChange?.(fire);
  }

  // Plain-language status for the revision panel: where progress really lives right now.
  const whereSaved = (source, signedIn) => source === 'account'
    ? 'Synced to your account'
    : signedIn ? 'Saved on this device (account sync unavailable right now)' : 'Saved on this device';

  const sourceNote = (source, signedIn) => source === 'account'
    ? 'synced to your account'
    : signedIn ? 'saved on this device (account sync unavailable right now)' : 'saved on this device · log in (optional) to sync';

  const m005VisualData = { 'pyq-1': ['Research process', ['Problem', 'Literature', 'Hypothesis', 'Design', 'Report']], 'pyq-2': ['True experiment', ['Manipulate IV', 'Control', 'Random assign', 'Measure DV']], 'pyq-3': ['Reliability methods', ['Test–retest', 'Parallel forms', 'Split-half', 'Inter-rater']], 'pyq-4': ['Validity', ['Internal: cause', 'External: generalise', 'Threats', 'Controls']], 'pyq-5': ['Variables', ['IV: cause', 'DV: outcome', 'EV: control']], 'pyq-6': ['Hypotheses', ['H₀: no effect', 'H₁: effect', 'Test', 'Decision']], 'pyq-7': ['Sampling', ['Population', 'Frame', 'Probability / non-probability', 'Sample']], 'pyq-8': ['Survey research', ['Define', 'Questionnaire', 'Sample', 'Collect', 'Analyse', 'Report']], 'pyq-9': ['Ex-post facto', ['Existing condition', 'Compare groups', 'Consider alternatives', 'Cautious inference']], 'pyq-10': ['Field experiment', ['Natural setting', 'Manipulate IV', 'Real behaviour', 'Less control']], 'pyq-11': ['Case study', ['Bounded case', 'Multiple sources', 'Contextual analysis', 'Insight']], 'pyq-12': ['Single-factor design', ['One IV', 'Levels', 'Compare conditions', 'DV']], 'pyq-13': ['Factorial design', ['Factor A', '×', 'Factor B', 'Main effects + interaction']], 'pyq-14': ['Quasi-experiment', ['Intervention', 'No random assignment', 'Comparison / series', 'Validity caution']], 'pyq-15': ['Correlational design', ['Measure X + Y', 'Coefficient', 'Direction / degree', 'No causation']], 'pyq-16': ['Causal-comparative', ['Existing group A', 'Compare', 'Existing group B', 'Alternative causes']], 'pyq-17': ['Qualitative and quantitative', ['Meaning / context', '↔', 'Measurement / testing']], 'pyq-18': ['Ethnography', ['Enter field', 'Observe', 'Field notes', 'Interpret culture']], 'pyq-19': ['Grounded theory', ['Data', 'Codes', 'Categories', 'Theory']], 'pyq-20': ['Discourse analysis', ['Text / talk', 'Transcribe', 'Patterns', 'Context + power']], 'pyq-21': ['Qualitative analysis and report', ['Organise', 'Code', 'Themes', 'Interpret', 'Report']] };

  function lineDiagram(key, title, steps) {
    const esc = x => String(x).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    if (key === 'pyq-13') return `<svg viewBox="0 0 620 170" role="img" aria-label="2 by 2 factorial design"><path d="M190 36H560M190 72H560M190 108H560M190 36V142M375 36V142M560 36V142" fill="none" stroke="var(--primary)" stroke-width="2"/><text x="24" y="97" font-size="16" fill="var(--primary)">Factor A</text><text x="260" y="22" font-size="16" fill="var(--primary)">Factor B</text><text x="270" y="63" font-size="15">A1B1</text><text x="450" y="63" font-size="15">A1B2</text><text x="270" y="100" font-size="15">A2B1</text><text x="450" y="100" font-size="15">A2B2</text><text x="210" y="164" font-size="14" fill="var(--text-2)">Read main effects across rows/columns; interaction is the combined pattern.</text></svg>`;
    if (key === 'pyq-19') return `<svg viewBox="0 0 620 175" role="img" aria-label="Grounded theory coding cycle"><defs><marker id="a" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5 0 7z" fill="var(--primary)"/></marker></defs><path d="M150 88C170 20 310 18 345 70M352 98C330 160 195 158 160 105" fill="none" stroke="var(--primary)" stroke-width="3" marker-end="url(#a)"/><path d="M360 92C430 30 530 55 525 102M510 119C450 170 370 145 360 106" fill="none" stroke="var(--primary)" stroke-width="3" marker-end="url(#a)"/><g fill="var(--surface)" stroke="var(--primary)" stroke-width="2"><rect x="82" y="65" width="105" height="42" rx="8"/><rect x="260" y="35" width="105" height="42" rx="8"/><rect x="445" y="70" width="105" height="42" rx="8"/><rect x="260" y="118" width="105" height="42" rx="8"/></g><g font-size="15" text-anchor="middle" fill="var(--text)"><text x="134" y="91">Data</text><text x="312" y="61">Codes</text><text x="497" y="96">Categories</text><text x="312" y="144">Theory</text></g></svg>`;
    const n = steps.length, w = 620, y = 72, gap = (w - 100) / (n - 1 || 1);
    const nodes = steps.map((x, i) => { const px = 50 + i * gap; return `<circle cx="${px}" cy="${y}" r="18" fill="var(--surface)" stroke="var(--primary)" stroke-width="2"/><text x="${px}" y="${y + 5}" text-anchor="middle" font-size="13" fill="var(--text)">${i + 1}</text><text x="${px}" y="${y + 42}" text-anchor="middle" font-size="12" fill="var(--text)">${esc(x)}</text>`; }).join('');
    const lines = steps.slice(1).map((_, i) => `<path d="M${68 + i * gap} ${y}H${32 + (i + 1) * gap}" stroke="var(--primary)" stroke-width="2" marker-end="url(#arrow)"/>`).join('');
    return `<svg viewBox="0 0 620 145" role="img" aria-label="${esc(title)} line diagram"><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5 0 7z" fill="var(--primary)"/></marker></defs>${lines}${nodes}</svg>`;
  }

  function addM005Visuals() {
    document.querySelectorAll('[data-course="m005"][data-study-key]').forEach(node => {
      const key = node.dataset.studyKey, entry = m005VisualData[key], box = node.querySelector('.study-item');
      if (!entry || !box || box.querySelector('.study-visual')) return;
      const [title, steps] = entry, visual = document.createElement('div');
      visual.className = 'study-visual line-visual';
      visual.innerHTML = `<b>${title}</b>${lineDiagram(key, title, steps)}`;
      box.append(visual);
    });
  }

  // Controls render immediately from this device; account data is merged in when available.
  window.initStudyProgress = config => {
    addStyle();
    const course = config.course;
    const refs = config.refs || {}, visual = config.visuals || {};
    let byKey = readLocal(course), source = 'device';
    const rows = [];
    const paint = (node, box, status) => { node.dataset.revisionStatus = status; box.className = `study-item status-${status}`; box.querySelector('summary .study-state').textContent = labels[status] || labels['not-started']; };
    const targets = config.targets();
    targets.forEach((node, index) => {
      const key = config.keys[index] || `${course}-${index + 1}`;
      node.dataset.studyKey = key;
      node.dataset.course = course;
      const box = document.createElement('details');
      box.innerHTML = `<summary><b>Revision status</b><span class="study-sep"> · </span><span class="study-state"></span></summary><div class="study-controls"><select aria-label="Revision status">${states.map(x => `<option value="${x}">${labels[x]}</option>`).join('')}</select><textarea aria-label="Revision note" placeholder="Revision note: what to focus on…"></textarea></div>${refs[key] ? `<details class="study-source"><summary>Source in course material</summary><p>${refs[key]}</p></details>` : ''}${visual[key] || ''}`;
      const select = box.querySelector('select'), note = box.querySelector('textarea');
      const pill = savePill();
      box.querySelector('.study-controls').append(pill.node);
      const apply = () => {
        const item = byKey[key] || { status: 'not-started', note: '' };
        const status = states.includes(item.status) ? item.status : 'not-started';
        select.value = status;
        note.value = item.note || '';
        paint(node, box, status);
      };
      const sync = () => {
        byKey[key] = { status: select.value, note: note.value };
        paint(node, box, select.value);
        writeLocal(course, key, select.value, note.value);
        renderProfile();
        pill.track(saveRemote(course, key, select.value, note.value).then(result => {
          source = result === 'account' ? 'account' : 'device';
          renderProfile();
          return result;
        }));
      };
      const notes = debounce(sync);
      select.onchange = () => { notes.flush(); sync(); };
      note.oninput = notes.schedule;
      note.onchange = notes.flush;
      node.append(box);
      rows.push(apply);
    });
    const profile = document.createElement('section');
    profile.className = 'study-profile';
    // What the tracked items are, in plain words: unit rows, answers, or priority topics.
    const noun = config.noun || (String(config.keys[0] || '').startsWith('pyq-unit-') ? 'units' : targets[0]?.closest?.('.answer') ? 'answers' : 'topics');
    profile.setAttribute('aria-label', 'Your revision');
    profile.innerHTML = `<p class="study-line"><span data-study-source></span> · <span id="study-summary"></span></p><button class="study-sync" type="button" hidden>Log in to sync</button><div class="study-progress" aria-hidden="true"><i></i></div>`;
    profile.querySelector('.study-sync').onclick = () => { const a = auth(); if (a?.openAuthDialog) a.openAuthDialog('signin'); else document.querySelector('.site-account')?.click(); };
    // The build reserves a slot of the panel's height under the header (scripts/build-site.mjs), so
    // mounting it moves nothing. Without one, it goes under the header as before.
    const slot = document.querySelector('[data-study-slot]');
    if (slot && !slot.firstElementChild) slot.append(profile);
    else { const head = document.querySelector('body > header.site-header'); if (head) head.after(profile); else document.body.insertBefore(profile, document.body.firstChild); }
    function renderProfile() {
      const user = currentUser();
      profile.querySelector('[data-study-source]').textContent = whereSaved(source, !!user);
      profile.querySelector('.study-sync').hidden = !!user;
      const all = [...new Set(config.keys)];
      const items = all.map(k => byKey[k] || { status: 'not-started' });
      const active = items.filter(x => x.status !== 'ignored');
      const done = active.filter(x => x.status === 'done').length;
      const total = active.length;
      const pct = total ? Math.round(done / total * 100) : 100;
      profile.querySelector('#study-summary').textContent = `${done} of ${total} ${noun} revised`;
      profile.querySelector('i').style.width = `${pct}%`;
    }
    const refresh = () => { rows.forEach(apply => apply()); renderProfile(); };
    refresh();
    onUserChange(async () => {
      const result = await loadProgress(course);
      byKey = result.byKey; source = result.source;
      refresh();
    });
    if (course === 'm005') setTimeout(addM005Visuals, 0);
  };

  window.initFlashcardProgress = config => {
    addStyle();
    const { course, mount } = config;
    if (!mount) return;
    let currentIndex = 0, byKey = readLocal(course);
    const keyFor = index => typeof index === 'number' ? `flash-${index + 1}` : `flash-${index}`;
    const widget = document.createElement('div');
    widget.className = 'study-flashcard-progress';
    widget.innerHTML = `<div class="study-controls"><select aria-label="Revision status">${states.map(x => `<option value="${x}">${labels[x]}</option>`).join('')}</select><textarea aria-label="Revision note" placeholder="Revision note: what to focus on…"></textarea></div><p class="study-source" data-flash-source></p>`;
    mount.after(widget);
    const select = widget.querySelector('select'), note = widget.querySelector('textarea'), sourceEl = widget.querySelector('[data-flash-source]');
    const pill = savePill();
    widget.querySelector('.study-controls').append(pill.node);
    const showSource = source => { sourceEl.textContent = `Progress ${sourceNote(source, !!currentUser())}`; };
    const paint = () => {
      const item = byKey[keyFor(currentIndex)] || { status: 'not-started', note: '' };
      select.value = states.includes(item.status) ? item.status : 'not-started';
      note.value = item.note || '';
    };
    const sync = () => {
      const key = keyFor(currentIndex);
      byKey[key] = { status: select.value, note: note.value };
      writeLocal(course, key, select.value, note.value);
      pill.track(saveRemote(course, key, select.value, note.value).then(result => {
        showSource(result === 'account' ? 'account' : 'device');
        return result;
      }));
    };
    const notes = debounce(sync);
    select.onchange = () => { notes.flush(); sync(); };
    note.oninput = notes.schedule;
    note.onchange = notes.flush;
    paint();
    showSource('device');
    window.MapcFlashcardProgress = {
      // A note typed for the previous card is saved to that card before the index moves.
      notifyIndex(i) { notes.flush(); if (i !== currentIndex) pill.clear(); currentIndex = i; paint(); },
      // Used by the shared flashcard bar (common-chrome.js) for Forgot / Recalled. Saves on this
      // device synchronously, so the bar's counts are right on the next line; the sync runs on.
      setStatus(status) {
        if (!states.includes(status)) return;
        notes.flush();
        select.value = status;
        sync();
      },
      course,
      statusCounts() {
        const rows = Object.entries(byKey).filter(([key]) => key.startsWith('flash-')).map(([, row]) => row.status);
        return { done: rows.filter(x => x === 'done').length, active: rows.filter(x => x === 'in-progress' || x === 'revise').length };
      },
    };
    // Decks render their first card before this runs; redraw once so the
    // first card reports its real key instead of the default index.
    const redraw = config.redraw || (typeof window.renderCard === 'function' ? window.renderCard : typeof window.draw === 'function' ? window.draw : null);
    try { redraw?.(); } catch {}
    onUserChange(async () => {
      const result = await loadProgress(course);
      byKey = result.byKey;
      paint();
      showSource(result.source);
    });
  };

  // PYQ Analysis revision items per course (the homepage revision checklist): key prefix and count.
  // MPC-004/005/006 key their #priority-table rows pyq-<n>; the unit-table PYQ pages
  // (scripts/build_pyq_analysis.py) key their unit rows pyq-unit-<n>. Keep the counts in sync
  // with those row counts. Only keys of the current scheme are counted, so older keys saved by
  // a previous version of a page never inflate the total.
  const PYQ_TOPICS = { m001: ['pyq-unit-', 16], m003: ['pyq-unit-', 16], m004: ['pyq-', 12], m005: ['pyq-', 21], m006: ['pyq-', 17] };
  const isPyqKey = (course, key) => {
    const [prefix, total] = PYQ_TOPICS[course] || [];
    const n = prefix && key.startsWith(prefix) ? Number(key.slice(prefix.length)) : NaN;
    return Number.isInteger(n) && n >= 1 && n <= total;
  };

  window.initHomeProgress = () => {
    const nodes = [...document.querySelectorAll('[data-progress]')];
    if (!nodes.length) return;
    const paint = (byCourse, source) => {
      nodes.forEach(node => {
        const course = node.dataset.progress;
        const total = PYQ_TOPICS[course]?.[1];
        const topics = Object.entries(byCourse[course] || {}).filter(([key]) => isPyqKey(course, key)).map(([, row]) => row);
        const ignored = topics.filter(row => row.status === 'ignored').length;
        const done = topics.filter(row => row.status === 'done').length;
        const tracked = Object.values(byCourse[course] || {}).filter(row => row.status && row.status !== 'not-started' && row.status !== 'ignored');
        // Show the bar only once there is progress; an empty card stays clean.
        node.hidden = total ? !done : !tracked.length;
        if (node.hidden) { node.innerHTML = ''; return; }
        if (!total) {
          const completed = tracked.filter(row => row.status === 'done').length;
          const percent = Math.round(completed / tracked.length * 100);
          node.innerHTML = `<span>${completed}/${tracked.length} tracked items complete${source === 'account' ? '' : ' · on this device'}</span><i aria-hidden="true"><b style="width:${percent}%"></b></i>`;
          return;
        }
        const denom = Math.max(total - ignored, 0) || total;
        const percent = denom ? Math.round(done / denom * 100) : 0;
        const where = source === 'account' ? '' : ' · on this device';
        node.innerHTML = `<span>${done}/${denom} priority topics revised${where}</span><i aria-hidden="true"><b style="width:${percent}%"></b></i>`;
      });
    };
    const localByCourse = () => readLocalAll();
    paint(localByCourse(), 'device');
    onUserChange(async () => {
      const user = currentUser();
      if (!user || !remoteOK()) { paint(localByCourse(), 'device'); return; }
      try {
        const byCourse = localByCourse();
        (await fetchRemote(user.id)).forEach(row => { (byCourse[row.course] ||= {})[row.item_key] = row; });
        paint(byCourse, 'account');
      } catch (err) {
        console.warn('[study-progress] account progress unavailable; showing this device', err);
        paint(localByCourse(), 'device');
      }
    });
  };

  // This file loads with `defer`, after the page's inline scripts. Pages queue
  // their init calls with (window.mapcInit = window.mapcInit || []).push(fn);
  // they run here, in order, before later deferred scripts such as common-chrome.js.
  const run = fn => {
    try { fn(); } catch (err) { if (window.reportError) reportError(err); else setTimeout(() => { throw err; }); }
  };
  const queued = Array.isArray(window.mapcInit) ? window.mapcInit : [];
  window.mapcInit = { push: (...fns) => fns.forEach(run) };
  queued.forEach(run);
})();
