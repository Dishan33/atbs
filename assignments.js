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
  function draw(updateAddress = false) {
    const items = data.items.filter(item => (!course.value || item.code === course.value) && (!session.value || item.session === session.value));
    count.textContent = `${items.length} verified booklet${items.length === 1 ? '' : 's'} · English · MAPC`;
    results.innerHTML = items.map(item => `<article class="resource-card"><p class="eyebrow">${esc(item.code)} · ${esc(item.session)}</p><h3>${esc(item.title)}</h3><p><strong>${esc(item.sessionLabel)}</strong><br>${item.pages} PDF pages · course questions start at PDF page ${item.questionPage}</p><a href="${esc(item.guide)}">Open planning guide →</a><a href="${esc(item.path)}#page=${item.questionPage}" target="_blank" rel="noopener">Open questions →</a><a href="${esc(item.path)}" download>Download complete booklet ↓</a><a href="${esc(item.source)}" target="_blank" rel="noopener">Official source ↗</a><a href="${esc(item.dashboard)}">Study this course →</a></article>`).join('');
    document.getElementById('assignment-empty').hidden = items.length > 0;
    if (updateAddress) {
      const next = new URL(location.href);
      for (const [key,value] of [['course',course.value],['session',session.value]]) value ? next.searchParams.set(key,value) : next.searchParams.delete(key);
      history.replaceState(null,'',next);
    }
  }
  course.addEventListener('change',() => draw(true));
  session.addEventListener('change',() => draw(true));
  draw();
})();
