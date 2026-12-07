(() => {
  const root = document.documentElement;
  const store = window.localStorage;
  const pagePath = decodeURIComponent(location.pathname);
  const embedded = new URLSearchParams(location.search).get('embedded') === '1';
  const courses = (window.IGNOU_COURSES || []).map(item => [item.code, item.key, decodeURIComponent(item.path)]);
  const findCourse = text => courses.find(([code,,path]) => String(text).includes(path.split('/')[0]) || String(text).toLowerCase().replace(/[^a-z0-9]/g,'').includes(code.toLowerCase().replace(/[^a-z0-9]/g,'')));
  const queryCourse = new URLSearchParams(location.search).get('course') || '';
  const course = findCourse(pagePath) || findCourse(document.body.dataset.course || '') || (queryCourse && findCourse(queryCourse));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  try {
    const saved = store.getItem('ignou-theme');
    if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  } catch {}

  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = '<a class="site-brand" href="/">IGNOU Study Library</a><button class="site-menu-toggle" type="button" aria-expanded="false" aria-controls="site-menu">Menu</button><div class="site-menu" id="site-menu"><nav class="site-nav" aria-label="Main navigation"><a href="/mapc/">MAPC courses</a><a href="/coursework.html">Coursework</a><a href="/assignments.html">Assignments</a><a href="/practical-work.html">Practical work</a></nav><button class="theme-toggle" type="button" aria-label="Switch colour theme">Dark theme</button><button class="site-account" type="button">Log in</button></div>';
  const menuToggle = header.querySelector('.site-menu-toggle');
  const menu = header.querySelector('.site-menu');
  // Programmes (course-registry.js): MAPC courses have dashboards (IGNOU_COURSES); structure-only
  // programmes (BAPCH, MAEG) live in their own folder and list their course pages.
  const programmes = window.IGNOU_PROGRAMMES || [];
  const currentProgramme = programmes.find(p => p.folder && pagePath.startsWith(`/${p.folder}/`)) || null;
  // Coursework, assignments and practical work cover MAPC only: leave them out of BAPCH/MEG pages.
  if (currentProgramme) header.querySelectorAll('.site-nav a[href="/coursework.html"],.site-nav a[href="/assignments.html"],.site-nav a[href="/practical-work.html"]').forEach(link => link.remove());
  // Course switcher: a disclosure listing the programmes, then the current programme's courses.
  const registry = window.IGNOU_COURSES || [];
  let closeCourses = () => {};
  if (registry.length) {
    const wrap = document.createElement('div');
    wrap.className = 'site-courses';
    const here = decodeURIComponent(location.pathname);
    const programmeItems = programmes.map(p => {
      const current = currentProgramme ? p.code === currentProgramme.code : !p.folder;
      const home = `/${p.home}`;
      return `<li><a href="${esc(home)}"${current && (here === home || here === `${home}index.html`) ? ' aria-current="page"' : ''}>${esc(p.name)}</a></li>`;
    }).join('');
    const listed = currentProgramme ? (currentProgramme.courses || []) : registry;
    const courseItems = listed.map(item => `<li><a href="/${esc(item.path)}"${(currentProgramme ? here === decodeURIComponent(`/${item.path}`) : course && course[0] === item.code) ? ' aria-current="page"' : ''}><span class="site-courses-code">${esc(item.code)}</span> ${esc(item.name)}</a></li>`).join('');
    const courseLabel = `${(currentProgramme || programmes.find(p => !p.folder))?.name || 'Programme'} courses`;
    wrap.innerHTML = `<button class="site-courses-toggle" type="button" aria-expanded="false" aria-controls="site-courses-menu">Courses</button><div class="site-courses-menu" id="site-courses-menu" hidden>${programmes.length > 1 ? `<p class="site-courses-heading" id="site-courses-programmes">Programmes</p><ul aria-labelledby="site-courses-programmes">${programmeItems}</ul><p class="site-courses-heading" id="site-courses-list">${esc(courseLabel)}</p>` : ''}<ul${programmes.length > 1 ? ' aria-labelledby="site-courses-list"' : ''}>${courseItems}</ul></div>`;
    header.querySelector('.site-brand').after(wrap);
    const coursesToggle = wrap.querySelector('.site-courses-toggle');
    const coursesMenu = wrap.querySelector('.site-courses-menu');
    closeCourses = (focus = false) => { if (coursesToggle.getAttribute('aria-expanded') !== 'true') return; coursesToggle.setAttribute('aria-expanded', 'false'); coursesMenu.hidden = true; if (focus) coursesToggle.focus(); };
    coursesToggle.addEventListener('click', () => {
      const open = coursesToggle.getAttribute('aria-expanded') !== 'true';
      coursesToggle.setAttribute('aria-expanded', String(open)); coursesMenu.hidden = !open;
      if (open && menuToggle.getAttribute('aria-expanded') === 'true') { menuToggle.setAttribute('aria-expanded', 'false'); menu.hidden = true; }
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && coursesToggle.getAttribute('aria-expanded') === 'true') { event.stopImmediatePropagation(); closeCourses(true); } });
    document.addEventListener('click', event => { if (!wrap.contains(event.target)) closeCourses(); });
    wrap.addEventListener('focusout', event => { if (event.relatedTarget && !wrap.contains(event.relatedTarget)) closeCourses(); });
  }
  setupSearch(header, menuToggle, [...registry, ...programmes.flatMap(p => p.courses || [])], esc);
  menuToggle.addEventListener('click', () => { const open = menuToggle.getAttribute('aria-expanded') !== 'true'; menuToggle.setAttribute('aria-expanded', String(open)); menu.hidden = !open; if (open) closeCourses(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') { menuToggle.setAttribute('aria-expanded','false'); menu.hidden = true; menuToggle.focus(); } });
  menu.hidden = matchMedia('(max-width: 640px)').matches;
  matchMedia('(max-width: 640px)').addEventListener?.('change', event => { if (!event.matches) { menu.hidden = false; menuToggle.setAttribute('aria-expanded','false'); } else menu.hidden = menuToggle.getAttribute('aria-expanded') !== 'true'; });
  const account = header.querySelector('.site-account');
  account.addEventListener('click', () => { const auth = window.MapcAuth; if (auth?.getUser()) auth.signOut(); else auth?.openAuthDialog('signin'); });
  const paintAccount = user => { account.textContent = user ? 'Log out' : 'Log in'; account.setAttribute('aria-label', user ? 'Log out of study profile' : 'Optional login to sync progress'); };
  window.MapcAuth?.whenReady(paintAccount);
  window.MapcAuth?.onChange?.(() => { if (window.MapcAuth.isReady()) paintAccount(window.MapcAuth.getUser()); });
  const theme = header.querySelector('.theme-toggle');
  const paintTheme = () => { const dark = root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); theme.textContent = dark ? 'Light theme' : 'Dark theme'; theme.setAttribute('aria-pressed', String(dark)); };
  theme.addEventListener('click', () => { const dark = root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); root.dataset.theme = dark ? 'light' : 'dark'; try { store.setItem('ignou-theme', root.dataset.theme); } catch {} document.querySelectorAll('iframe').forEach(frame=>{try{frame.contentDocument.documentElement.dataset.theme=root.dataset.theme}catch{}}); paintTheme(); });
  paintTheme();

  // The build puts a skip link first in <body>; keep it first and make its target focusable.
  let skip = document.querySelector('body > .skip-link') || document.querySelector('.skip-link,.dashboard-skip');
  if (!skip) {
    const target = document.querySelector('main,[role="main"]');
    if (target && !target.id) target.id = 'main';
    skip = document.createElement('a'); skip.className = 'skip-link'; skip.href = target ? `#${target.id}` : '#'; skip.textContent = 'Skip to content';
  }
  skip.classList.add('skip-link');
  document.body.prepend(skip);
  const skipTarget = (() => { try { return document.querySelector(decodeURIComponent(skip.getAttribute('href') || '')); } catch { return null; } })();
  if (skipTarget && !skipTarget.hasAttribute('tabindex')) skipTarget.tabIndex = -1;
  // The build writes a static footer (data-site-footer) into every page so the
  // disclaimer is in the HTML; reuse it rather than rendering a second one.
  const footerHtml = '<p>IGNOU Study Library · Independent study aid. Not affiliated with IGNOU.</p><nav class="site-programmes" aria-label="Programmes"><a href="/mapc/">MA Psychology (MAPC)</a><a href="/ba-psychology/">BA Psychology Honours (BAPCH)</a><a href="/ma-english/">MA English (MEG)</a></nav><nav class="site-legal" aria-label="Legal"><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/refunds.html">Refunds</a></nav>';
  const siteFooter = () => {
    let footer = document.querySelector('footer[data-site-footer]');
    if (!footer) { footer = document.createElement('footer'); footer.className = 'site-footer'; footer.dataset.siteFooter = ''; footer.innerHTML = footerHtml; }
    return footer;
  };
  if (document.body.classList.contains('course-dashboard')) {
    if (document.querySelector('.topbar')) skip.after(header);
    const desk = document.querySelector('.desk-shell');
    if (desk) desk.append(siteFooter());
  } else {
    if (!embedded) skip.after(header);
    if (!embedded) document.body.append(siteFooter());
    else document.querySelector('footer[data-site-footer]')?.remove();
  }

  // Page titles end in " | <site name>" (scripts/seo.mjs); drop that suffix for display/storage.
  // The site name comes from the page's og:site_name, so nothing is hardcoded here.
  const siteName = document.querySelector('meta[property="og:site_name"]')?.content?.trim() || '';
  const pageTitle = title => {
    const t = String(title || '').trim();
    if (siteName && t.endsWith(` | ${siteName}`)) return t.slice(0, -(siteName.length + 3)).trim();
    return t;
  };

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link && course) { try { store.setItem('ignou-last-course', JSON.stringify({ key:course[1], href:link.href, title:pageTitle(document.title), time:Date.now() })); } catch {} }
    if (link && !course) {
      const target = courses.find(([, , path]) => decodeURIComponent(link.href).includes(path));
      if (target) { try { store.setItem('ignou-last-course', JSON.stringify({ key:target[1], href:link.href, title:link.textContent.trim() || target[0], time:Date.now() })); } catch {} }
    }
  });

  // Embedded panels are recorded by their parent dashboard instead.
  if (course && !embedded) { try { store.setItem('ignou-last-page', JSON.stringify({ key: course[1], href: location.href, title: pageTitle(document.title), time: Date.now() })); } catch {} }
  // "Continue where you left off" tracks MAPC courses, so it belongs on the MAPC course list
  // (/mapc/, body.home-page) only: not on the BAPCH/MEG hubs (body.programme-hub) and not on
  // the landing page at / (body.landing-page), which has no course cards.
  if (document.body.classList.contains('home-page') && !document.body.classList.contains('programme-hub')) {
    const main = document.querySelector('main');
    const registryCards = [...document.querySelectorAll('.course[href]')];
    if (main && registryCards.length) {
      const raw = (() => { try { return JSON.parse(store.getItem('mapc-progress-local-v2') || '{}'); } catch { return {}; } })();
      let last = null; try { last = JSON.parse(store.getItem('ignou-last-course') || 'null'); } catch {}
      if (!last?.key) {
        const latest = Object.entries(raw).map(([key, values]) => [key, Math.max(0,...Object.values(values || {}).map(row => Date.parse(row.updated_at || '') || 0))]).sort((a,b) => b[1]-a[1])[0];
        if (latest?.[1]) { const card = registryCards.find(node => node.querySelector('[data-progress]')?.dataset.progress === latest[0]); if (card) last = {key:latest[0],href:card.href,title:card.querySelector('h3,h2')?.textContent || document.title}; }
      }
      let lastPage = null; try { lastPage = JSON.parse(store.getItem('ignou-last-page') || 'null'); } catch {}
      const card = registryCards.find(node => node.querySelector('[data-progress]')?.dataset.progress === (lastPage?.key || last?.key));
      if (lastPage || last?.key) {
        const resume = document.createElement('section'); resume.className = 'continue-card'; resume.id = 'continue-reading';
        const resumeHref = lastPage?.href || card?.href;
        if (resumeHref) {
          resume.innerHTML = `<div><strong>Continue where you left off</strong><p>${esc(pageTitle(lastPage?.title) || card?.querySelector('h3,h2')?.textContent || '')}</p></div><a href="${esc(resumeHref)}">Continue studying</a>`;
          const firstGroup = main.querySelector('.label'); if (firstGroup) firstGroup.before(resume); else main.prepend(resume);
        }
      }
    }
  }

  // Shared flashcard bar: stats + Previous / Reveal / Next / Forgot / Recalled.
  // Works with every deck style (MPC-001/2/3/6 .nav-row decks, MPC-004/5 .nav decks,
  // and the generated coursework.js decks), mounting late if the deck renders after us.
  const isFlashPage = () => /flashcard/i.test(location.pathname) || !!document.querySelector('#flashcard,#cardFront,.card-container,#practice-card');
  const flashPage = isFlashPage();
  function mountFlashcardBar() {
    if (document.querySelector('.flashcard-study-tools')) return true;
    const cardEl = document.querySelector('#practice-card,#flashcard,#card');
    if (!cardEl) return false;
    const pick = (selectors, pattern) => document.querySelector(selectors) || [...document.querySelectorAll('.nav-row button,.nav button,.navigation button,.flash-actions button')].find(button => pattern.test(button.textContent));
    const prevBtn = () => pick('#previous,#prevButton,#prev', /prev/i);
    const nextBtn = () => pick('#next,#nextButton', /next/i);
    const revealBtn = () => document.querySelector('#reveal');
    const code = course?.[1] || '';
    const deckSize = () => {
      try { if (typeof cards !== 'undefined' && Array.isArray(cards)) return cards.length; } catch {}
      const total = Number(document.querySelector('#totalNum')?.textContent || 0);
      if (total) return total;
      const match = (document.querySelector('#card-count,#count')?.textContent || '').match(/of\s+(\d+)/i);
      return match ? Number(match[1]) : 0;
    };
    document.body.classList.add('has-flashcard-controls');
    document.querySelector('main,.main')?.classList.add('flashcard-main');
    // Hide only the page's own Previous / Reveal / Next buttons (the bar replaces them);
    // extra deck controls such as Shuffle and Reset stay visible.
    [prevBtn(), nextBtn(), revealBtn()].filter(Boolean).forEach(button => button.classList.add('flash-dup'));
    const originalNav = prevBtn()?.parentElement;
    if (originalNav) originalNav.classList.add(originalNav.querySelectorAll('button:not(.flash-dup)').length ? 'flashcard-nav-extras' : 'flashcard-original-nav');
    const tool = document.createElement('section');
    tool.className = 'flashcard-study-tools';
    tool.setAttribute('aria-label', 'Flashcard controls');
    tool.innerHTML = '<p class="flash-stats" aria-live="polite"></p><div class="flash-bar-row flash-bar-move"><button type="button" data-flash-prev>Previous</button><button type="button" data-flash-reveal>Reveal</button><button type="button" data-flash-next>Next</button></div><div class="flash-bar-row flash-bar-rate"><button type="button" data-flash-state="revise">Forgot</button><button type="button" data-flash-state="done">Recalled</button></div>';
    document.body.append(tool);
    const readLocalCounts = () => {
      let data = {}; try { data = JSON.parse(store.getItem('mapc-progress-local-v2') || '{}'); } catch {}
      const rows = Object.entries(data[code] || {}).filter(([key]) => key.startsWith('flash-')).map(([, v]) => v.status);
      return { done: rows.filter(x => x === 'done').length, active: rows.filter(x => x === 'revise' || x === 'in-progress').length };
    };
    const paintStats = () => {
      const counts = window.MapcFlashcardProgress?.statusCounts?.() || readLocalCounts();
      const total = deckSize();
      tool.querySelector('.flash-stats').textContent = `Mastered ${counts.done} · In progress ${counts.active}${total ? ` · Not started ${Math.max(0, total - counts.done - counts.active)}` : ''}`;
    };
    const fallbackKey = () => {
      const text = (document.querySelector('#card-question,#q,#cardFront,.card-front')?.textContent || '').trim();
      let hash = 0; for (const ch of text) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
      return `flash-q${hash.toString(36)}`;
    };
    tool.addEventListener('click', async event => {
      if (event.target.closest('[data-flash-prev]')) { prevBtn()?.click(); setTimeout(paintStats, 40); return; }
      if (event.target.closest('[data-flash-next]')) { nextBtn()?.click(); setTimeout(paintStats, 40); return; }
      if (event.target.closest('[data-flash-reveal]')) { (revealBtn() || document.querySelector('#practice-card,#flashcard,#card'))?.click(); return; }
      const button = event.target.closest('[data-flash-state]'); if (!button) return;
      const status = button.dataset.flashState;
      if (window.MapcFlashcardProgress?.setStatus) await window.MapcFlashcardProgress.setStatus(status);
      else if (code) { try { const data = JSON.parse(store.getItem('mapc-progress-local-v2') || '{}'); (data[code] ||= {})[fallbackKey()] = { status, note: '', updated_at: new Date().toISOString() }; store.setItem('mapc-progress-local-v2', JSON.stringify(data)); } catch {} }
      button.setAttribute('aria-pressed', 'true'); paintStats();
      setTimeout(() => button.setAttribute('aria-pressed', 'false'), 600);
    });
    document.addEventListener('click', event => { if (event.target.closest('.flashcard-original-nav,.nav,.filters,#filters,.toolbar,[onclick*="Card"]')) setTimeout(paintStats, 40); });
    document.addEventListener('change', event => { if (event.target.closest('.study-flashcard-progress')) setTimeout(paintStats, 40); });
    document.addEventListener('keydown', () => setTimeout(paintStats, 40));
    // Keep the page's last controls (status select, notes) clear of the fixed bar.
    const pad = () => document.documentElement.style.setProperty('--flash-bar-h', `${Math.ceil(tool.getBoundingClientRect().height)}px`);
    pad(); addEventListener('resize', pad);
    if ('ResizeObserver' in window) new ResizeObserver(pad).observe(tool);
    paintStats();
    return true;
  }
  if (flashPage && !mountFlashcardBar()) {
    const retry = () => { if (isFlashPage()) mountFlashcardBar(); };
    document.addEventListener('DOMContentLoaded', retry);
    addEventListener('load', retry);
  }

  if (!document.body.classList.contains('course-dashboard') && !document.body.classList.contains('home-page') && !document.body.classList.contains('landing-page') && !flashPage && !location.pathname.endsWith('index.html') && location.pathname !== '/') {
    const main=document.querySelector('main') || document.body;
    const progress=document.createElement('div'); progress.className='site-reading-progress'; progress.setAttribute('aria-hidden','true'); document.body.append(progress);
    const update=()=>{ const max=document.documentElement.scrollHeight-innerHeight; progress.style.transform=`scaleX(${max>0?Math.min(1,scrollY/max):1})`; };
    addEventListener('scroll',update,{passive:true}); addEventListener('resize',update); update();
    // Reading controls: compact icon row — "Aa" popover (A− / A+) and a bookmark toggle.
    // Storage keys unchanged: ignou-reader-size, ignou-bookmarks.
    const tools=document.createElement('div'); tools.className='site-reader-tools'; tools.setAttribute('role','group'); tools.setAttribute('aria-label','Reading controls');
    const pageKey=`ignou-reader:${location.pathname}`;
    let size=100; try { size=Number(store.getItem('ignou-reader-size')||100); } catch {}
    const isMarked=()=>{try{return JSON.parse(store.getItem('ignou-bookmarks')||'[]').includes(pageKey)}catch{return false}};
    const bookmarkIcon=on=>`<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="${on?'currentColor':'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>`;
    const markLabel=on=>on?'Remove bookmark':'Bookmark this page';
    tools.innerHTML=`<div class="site-textsize"><button type="button" class="site-tool site-textsize-toggle" aria-expanded="false" aria-controls="site-textsize-pop" aria-label="Text size" title="Text size"><span aria-hidden="true">Aa</span></button><div class="site-textsize-pop" id="site-textsize-pop" role="group" aria-label="Text size" hidden><button type="button" data-size="-10" aria-label="Decrease text size" title="Decrease text size">A−</button><button type="button" data-size="10" aria-label="Increase text size" title="Increase text size">A+</button></div></div><button type="button" class="site-tool site-bookmark" aria-pressed="${isMarked()}" aria-label="${markLabel(isMarked())}" title="${markLabel(isMarked())}">${bookmarkIcon(isMarked())}</button>`;
    // Course/unit templates: sit on the breadcrumb line. Elsewhere: first row of <main>.
    const crumbs=main.querySelector(':scope > .ct-crumbs');
    if (crumbs) { const bar=document.createElement('div'); bar.className='site-crumb-bar'; crumbs.before(bar); bar.append(crumbs, tools); }
    else main.prepend(tools);
    const applySize=()=>{main.style.setProperty('--reader-size',`${size}%`); main.style.fontSize=`${size}%`;}; applySize();
    const sizeToggle=tools.querySelector('.site-textsize-toggle'), sizePop=tools.querySelector('.site-textsize-pop'), sizeWrap=tools.querySelector('.site-textsize');
    const closeSize=(focus=false)=>{ if(sizeToggle.getAttribute('aria-expanded')!=='true')return; sizeToggle.setAttribute('aria-expanded','false'); sizePop.hidden=true; if(focus)sizeToggle.focus(); };
    sizeToggle.addEventListener('click',()=>{ const open=sizeToggle.getAttribute('aria-expanded')!=='true'; sizeToggle.setAttribute('aria-expanded',String(open)); sizePop.hidden=!open; if(open) sizePop.querySelector('button').focus(); });
    document.addEventListener('keydown',event=>{ if(event.key==='Escape'&&sizeToggle.getAttribute('aria-expanded')==='true'){ event.stopImmediatePropagation(); closeSize(true); } });
    document.addEventListener('click',event=>{ if(!sizeWrap.contains(event.target)) closeSize(); });
    sizeWrap.addEventListener('focusout',event=>{ if(event.relatedTarget&&!sizeWrap.contains(event.relatedTarget)) closeSize(); });
    tools.addEventListener('click',event=>{const button=event.target.closest('button');if(!button||button===sizeToggle)return;if(button.dataset.size){size=Math.max(90,Math.min(130,size+Number(button.dataset.size)));try{store.setItem('ignou-reader-size',String(size))}catch{}applySize()}else if(button.classList.contains('site-bookmark')){let items=[];try{items=JSON.parse(store.getItem('ignou-bookmarks')||'[]')}catch{}const on=!items.includes(pageKey);items=on?[...items,pageKey]:items.filter(x=>x!==pageKey);try{store.setItem('ignou-bookmarks',JSON.stringify(items))}catch{}button.setAttribute('aria-pressed',String(on));button.setAttribute('aria-label',markLabel(on));button.title=markLabel(on);button.innerHTML=bookmarkIcon(on)}});
  }

  // Site search: header button + "/" or Ctrl/Cmd+K opens a modal combobox over
  // /search-index.json (built by scripts/search-index.mjs, fetched on first open).
  function setupSearch(header, before, registry, esc) {
    if (embedded) return;
    const names = Object.fromEntries(registry.map(item => [item.code, item.name]));
    const trigger = document.createElement('button');
    trigger.type = 'button'; trigger.className = 'site-search-trigger'; trigger.setAttribute('aria-label', 'Search'); trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.innerHTML = '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="site-search-label">Search</span><kbd class="site-search-kbd" aria-hidden="true">/</kbd>';
    header.insertBefore(trigger, before);
    const dialog = document.createElement('dialog');
    dialog.className = 'site-search-dialog'; dialog.setAttribute('aria-labelledby', 'site-search-title');
    dialog.innerHTML = '<div class="site-search-panel"><div class="site-search-head"><h2 id="site-search-title" class="site-search-title">Search the library</h2><button type="button" class="site-search-close">Close</button></div><input id="site-search-input" class="site-search-input" type="search" autocomplete="off" spellcheck="false" placeholder="Search courses, units, topics" role="combobox" aria-expanded="false" aria-controls="site-search-results" aria-autocomplete="list" aria-labelledby="site-search-title"><p class="site-search-status" id="site-search-status" aria-live="polite"></p><div id="site-search-results" class="site-search-results" role="listbox" aria-label="Search results"></div></div>';
    document.body.append(dialog);
    const input = dialog.querySelector('input');
    const list = dialog.querySelector('[role="listbox"]');
    const status = dialog.querySelector('.site-search-status');
    let index = null, loading = null, options = [], active = -1;
    const load = () => loading ||= fetch('/search-index.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(data => (index = data.map(e => ({ ...e, _t: e.t.toLowerCase(), _u: `${e.u || ''} ${e.c} ${names[e.c] || ''}`.toLowerCase(), _h: (e.h || []).join(' ').toLowerCase(), _k: (e.k || []).join(' ').toLowerCase(), _s: (e.s || '').toLowerCase() })))).catch(() => { loading = null; status.textContent = 'Search is unavailable right now. Please try again.'; return null; });
    const tokens = q => q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const score = (e, terms) => {
      let total = 0;
      for (const w of terms) {
        const s = e._t.includes(w) ? 10 : e._u.includes(w) ? 6 : e._h.includes(w) ? 4 : e._k.includes(w) ? 3 : e._s.includes(w) ? 1 : 0;
        if (!s) return 0;
        total += s + (e._t.startsWith(w) ? 2 : 0);
      }
      return total;
    };
    const mark = (value, terms) => {
      const safe = esc(value);
      if (!terms.length) return safe;
      const pattern = new RegExp(`(${terms.map(t => esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|')})`, 'gi');
      return safe.replace(/(<[^>]*>|&[#\w]+;)|([^<&]+)/g, (m, tag, txt) => tag || txt.replace(pattern, '<mark>$1</mark>'));
    };
    const setActive = i => {
      options.forEach(o => o.setAttribute('aria-selected', 'false'));
      active = options.length ? (i + options.length) % options.length : -1;
      if (active < 0) { input.removeAttribute('aria-activedescendant'); return; }
      const o = options[active]; o.setAttribute('aria-selected', 'true'); input.setAttribute('aria-activedescendant', o.id); o.scrollIntoView({ block: 'nearest' });
    };
    const render = () => {
      const terms = tokens(input.value);
      list.innerHTML = ''; options = []; active = -1; input.removeAttribute('aria-activedescendant');
      if (!terms.length) { status.textContent = index ? 'Type to search course pages, units and revision tools.' : 'Loading search…'; input.setAttribute('aria-expanded', 'false'); return; }
      if (!index) { status.textContent = 'Loading search…'; return; }
      const hits = index.map(e => [score(e, terms), e]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).slice(0, 40).map(([, e]) => e);
      input.setAttribute('aria-expanded', String(!!hits.length));
      if (!hits.length) { status.textContent = `No results for “${input.value.trim()}”. Try a course code or a shorter word.`; return; }
      status.textContent = `${hits.length}${hits.length === 40 ? '+' : ''} result${hits.length === 1 ? '' : 's'}`;
      const groups = new Map();
      for (const e of hits) { if (!groups.has(e.c)) groups.set(e.c, []); groups.get(e.c).push(e); }
      let n = 0;
      list.innerHTML = [...groups].map(([code, items], g) => `<div role="group" aria-labelledby="site-search-g${g}"><p class="site-search-group" id="site-search-g${g}" role="presentation">${esc(code ? `${code}${names[code] ? ` · ${names[code]}` : ''}` : 'Library')}</p>${items.map(e => {
        const sub = [e.u, e.k?.find(k => terms.some(t => k.toLowerCase().includes(t))) || e.h?.find(h => terms.some(t => h.toLowerCase().includes(t)))].filter(Boolean).join(' · ');
        return `<a role="option" id="site-search-o${n++}" aria-selected="false" tabindex="-1" class="site-search-option" href="${esc(e.url)}"><span class="site-search-option-title">${mark(e.t, terms)}</span>${sub ? `<span class="site-search-option-meta">${mark(sub, terms)}</span>` : ''}<span class="site-search-option-desc">${mark(e.s || '', terms)}</span></a>`;
      }).join('')}</div>`).join('');
      options = [...list.querySelectorAll('[role="option"]')];
      setActive(0);
    };
    const open = () => {
      if (dialog.open) return;
      if (menuToggle.getAttribute('aria-expanded') === 'true') { menuToggle.setAttribute('aria-expanded', 'false'); menu.hidden = true; }
      closeCourses();
      dialog.showModal(); input.focus(); input.select();
      if (!index) { status.textContent = 'Loading search…'; load().then(() => dialog.open && render()); } else render();
    };
    const close = () => { if (dialog.open) dialog.close(); };
    dialog.addEventListener('close', () => trigger.focus());
    trigger.addEventListener('click', open);
    dialog.querySelector('.site-search-close').addEventListener('click', close);
    dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
    input.addEventListener('input', render);
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); if (options.length) setActive(active + (event.key === 'ArrowDown' ? 1 : -1)); }
      else if (event.key === 'Enter' && active >= 0) { event.preventDefault(); location.href = options[active].href; }
      else if (event.key === 'Escape') { event.preventDefault(); close(); }
    });
    list.addEventListener('mousemove', event => { const o = event.target.closest('[role="option"]'); if (o) setActive(options.indexOf(o)); });
    // Keep Tab inside the dialog (input <-> close button).
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const stops = [dialog.querySelector('.site-search-close'), input];
      const i = stops.indexOf(document.activeElement);
      event.preventDefault(); stops[(i + (event.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
    });
    document.addEventListener('keydown', event => {
      if (dialog.open || event.defaultPrevented) return;
      const t = event.target;
      const typing = t instanceof Element && (t.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"]'));
      if ((event.key === 'k' || event.key === 'K') && (event.metaKey || event.ctrlKey) && !event.altKey) { event.preventDefault(); open(); }
      else if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) { event.preventDefault(); open(); }
    });
  }
})();
