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
  header.innerHTML = '<a class="site-brand" href="/index.html">IGNOU Study Library</a><button class="site-menu-toggle" type="button" aria-expanded="false" aria-controls="site-menu">Menu</button><div class="site-menu" id="site-menu"><nav class="site-nav" aria-label="Main navigation"><a href="/index.html">Library</a><a href="/coursework.html">Coursework</a><a href="/assignments.html">Assignments</a><a href="/practical-work.html">Practical work</a></nav><button class="theme-toggle" type="button" aria-label="Switch colour theme">Dark theme</button><button class="site-account" type="button">Log in</button></div>';
  const menuToggle = header.querySelector('.site-menu-toggle');
  const menu = header.querySelector('.site-menu');
  // Course switcher: a disclosure listing the programme's courses from the registry.
  const registry = window.IGNOU_COURSES || [];
  let closeCourses = () => {};
  if (registry.length) {
    const wrap = document.createElement('div');
    wrap.className = 'site-courses';
    wrap.innerHTML = `<button class="site-courses-toggle" type="button" aria-expanded="false" aria-controls="site-courses-menu">Courses</button><ul class="site-courses-menu" id="site-courses-menu" hidden>${registry.map(item => `<li><a href="/${esc(item.path)}"${course && course[0] === item.code ? ' aria-current="page"' : ''}><span class="site-courses-code">${esc(item.code)}</span> ${esc(item.name)}</a></li>`).join('')}</ul>`;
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
  const footerHtml = '<p>IGNOU Study Library · Independent study aid. Not affiliated with IGNOU.</p>';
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

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link && course) { try { store.setItem('ignou-last-course', JSON.stringify({ key:course[1], href:link.href, title:document.title, time:Date.now() })); } catch {} }
    if (link && !course) {
      const target = courses.find(([, , path]) => decodeURIComponent(link.href).includes(path));
      if (target) { try { store.setItem('ignou-last-course', JSON.stringify({ key:target[1], href:link.href, title:link.textContent.trim() || target[0], time:Date.now() })); } catch {} }
    }
  });

  // Embedded panels are recorded by their parent dashboard instead.
  if (course && !embedded) { try { store.setItem('ignou-last-page', JSON.stringify({ key: course[1], href: location.href, title: document.title, time: Date.now() })); } catch {} }
  if (location.pathname.endsWith('/index.html') || location.pathname === '/') {
    const main = document.querySelector('main');
    const registryCards = [...document.querySelectorAll('.course[href]')];
    if (main && registryCards.length) {
      const raw = (() => { try { return JSON.parse(store.getItem('mapc-progress-local-v2') || '{}'); } catch { return {}; } })();
      let last = null; try { last = JSON.parse(store.getItem('ignou-last-course') || 'null'); } catch {}
      if (!last?.key) {
        const latest = Object.entries(raw).map(([key, values]) => [key, Math.max(0,...Object.values(values || {}).map(row => Date.parse(row.updated_at || '') || 0))]).sort((a,b) => b[1]-a[1])[0];
        if (latest?.[1]) { const card = registryCards.find(node => node.querySelector('[data-progress]')?.dataset.progress === latest[0]); if (card) last = {key:latest[0],href:card.href,title:card.querySelector('h2')?.textContent || document.title}; }
      }
      let lastPage = null; try { lastPage = JSON.parse(store.getItem('ignou-last-page') || 'null'); } catch {}
      const card = registryCards.find(node => node.querySelector('[data-progress]')?.dataset.progress === (lastPage?.key || last?.key));
      if (lastPage || last?.key) {
        const resume = document.createElement('section'); resume.className = 'continue-card'; resume.id = 'continue-reading';
        const resumeHref = lastPage?.href || card?.href;
        if (resumeHref) {
          resume.innerHTML = `<div><strong>Continue where you left off</strong><p>${esc(lastPage?.title || card?.querySelector('h2')?.textContent || '')}</p></div><a href="${esc(resumeHref)}">Continue studying</a>`;
          main.prepend(resume);
        }
      } else {
        const start = document.createElement('p'); start.className = 'start-with-course'; start.textContent = 'Start with a course below'; main.prepend(start);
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

  if (!document.body.classList.contains('course-dashboard') && !flashPage && !location.pathname.endsWith('index.html')) {
    const main=document.querySelector('main') || document.body;
    const progress=document.createElement('div'); progress.className='site-reading-progress'; progress.setAttribute('aria-hidden','true'); document.body.append(progress);
    const update=()=>{ const max=document.documentElement.scrollHeight-innerHeight; progress.style.transform=`scaleX(${max>0?Math.min(1,scrollY/max):1})`; };
    addEventListener('scroll',update,{passive:true}); addEventListener('resize',update); update();
    const tools=document.createElement('div'); tools.className='site-reader-tools'; tools.setAttribute('aria-label','Reading controls');
    const pageKey=`ignou-reader:${location.pathname}`;
    let size=100; try { size=Number(store.getItem('ignou-reader-size')||100); } catch {}
    const isMarked=()=>{try{return JSON.parse(store.getItem('ignou-bookmarks')||'[]').includes(pageKey)}catch{return false}};
    tools.innerHTML=`<span>Text size</span><button type="button" data-size="-10" aria-label="Decrease text size">A−</button><button type="button" data-size="10" aria-label="Increase text size">A+</button><button type="button" class="site-bookmark" aria-pressed="${isMarked()}">${isMarked()?'Bookmarked':'Bookmark this page'}</button>`;
    main.prepend(tools);
    const applySize=()=>{main.style.setProperty('--reader-size',`${size}%`); main.style.fontSize=`${size}%`;}; applySize();
    tools.addEventListener('click',event=>{const button=event.target.closest('button');if(!button)return;if(button.dataset.size){size=Math.max(90,Math.min(130,size+Number(button.dataset.size)));try{store.setItem('ignou-reader-size',String(size))}catch{}applySize()}else{let items=[];try{items=JSON.parse(store.getItem('ignou-bookmarks')||'[]')}catch{}const on=!items.includes(pageKey);items=on?[...items,pageKey]:items.filter(x=>x!==pageKey);try{store.setItem('ignou-bookmarks',JSON.stringify(items))}catch{}button.setAttribute('aria-pressed',String(on));button.textContent=on?'Bookmarked':'Bookmark this page'}});
  }
})();
