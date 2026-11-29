(() => {
  const root = document.documentElement;
  const store = window.localStorage;
  const pagePath = decodeURIComponent(location.pathname);
  const embedded = new URLSearchParams(location.search).get('embedded') === '1';
  const courses = (window.IGNOU_COURSES || []).map(item => [item.code, item.key, decodeURIComponent(item.path)]);
  const findCourse = text => courses.find(([code,,path]) => String(text).includes(path.split('/')[0]) || String(text).toLowerCase().replace(/[^a-z0-9]/g,'').includes(code.toLowerCase().replace(/[^a-z0-9]/g,'')));
  const course = findCourse(pagePath) || findCourse(document.body.dataset.course || '');
  try {
    const saved = store.getItem('ignou-theme');
    if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  } catch {}

  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = '<a class="site-brand" href="/index.html">IGNOU Study Library</a><button class="site-menu-toggle" type="button" aria-expanded="false" aria-controls="site-menu">Menu</button><div class="site-menu" id="site-menu"><nav class="site-nav" aria-label="Main navigation"><a href="/index.html">Library</a><a href="/coursework.html">Coursework</a><a href="/assignments.html">Assignments</a><a href="/practical-work.html">Practical work</a></nav><button class="theme-toggle" type="button" aria-label="Switch colour theme">Dark theme</button><button class="site-account" type="button">Log in</button></div>';
  const menuToggle = header.querySelector('.site-menu-toggle');
  const menu = header.querySelector('.site-menu');
  menuToggle.addEventListener('click', () => { const open = menuToggle.getAttribute('aria-expanded') !== 'true'; menuToggle.setAttribute('aria-expanded', String(open)); menu.hidden = !open; });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') { menuToggle.setAttribute('aria-expanded','false'); menu.hidden = true; menuToggle.focus(); } });
  menu.hidden = matchMedia('(max-width: 640px)').matches;
  matchMedia('(max-width: 640px)').addEventListener?.('change', event => { if (!event.matches) { menu.hidden = false; menuToggle.setAttribute('aria-expanded','false'); } else menu.hidden = menuToggle.getAttribute('aria-expanded') !== 'true'; });
  const account = header.querySelector('.site-account');
  account.addEventListener('click', () => { const auth = window.MapcAuth; if (auth?.getUser()) auth.signOut(); else auth?.openAuthDialog('signin'); });
  window.MapcAuth?.whenReady(user => { account.textContent = user ? 'Log out' : 'Log in'; account.setAttribute('aria-label', user ? 'Log out of study profile' : 'Optional login to sync progress'); });
  const theme = header.querySelector('.theme-toggle');
  const paintTheme = () => { const dark = root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); theme.textContent = dark ? 'Light theme' : 'Dark theme'; theme.setAttribute('aria-pressed', String(dark)); };
  theme.addEventListener('click', () => { const dark = root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); root.dataset.theme = dark ? 'light' : 'dark'; try { store.setItem('ignou-theme', root.dataset.theme); } catch {} document.querySelectorAll('iframe').forEach(frame=>{try{frame.contentDocument.documentElement.dataset.theme=root.dataset.theme}catch{}}); paintTheme(); });
  paintTheme();

  if (document.body.classList.contains('course-dashboard')) {
    const bar = document.querySelector('.topbar');
    if (bar) document.body.prepend(header);
    const desk = document.querySelector('.desk-shell');
    if (desk) { const footer=document.createElement('footer'); footer.className='site-footer'; footer.innerHTML='<p>IGNOU Study Library · Study material and progress tools are open to everyone.</p>'; desk.append(footer); }
  } else {
    if (!embedded) document.body.prepend(header);
    const contentTarget = document.querySelector('main,[role="main"]');
    if (contentTarget && !contentTarget.id) contentTarget.id = 'content';
    if (contentTarget && !contentTarget.hasAttribute('tabindex')) contentTarget.tabIndex = -1;
    const oldSkip = document.querySelector('.skip-link,.dashboard-skip');
    if (oldSkip) { oldSkip.classList.add('site-skip'); oldSkip.href ||= '#content'; }
    else { const skip = document.createElement('a'); skip.className = 'site-skip'; skip.href = '#content'; skip.textContent = 'Skip to content'; document.body.prepend(skip); }
    if (!embedded) { const footer = document.createElement('footer'); footer.className = 'site-footer'; footer.innerHTML = '<p>IGNOU Study Library · Study material and progress tools are open to everyone.</p>'; document.body.append(footer); }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link && course) { try { store.setItem('ignou-last-course', JSON.stringify({ key:course[1], href:link.href, title:document.title, time:Date.now() })); } catch {} }
    if (link && !course) {
      const target = courses.find(([, , path]) => decodeURIComponent(link.href).includes(path));
      if (target) { try { store.setItem('ignou-last-course', JSON.stringify({ key:target[1], href:link.href, title:link.textContent.trim() || target[0], time:Date.now() })); } catch {} }
    }
  });

  if (course) { try { store.setItem('ignou-last-page', JSON.stringify({ key: course[1], href: location.href, title: document.title, time: Date.now() })); } catch {} }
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
        resume.innerHTML = `<div><strong>Continue where you left off</strong><p>${lastPage?.title || card?.querySelector('h2')?.textContent || ''}</p></div><a href="${resumeHref}">Continue studying</a>`;
        main.prepend(resume);
      } else {
        const start = document.createElement('p'); start.className = 'start-with-course'; start.textContent = 'Start with a course below'; main.prepend(start);
      }
    }
  }

  const flashPage = /flashcard/i.test(location.pathname) || document.querySelector('#flashcard,#cardFront,.card-container');
  if (flashPage && !document.querySelector('.flashcard-study-tools')) {
    const mount = document.querySelector('.nav-row,.nav,.navigation') || document.querySelector('#flashcard')?.parentElement;
    if (mount) {
      document.body.classList.add('has-flashcard-controls');
      document.querySelector('main,.main')?.classList.add('flashcard-main');
      const tool = document.createElement('section'); tool.className = 'flashcard-study-tools'; tool.setAttribute('aria-label','Flashcard progress');
      tool.innerHTML = '<span class="flash-stats" aria-live="polite"></span><button type="button" data-flash-prev>Previous</button><button type="button" data-flash-reveal>Reveal answer</button><button type="button" data-flash-next>Next</button><button type="button" data-flash-state="revise">Forgot</button><button type="button" data-flash-state="done">Recalled</button>';
      const lastControl = document.querySelector('.kbd-hints') || mount;
      lastControl.after(tool);
      const code = course?.[1] || 'm003';
      const current = () => Math.max(1, Number(document.querySelector('#currentNum')?.textContent || '1'));
      const paintStats = () => {
        let data={}; try { data=JSON.parse(store.getItem('mapc-progress-local-v2')||'{}'); } catch {}
        const items=Object.entries(data[code]||{}).filter(([key])=>key.startsWith('flash-'));
        const mastered=items.filter(([,v])=>v.status==='done').length, active=items.filter(([,v])=>v.status==='revise'||v.status==='in-progress').length;
        tool.querySelector('.flash-stats').textContent=`Mastered ${mastered} · In progress ${active} · Not started ${Math.max(0,Number(document.querySelector('#totalNum')?.textContent||'0')-mastered-active)}`;
      };
      tool.addEventListener('click', async event => {
        if (event.target.closest('[data-flash-prev]')) { findControl(/prev/i)?.click(); return; }
        if (event.target.closest('[data-flash-next]')) { findControl(/next/i)?.click(); return; }
        if (event.target.closest('[data-flash-reveal]')) { const card = document.querySelector('#flashcard,#card'); card?.click(); return; }
        const button=event.target.closest('[data-flash-state]'); if(!button) return;
        const index=current(), status=button.dataset.flashState;
        if(window.MapcProgressStore?.save) await window.MapcProgressStore.save(code,`flash-${index}`,status,'');
        else { try { const data=JSON.parse(store.getItem('mapc-progress-local-v2')||'{}'); (data[code] ||= {})[`flash-${index}`]={status,note:'',updated_at:new Date().toISOString()}; store.setItem('mapc-progress-local-v2',JSON.stringify(data)); } catch {} }
        button.setAttribute('aria-pressed','true'); paintStats();
        setTimeout(()=>button.setAttribute('aria-pressed','false'),500);
      });
      function findControl(pattern) { return [...document.querySelectorAll('.nav-row button,.nav button,.navigation button,#prevButton,#nextButton,#prev,#next')].find(button => pattern.test(button.textContent)); }
      document.querySelector('.nav-row,.nav,.navigation')?.classList.add('flashcard-original-nav');
      document.addEventListener('click',event=>{ if(event.target.closest('.nav-row,.nav,.navigation,[onclick*="nextCard"],[onclick*="prevCard"]')) setTimeout(paintStats,40); });
      paintStats();
    }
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
