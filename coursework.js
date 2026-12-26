(() => {
  'use strict';
  // Mirrors usage.js: before a client-side redirect, store first-touch attribution in the tab session
  // (igknow-utm-v1) and apply ?internal=, so the dashboard's own ?view= redirect cannot lose them.
  // Skipped under Do Not Track, Global Privacy Control or the local opt-out.
  function persistLandingAttribution(params) {
    try {
      const dnt = [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack].some(v => ['1', 'yes'].includes(String(v ?? '').toLowerCase()));
      if (dnt || navigator.globalPrivacyControl === true || localStorage.getItem('igknow-usage-optout') === '1') return;
      const internal = params.get('internal');
      if (internal === '1') localStorage.setItem('igknow-internal', '1');
      else if (internal === '0') localStorage.removeItem('igknow-internal');
      if (sessionStorage.getItem('igknow-utm-v1') !== null) return;
      const tag = k => { const v = (params.get(k) || '').trim(); return v ? v.slice(0, 60) : null; };
      let referrer_host = null;
      try {
        const host = document.referrer ? new URL(document.referrer).hostname.toLowerCase().slice(0, 60) : '';
        if (host && host !== String(location.hostname || '').toLowerCase() && host !== 'igknow.com' && host !== 'www.igknow.com') referrer_host = host;
      } catch {}
      sessionStorage.setItem('igknow-utm-v1', JSON.stringify({ ref: tag('ref'), utm_source: tag('utm_source'), utm_medium: tag('utm_medium'), utm_campaign: tag('utm_campaign'), referrer_host, referrer_sent: false }));
    } catch {}
  }
  const data = window.COURSEWORK;
  const main = document.getElementById('content');
  if (!data) { main.textContent = 'The coursework catalogue could not load. Reload this page or return to the study library.'; return; }
  const params = new URLSearchParams(location.search);
  if (params.get('embedded') === '1' && window.self !== window.top) document.body.classList.add('embedded');
  const course = data.courses.find(c => c.code === params.get('course'));
  const modes = [['desk','Study Desk'],['mindmap','Mind Map'],['flashcards','Flashcards'],['themes','Themes'],['sheets','Cheat Sheets'],['analysis','Analysis'],['answers','Answers']];
  const view = modes.some(([id]) => id === params.get('view')) ? params.get('view') : 'desk';
  if (course && params.get('embedded') !== '1') {
    const dashboard = new URL(course.dashboard, location.href);
    const route = {desk:'units', sheets:'cheatsheets', analysis:'analysis', answers:'answers'}[view] || view;
    dashboard.searchParams.set('view', route);
    const fixed = new Set(['course', 'view', ...dashboard.searchParams.keys()]);
    params.forEach((val, k) => { if (!fixed.has(k)) dashboard.searchParams.append(k, val); });
    dashboard.hash=location.hash;
    persistLandingAttribution(params);
    location.replace(dashboard.href);
    return;
  }
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const url = (code, mode='desk', hash='') => `coursework.html?course=${encodeURIComponent(code)}&view=${mode}${hash ? '#' + hash : ''}`;
  const picker = document.getElementById('course-picker');
  data.courses.forEach(c => picker.add(new Option(`${c.code} · ${c.title}`, c.code)));
  picker.value = course?.code || '';
  picker.addEventListener('change', () => { location.href = picker.value ? url(picker.value) : 'coursework.html'; });
  const source = u => `<a href="${esc(u.source)}" target="_blank" rel="noopener">Prescribed Block ${u.block}, Unit ${u.unit} · PDF page ${u.page}${course.blocks.find(b=>b.number===u.block)?.bytes>10*1024*1024?` · large scan (${Math.round(course.blocks.find(b=>b.number===u.block).bytes/1024/1024)} MB)`:''}</a>`;
  const terms = u => `<div class="terms">${(u.terms || []).map(t => `<span>${esc(t)}</span>`).join('')}</div>`;
  const answer = u => `<ol>${u.points.map(p => `<li>${esc(p)}</li>`).join('')}</ol><p class="example"><strong>Apply it.</strong> ${esc(u.example)}</p><p class="caution"><strong>Common mistake.</strong> ${esc(u.pitfall)}</p>${terms(u)}`;
  // Unit-notes pages live next to the course dashboard: <course folder>/units/block-B-unit-U.html (as in scripts/crawlable.mjs).
  const unitHref = (c, block, unit) => `${c.dashboard.slice(0, c.dashboard.lastIndexOf('/'))}/units/block-${block}-unit-${unit}.html`;
  // First step on the catalogue: Block 1, Unit 1 notes (only if the course lists that unit), where "Mark unit done" lives.
  const firstUnit = c => c.units.find(u => u.block === 1 && u.unit === 1);
  const header = (title, intro) => `<p class="eyebrow">${esc(course.code)} · Year ${course.year}</p><h1>${esc(title)}</h1><p class="intro">${intro}</p>`;

  function overview() {
    main.innerHTML = `<p class="eyebrow">IGNOU MAPC · Coursework map</p><h1>Every block.<br>A place to start.</h1><p class="intro">The six core theory courses, Industrial &amp; Organisational specialisation and Applied Positive Psychology elective, organised by prescribed unit. Open the original material, practise an explanation, then check the gaps below.</p><p class="intro">This map covers the MAPC programme only. For BA Psychology Honours and MA English, see the <a href="ba-psychology/">BAPCH</a> and <a href="ma-english/">MEG</a> programme pages.</p>
      <div class="stats"><span><strong>${data.courses.length}</strong>theory courses</span><span><strong>${data.courses.reduce((n,c)=>n+c.blocks.length,0)}</strong>prescribed blocks</span><span><strong>${data.courses.reduce((n,c)=>n+c.units.length,0)}</strong>source-linked units</span></div>
      <p class="intro">A listed source is available to read; it does not mean you have completed the course. New practice frameworks cover ${data.courses.reduce((n,c)=>n+c.units.filter(u=>u.points).length,0)} units. Existing study tools are preserved for the other core courses.</p>
      ${(() => { const c = data.courses.find(x => x.code === 'MPC-001'); return c && firstUnit(c) ? `<p class="first-step"><span>New here?</span> <a href="${esc(unitHref(c, 1, 1))}">Start with ${esc(c.code)}, Unit 1<span aria-hidden="true"> →</span></a></p>` : ''; })()}
      <div class="course-grid">${data.courses.map(c => `<article class="course-tile"><span class="code">YEAR ${c.year} / ${c.code}</span><h2>${esc(c.title)}</h2><p>${c.blocks.length} blocks · ${c.units.length} units · ${c.sheets.length} revision sheets</p><div><span class="tag">Prescribed reading available</span><span class="tag">${c.units[0].points ? 'New practice frameworks' : 'Existing study package'}</span></div>${firstUnit(c) ? `<a class="start-unit" href="${esc(unitHref(c, 1, 1))}" aria-label="Start with Unit 1 of ${esc(c.code)}">Start with Unit 1<span aria-hidden="true"> →</span></a>` : ''}<a href="${c.dashboard}">Open study desk →</a><a href="${url(c.code)}">Browse prescribed units</a></article>`).join('')}</div>
      <section class="pending"><h2>Coverage and remaining work</h2><ul><li><strong>Assignments:</strong> <a href="assignments.html">20 official booklets, course/session filters and a blank plan available</a>. Choose the session printed on your applicable booklet and check current submission notices.</li><li><strong>MPCL-007:</strong> <a href="practical-work.html#mpcl007">Handbook and preparation guide available</a>; study-centre arrangements and supervised work remain learner requirements.</li><li><strong>MPCE-034 and MPCE-035:</strong> <a href="practical-work.html">Handbooks and blank preparation templates available</a>. Centre arrangements, attendance and supervised work remain to be completed.</li><li><strong>MPCE-046:</strong> Applied Positive Psychology has a complete prescribed-reading index and original revision tools. <a href="positive-psychology.html">Open its study desk</a> for five blocks, 17 units and verified 2025 paper maps. Learners registered for the project can use <a href="practical-work.html#mpce036">MPCE-036 preparation</a>.</li><li><strong>Past papers:</strong> MPC-001 and MPC-002 have every official paper found from December 2011 to June 2026 mapped (26 and 25 papers; some sessions could not be found), with unit counts on their PYQ analysis pages. MPCE-031, MPCE-032 and MPCE-033 have December 2023 and June 2025 topic maps; MPCE-046 has June and December 2025 maps. Multi-year counts for those courses remain pending.</li></ul><p><a href="https://www.ignou.ac.in/schools/programme/MAPC" target="_blank" rel="noopener">Official programme structure</a> · <a href="coursework/COURSEWORK_AUDIT.md">Detailed content audit</a></p></section>
      <section><h2>Prepare the practical work</h2><p class="intro">Find the official handbooks, organise supervisor discussions and print blank practical and internship planning sheets. A separate project reference remains available for learners registered for that route.</p><a class="back-link" href="practical-work.html">Open practical and project preparation →</a></section>`;
  }

  function paperPractice() {
    const practice=course.paperPractice;
    if(!practice)return '';
    return `<section id="paper-practice" class="paper-practice"><p class="eyebrow">${esc(practice.session)} · Question-specific revision</p><h2>Plan each answer.</h2><p class="intro">${esc(practice.description)}</p><p><a href="${esc(practice.url)}" target="_blank" rel="noopener">Read the official ${esc(practice.session)} paper ↗</a></p>${practice.items.map(item=>`<article class="paper-answer" id="paper-${practice.id}-q${item.number}"><p class="code">Question ${item.number} · ${esc(item.parts)}</p><h3>${esc(item.title)}</h3><details><summary>Show answer plan for question ${item.number}</summary><ol>${item.steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol><p class="example"><strong>Example to develop.</strong> ${esc(item.example)}</p><p class="caution"><strong>Check your answer.</strong> ${esc(item.check)}</p><p class="source-line">${item.units.map(id=>source(course.units.find(u=>u.id===id))).join(' · ')}</p></details></article>`).join('')}</section>`;
  }

  function renderUnits(answers=false) {
    main.innerHTML = header(answers ? 'Build the answer.' : course.title,
      answers ? 'Original practice frameworks mapped to the prescribed units. These are structured revision notes to expand in your own words, not full-length model answers or a claim that every topic appeared in an exam.' : `Read each unit in context, then test your explanation. <a href="${course.dashboard}">Return to the study desk</a>.`) +
      (course.paperPractice && answers ? `<p class="pending"><a href="#paper-practice">Open all 12 ${esc(course.paperPractice.session)} answer plans ↓</a></p>` : '') +
      (course.existingAnswers && answers ? `<div class="pending"><p>This course already has a fuller answer package. <a href="${course.existingAnswers}">Open its existing answer bank →</a></p></div>` : '') +
      `<div class="toolbar"><label>Search units<input type="search" id="unit-search" placeholder="Try a concept, theorist or unit title"></label><label>Block<select id="block-filter"><option value="all">All blocks</option>${course.blocks.map(b=>`<option value="${b.number}">Block ${b.number}</option>`).join('')}</select></label><span class="result-count" id="result-count" aria-live="polite"></span></div>
      <div id="units">${course.units.map(u => `<article class="unit" id="${u.id}" data-block="${u.block}"><div class="unit-heading"><span class="code">B${u.block} / U${u.unit}</span><h2>${esc(u.title)}</h2></div><p class="source-line">${source(u)} · <a class="unit-notes-link" href="${esc(unitHref(course, u.block, u.unit))}">Unit notes →</a></p>${u.points ? `<details${answers ? ' open' : ''}><summary>${esc(u.question)}</summary>${answer(u)}<p class="answer-plan"><strong>Practise at different lengths:</strong> for a short note, define the concept and give a distinction or example; for a medium answer, explain the mechanism and apply it; for an extended answer, compare evidence or alternatives and discuss limitations. Follow the question's actual marks and word limit.</p></details>` : `<p class="source-only">Read the full unit using the source link above. The <a href="${course.dashboard}">existing course package</a> provides the flashcards, themes and answer material.</p>`}</article>`).join('')}</div><p class="empty" id="unit-empty" hidden>No matching units. Try another term or select all blocks.</p>` + (answers ? paperPractice() : '');
    const filter = () => {
      const q = document.getElementById('unit-search').value.trim().toLowerCase();
      const block = document.getElementById('block-filter').value;
      let count = 0;
      document.querySelectorAll('.unit').forEach(el => {
        el.hidden = !((block === 'all' || el.dataset.block === block) && el.textContent.toLowerCase().includes(q));
        if (!el.hidden) count++;
      });
      document.getElementById('result-count').textContent = `${count} of ${course.units.length} units`;
      document.getElementById('unit-empty').hidden = count > 0;
    };
    document.getElementById('unit-search').addEventListener('input', filter);
    document.getElementById('block-filter').addEventListener('change', filter);
    filter();
    const revealUnit = () => { const target=document.getElementById(location.hash.slice(1));if(target?.matches('.unit,.paper-answer,#paper-practice')){target.querySelector('details')?.setAttribute('open','');requestAnimationFrame(()=>target.scrollIntoView());} };
    window.addEventListener('hashchange',revealUnit);revealUnit();
  }

  function flashcards() {
    if (course.existingFlashcards) {
      main.innerHTML = header('Recall, then check.', 'Use the existing course deck for the full flashcard experience.') + `<div class="resource-card"><h2>Course flashcards</h2><p>The original deck and its topic filters, shuffle and study controls are preserved.</p><a href="${course.existingFlashcards}">Open ${course.code} flashcards →</a></div><a class="back-link" href="${url(course.code,'answers')}">Practise unit explanations</a>`;
      return;
    }
    const cards = course.units.flatMap(u => [
      {unit:u, kind:'Explain', question:u.question, response:answer(u)},
      {unit:u, kind:'Apply', question:`Apply ${u.title.toLowerCase()} to ${course.code === 'MPCE-046' ? 'an everyday or research' : 'a workplace'} example. What distinction or mistake should you watch for?`, response:`<p class="example">${esc(u.example)}</p><p><strong>Check your reasoning.</strong> ${esc(u.pitfall)}</p>${terms(u)}`}
    ]);
    main.classList.add('flashcard-page');
    let deck = cards.slice(), index = 0, revealed = false;
    main.innerHTML = header(course.code === 'MPCE-046' ? 'Recall the idea. Test the distinction.' : 'Recall the idea. Use it at work.', `${cards.length} cards covering every prescribed unit: one explanation and one application per unit. Practice depth labels describe the task, not predicted exam marks or frequency.`) +
      `<div class="flash-shell"><div class="toolbar"><label>Topic block<select id="flash-filter"><option value="all">All blocks</option>${course.blocks.map(b=>`<option value="${b.number}">Block ${b.number}</option>`).join('')}</select></label><button id="shuffle">Shuffle</button><button id="reset">Reset order</button></div><div class="flash-meta"><span id="card-count" aria-live="polite"></span><span id="card-meta"></span></div><progress id="deck-progress" max="${cards.length}" value="1" aria-label="Position in deck"></progress><article class="flashcard" id="practice-card" tabindex="0" role="button" aria-label="Flip flashcard" aria-expanded="false"><p class="face-label" id="face-label">Question</p><h2 id="card-question"></h2><div id="card-answer" hidden></div><p class="flip-hint" id="flip-hint">Click card or press Space to reveal</p></article><div class="flash-actions"><button id="previous">← Previous</button><button id="reveal" class="primary" aria-expanded="false" aria-controls="card-answer">Show answer</button><button id="next">Next →</button></div><p class="keyboard-help">Arrow keys: previous / next · Space: flip · S: shuffle. Filtering or resetting returns to the first card.</p><p id="card-source" class="source-line"></p></div>`;
    const draw = () => {
      const c = deck[index]; revealed = false;
      document.getElementById('card-question').textContent = c.question;
      document.getElementById('practice-card').classList.remove('is-revealed');
      document.getElementById('practice-card').setAttribute('aria-expanded','false');
      document.getElementById('face-label').textContent='Question';
      document.getElementById('flip-hint').textContent='Click card or press Space to reveal';
      document.getElementById('card-answer').innerHTML = c.response;
      document.getElementById('card-answer').hidden = true;
      document.getElementById('card-count').textContent = `Card ${index+1} of ${deck.length}`;
      document.getElementById('card-meta').textContent = `B${c.unit.block} / U${c.unit.unit} · ${c.kind}`;
      document.getElementById('card-source').innerHTML = source(c.unit);
      const progress = document.getElementById('deck-progress'); progress.max = deck.length; progress.value = index+1;
      document.getElementById('previous').disabled = index===0;
      document.getElementById('next').disabled = index===deck.length-1;
      document.getElementById('reveal').textContent = 'Show answer';
      document.getElementById('reveal').setAttribute('aria-expanded','false');
      window.MapcFlashcardProgress?.notifyIndex(cards.indexOf(c));
    };
    const flip = () => { revealed=!revealed; document.getElementById('card-answer').hidden=!revealed; const b=document.getElementById('reveal'); b.textContent=revealed?'Hide answer':'Show answer'; b.setAttribute('aria-expanded',String(revealed)); const card=document.getElementById('practice-card');card.classList.toggle('is-revealed',revealed);card.setAttribute('aria-expanded',String(revealed));document.getElementById('face-label').textContent=revealed?'Answer':'Question';document.getElementById('flip-hint').textContent=revealed?'Click card or press Space to return':'Click card or press Space to reveal'; };
    const move = direction => { const next=index+direction; if(next>=0 && next<deck.length){index=next;draw();} };
    const reset = () => { const block=document.getElementById('flash-filter').value; deck=cards.filter(c=>block==='all'||String(c.unit.block)===block);index=0;draw(); };
    document.getElementById('flash-filter').addEventListener('change',reset);
    document.getElementById('reset').addEventListener('click',reset);
    const shuffle = ()=>{for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}index=0;draw();};
    document.getElementById('shuffle').addEventListener('click',shuffle);
    document.getElementById('reveal').addEventListener('click',flip);
    document.getElementById('practice-card').addEventListener('click',e=>{if(!e.target.closest('a,button'))flip();});
    document.getElementById('practice-card').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();flip();}});
    document.getElementById('previous').addEventListener('click',()=>move(-1));
    document.getElementById('next').addEventListener('click',()=>move(1));
    document.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select,textarea,[contenteditable]'))return;if(e.key.toLowerCase()==='s'){e.preventDefault();shuffle();}if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}if(e.key==='ArrowRight'){e.preventDefault();move(1);}if(e.code==='Space'&&!e.target.closest('button,a')){e.preventDefault();flip();}});
    // Shared per-card status + note (study-progress.js); keyed by position in the full deck.
    const progressKey = (window.IGNOU_COURSES || []).find(x => x.code === course.code)?.key;
    if (progressKey) window.initFlashcardProgress?.({course:progressKey, mount:document.getElementById('practice-card')});
    draw();
  }

  function themes() {
    main.innerHTML = header('See how the units connect.', 'Follow the prescribed block order. Each route leads back to the complete source; the reading sequence is not a ranking of exam importance.') + (course.existingThemes ? `<p><a href="${course.existingThemes}">Open the existing themes and timeline →</a></p>` : '') + course.blocks.map(b=>`<section class="block-map"><h2>Block ${b.number}</h2><ol>${course.units.filter(u=>u.block===b.number).map(u=>`<li><a href="${url(course.code,'desk',u.id)}">${esc(u.title)}</a>${u.points?`<p class="intro">${esc(u.points[0])}</p>`:''}</li>`).join('')}</ol><a href="${b.source}" target="_blank" rel="noopener">Read the prescribed block · ${b.pages} pages</a></section>`).join('');
  }

  function mindmap() {
    main.innerHTML = header('See the course at a glance.', 'Follow each prescribed block to its units. Select a unit to read its source and revision framework.') +
      `<div class="course-map"><div class="map-root"><span>${esc(course.code)}</span><h2>${esc(course.title)}</h2></div><div class="map-branches">${course.blocks.map(b=>`<section class="map-branch"><h2>Block ${b.number}</h2><p>${b.pages} prescribed pages</p><div>${course.units.filter(u=>u.block===b.number).map(u=>`<a href="${url(course.code,'desk',u.id)}"><span>Unit ${u.unit}</span>${esc(u.title)}</a>`).join('')}</div><a class="map-source" href="${b.source}" target="_blank" rel="noopener">Read original block ↗</a></section>`).join('')}</div></div>`;
  }

  function sheets() {
    main.innerHTML = header('A shorter revision pass.', 'Print a block sheet, explain its key distinctions without looking, then return to the source for details. Revision sheets supplement the complete prescribed material.') + `<div class="resource-grid">${course.sheets.map(s=>`<article class="resource-card"><p class="eyebrow">Block ${s.block}</p><h2>${esc(s.title)}</h2><a href="${s.path}">Open printable sheet →</a><a href="${course.blocks.find(b=>b.number===s.block).source}" target="_blank" rel="noopener">Read the original block</a></article>`).join('')}</div>`;
  }

  function analysis() {
    if (!course.papers?.length && !course.existingAnalysis) {
      main.innerHTML = header('Past-paper analysis.', 'No verified paper is included for this course yet.') + `<a href="${url(course.code,'answers')}">Practise the unit explanations →</a>`;
      return;
    }
    if (!course.papers?.length) {
      main.innerHTML = header('Past-paper analysis.', course.code === 'MPC-006' ? 'The Statistics analysis now traces its topic counts to 322 numbered questions in 28 paper sections, with explicit counting rules and PDF references.' : 'This course already has an analysis page. Its historical counts have not been independently re-audited in this coursework update.') + `<div class="resource-card"><h2>Existing exam analysis</h2><a href="${course.existingAnalysis}">Open ${course.code} analysis →</a></div>`;
      return;
    }
    main.innerHTML = header('Read the paper. Trace the topic.', `${course.papers.length} verified sessions. Select a paper to see its question topics and relevant prescribed reading.`) +
      `<div class="toolbar"><label>Exam session<select id="paper-session">${course.papers.map(p=>`<option value="${p.id}">${esc(p.session)}</option>`).join('')}</select></label></div><div class="pending"><strong>Evidence boundary:</strong> these are selected papers, not a complete archive or an exam prediction. The table paraphrases topics; consult the original for every subpart. A topic absent from these papers remains part of the syllabus.</div><div id="paper-content"></div>`;
    const picker = document.getElementById('paper-session');
    if (course.papers.some(p=>p.id===params.get('session'))) picker.value=params.get('session');
    const draw = () => {
      const p=course.papers.find(p=>p.id===picker.value);
      document.getElementById('paper-content').innerHTML = `<h2>${esc(p.session)}</h2><p><a href="${esc(p.url)}" target="_blank" rel="noopener">Open official ${course.code} paper · ${p.pages} pages →</a>${p.localPath?` · <a href="${esc(p.localPath)}" target="_blank" rel="noopener">Open included PDF →</a>`:""}</p><div class="stats"><span><strong>${esc(p.duration)}</strong>duration</span><span><strong>${p.maximumMarks}</strong>maximum marks</span>${p.format?`<span><strong>${esc(p.format)}</strong>older format</span>`:'<span><strong>3</strong>compulsory sections</span>'}</div><p class="intro">${esc(p.instructions || 'In this paper: choose two 10-mark answers (about 450 words each), four 6-mark answers (about 250 words each), and two 3-mark notes (about 100 words each). Follow the actual paper’s instructions.')}</p><div class="table-wrap"><table><caption>Question topics · ${esc(p.session)}</caption><thead><tr><th scope="col">Question</th><th scope="col">Marks</th><th scope="col">Topic</th><th scope="col">Reading / practice</th></tr></thead><tbody>${p.topics.map(([n,t,id])=>`<tr><td>${n}</td><td>${p.questionMarks?.[n-1] ?? (n<=4?10:n<=9?6:3)}</td><td>${esc(t)}</td><td>${id?`<a href="${url(course.code,'answers',id)}">${id.replace('b','Block ').replace('u',' · Unit ')} →</a>`:'Reading match pending; use the original question.'}${course.paperPractice?.id===p.id?`<br><a href="${url(course.code,'answers',`paper-${p.id}-q${n}`)}">Question ${n} answer plan →</a>`:''}</td></tr>`).join('')}</tbody></table></div><p class="intro">Reading links are starting points: some questions span several units. Practice frameworks do not supply full answers to all subparts. Unconfirmed reading matches are explicitly marked pending.</p>`;
    };
    picker.addEventListener('change',()=>{const address=new URL(location.href);address.searchParams.set('session',picker.value);history.replaceState(null,'',address);if(window.self!==window.top)window.parent.postMessage({type:'mapc-paper-session',course:course.code,session:picker.value},location.origin);draw();if(document.body.classList.contains('embedded')) document.querySelectorAll('#paper-content a:not([target])').forEach(a=>a.target='_top');});
    draw();
  }

  if (!course) { overview(); return; }
  document.title = `${course.code} · ${modes.find(([id])=>id===view)[1]} · MAPC Coursework`;
  const nav=document.getElementById('study-modes'); nav.hidden=false;
  nav.innerHTML=modes.map(([id,label])=>`<a href="${url(course.code,id)}"${id===view?' aria-current="page"':''}>${label}</a>`).join('');
  ({desk:()=>renderUnits(),answers:()=>renderUnits(true),flashcards,themes,mindmap,sheets,analysis}[view])();
  // Leaving an embedded study panel must not nest another dashboard inside it.
  if (document.body.classList.contains('embedded')) {
    document.querySelectorAll('a:not([target]):not([href^="#"])').forEach(a => {
      if (!a.getAttribute('href').startsWith('#')) a.target = '_top';
    });
  }
})();
