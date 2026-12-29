(() => {
  'use strict';
  const data = window.ASSIGNMENTS;
  const course = document.getElementById('assignment-course');
  const session = document.getElementById('assignment-session');
  const results = document.getElementById('assignment-results');
  const count = document.getElementById('assignment-count');
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  if (!data) { count.textContent = 'The booklet list could not load. Use the official assignment index below.'; return; }
  const courses = [...new Map(data.items.map(item => [item.code,item.title]))];
  courses.forEach(([code,title]) => course.add(new Option(`${code} · ${title}`,code)));
  const address = new URL(location.href);
  const requestedCourse = address.searchParams.get('course');
  const requestedSession = address.searchParams.get('session');
  if (courses.some(([code]) => code === requestedCourse)) course.value = requestedCourse;
  if (requestedSession) session.value = ['2026-27','2025-26','other'].includes(requestedSession) ? requestedSession : 'other';

  // "Next step" panel (markup and unit lists: scripts/crawlable.mjs renderAssignmentNextSteps, filled by the build).
  // Reads this device's progress store (mapc-progress-local-v2, written by unit-progress.js on unit pages) and never
  // writes it: for the chosen course, or with no course chosen the course with the most recent unit marked done, it
  // links to the first unit not yet marked done and to that unit's "Mark unit done" control (#unit-progress).
  const panel = document.querySelector('[data-asg-next]');
  const focus = panel && panel.querySelector('[data-asg-next-focus]');
  const all = panel && panel.querySelector('[data-asg-next-all]');
  let nextCourses = [];
  try { nextCourses = JSON.parse(panel.querySelector('[data-asg-next-data]').textContent); } catch { nextCourses = []; }
  const readProgress = () => {
    try { const d = JSON.parse(localStorage.getItem('mapc-progress-local-v2') || '{}'); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch { return {}; }
  };
  const unitKey = ([block, unit]) => `unit-block-${block}-unit-${unit}`;
  const unitHref = (c, u) => `${c.base}block-${u[0]}-unit-${u[1]}.html`;
  // { done, total, next (first unit not marked done, or null), latest (time of the newest unit marked done) }
  const courseState = (c, store) => {
    const rows = store[c.key] && typeof store[c.key] === 'object' ? store[c.key] : {};
    let done = 0, latest = -1, next = null;
    for (const u of c.units) {
      const row = rows[unitKey(u)];
      if (row && row.status === 'done') { done++; latest = Math.max(latest, Date.parse(row.updated_at || '') || 0); }
      else if (!next) next = u;
    }
    return { done, total: c.units.length, next, latest };
  };
  const arrow = '<span aria-hidden="true"> →</span>';
  // MPC-001…006 restart unit numbers in each block, so a unit is always named with its block.
  const unitName = u => `Block ${u[0]} Unit ${u[1]}`;
  // Next step on each booklet card, for its own course: the first unit not marked done and its "Mark unit done".
  function drawCardNext(states) {
    for (const box of results.querySelectorAll('[data-card-next]')) {
      const c = nextCourses.find(x => x.code === box.dataset.cardNext), s = c && states.get(c.code);
      if (!s) { box.hidden = true; continue; }
      let html = `<p class="asg-card-next-label">Next step${s.done ? ` · ${s.done} of ${s.total} units done on this device` : ''}</p>`;
      if (s.next) {
        const title = s.next[2], unit = unitName(s.next), href = unitHref(c, s.next);
        html += `<a class="asg-card-next-notes" href="${esc(href)}" aria-label="${esc(`Read ${c.code} ${unit} notes: ${title}`)}">Read ${unit} notes${arrow}</a>`
          + `<a class="asg-card-next-save" href="${esc(href)}#unit-progress" aria-label="${esc(`Go to Mark unit done for ${c.code} ${unit}`)}">Mark ${unit} done${arrow}</a>`;
      } else {
        html += `<a class="asg-card-next-notes" href="/my-progress.html" aria-label="${esc(`All ${c.code} units marked done: open My progress`)}">My progress${arrow}</a>`;
      }
      box.innerHTML = html;
      box.hidden = false;
    }
  }
  function drawNext() {
    if (!panel || !nextCourses.length) return;
    const store = readProgress();
    const states = new Map(nextCourses.map(c => [c.code, courseState(c, store)]));
    drawCardNext(states);
    // Course list (no course chosen): each link goes to that course's next unit not marked done.
    for (const li of panel.querySelectorAll('[data-asg-next-course]')) {
      const c = nextCourses.find(x => x.code === li.dataset.asgNextCourse), s = c && states.get(c.code), a = li.querySelector('a');
      if (!s || !a) continue;
      const u = s.next || c.units[0];
      a.href = unitHref(c, u);
      a.setAttribute('aria-label', `${c.code} ${unitName(u)} notes: ${u[2]}${s.done ? ` (${s.done} of ${s.total} units marked done)` : ''}`);
      a.querySelector('.asg-next-unit').textContent = s.done ? (s.next ? `${unitName(u)} notes · ${s.done}/${s.total} done` : `All ${s.total} units done`) : `${unitName(u)} notes`;
    }
    let chosen = nextCourses.find(c => c.code === course.value);
    let resumed = false;
    if (!chosen) {
      const started = nextCourses.filter(c => states.get(c.code).done).sort((a, b) => states.get(b.code).latest - states.get(a.code).latest);
      chosen = started[0];
      resumed = !!chosen;
    }
    all.hidden = !!course.value && !!chosen;
    if (!chosen) { focus.hidden = true; focus.replaceChildren(); return; }
    const s = states.get(chosen.code);
    let html = `<p class="asg-next-heading">${resumed ? 'Continue' : 'Next for'} <strong>${esc(chosen.code)}</strong> · ${esc(chosen.title)}</p>`;
    if (s.done) html += `<p class="asg-next-meta">You have marked ${s.done} of ${s.total} units done on this device.</p>`;
    if (s.next) {
      const title = s.next[2], unit = unitName(s.next), href = unitHref(chosen, s.next);
      html += `<p class="asg-next-links"><a class="asg-next-primary" href="${esc(href)}" aria-label="${esc(`Read ${chosen.code} ${unit} notes: ${title}`)}">Read ${unit} notes: ${esc(title)}${arrow}</a>`
        + `<a class="asg-next-save" href="${esc(href)}#unit-progress" aria-label="${esc(`Go to Mark unit done for ${chosen.code} ${unit}`)}">Mark ${unit} done${arrow}</a></p>`;
    } else {
      html += `<p class="asg-next-links"><a class="asg-next-primary" href="/my-progress.html">My progress${arrow}</a></p>`;
    }
    focus.innerHTML = html;
    focus.hidden = false;
  }

  function draw(updateAddress = false) {
    const items = data.items.filter(item => (!course.value || item.code === course.value) && (!session.value || item.session === session.value));
    count.textContent = `${items.length} verified booklet${items.length === 1 ? '' : 's'} · English · MAPC`;
    results.innerHTML = items.map(item => `<article class="resource-card"><p class="eyebrow">${esc(item.code)} · ${esc(item.session)}</p><h3>${esc(item.title)}</h3><p><strong>${esc(item.sessionLabel)}</strong><br>${item.pages} PDF pages · course questions start at PDF page ${item.questionPage}</p><div class="asg-card-next" data-card-next="${esc(item.code)}" hidden></div><a href="${esc(item.guide)}">Open planning guide →</a><a href="${esc(item.path)}#page=${item.questionPage}" target="_blank" rel="noopener">Open questions →</a><a href="${esc(item.path)}" download>Download complete booklet ↓</a><a href="${esc(item.source)}" target="_blank" rel="noopener">Official source ↗</a><a href="${esc(item.dashboard)}">Study this course →</a></article>`).join('');
    document.getElementById('assignment-empty').hidden = items.length > 0;
    try { drawNext(); } catch {}
    if (updateAddress) {
      const next = new URL(location.href);
      for (const [key,value] of [['course',course.value],['session',session.value]]) value ? next.searchParams.set(key,value) : next.searchParams.delete(key);
      history.replaceState(null,'',next);
    }
  }
  course.addEventListener('change',() => draw(true));
  session.addEventListener('change',() => draw(true));
  // Progress from another tab, an account merge (account-sync.js) or a back/forward cache restore.
  const redrawNext = () => { try { drawNext(); } catch {} };
  addEventListener('storage', event => { if (event.key === 'mapc-progress-local-v2' || event.key === null) redrawNext(); });
  addEventListener('mapc-sync', redrawNext);
  addEventListener('pageshow', event => { if (event.persisted) redrawNext(); });
  draw();
})();
