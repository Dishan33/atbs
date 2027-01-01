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

  // igknow wordmark (assets/igknow-wordmark-inline.svg; scripts/build-site.mjs checks this copy matches it).
  const LOGO = '<svg class="logo" viewBox="2.9 -77.3 309.8 93.9" aria-hidden="true" focusable="false"><g fill="currentColor"><path d="M3.9 0V-52.5H18.3V0Z"/><path d="M45.6 15.6Q36.8 15.6 31.7 14.2Q26.5 12.8 24.4 10.4Q22.2 8 22.2 4.8Q22.2 0.5 25.7 -2.2Q29.2 -4.9 36 -6V-6.6Q30.7 -6.6 27.9 -8.2Q25 -9.8 25 -12.8Q25 -15.7 27.7 -17.9Q30.3 -20.1 36.4 -20.4V-21.1Q30.7 -22.3 27.5 -26.1Q24.3 -29.8 24.3 -35.5Q24.3 -40.7 27 -44.5Q29.7 -48.2 34.7 -50.4Q39.7 -52.5 46.8 -52.5H73V-41.2L55.1 -43.5V-42.6Q63 -41.5 65.9 -38.8Q68.8 -36 68.8 -32.2Q68.8 -28.3 66.6 -25.3Q64.3 -22.3 59.6 -20.6Q54.9 -18.9 47.8 -18.9Q45.7 -18.9 43.7 -19.1Q41.6 -19.3 40 -19.7Q37.7 -18.8 36.6 -17.9Q35.5 -17 35.5 -16.2Q35.5 -15.6 36.1 -15.3Q36.6 -15 37.6 -14.9Q38.5 -14.8 39.7 -14.8H55.6Q57.6 -14.8 60.7 -14.6Q63.8 -14.3 67 -13.1Q70.1 -11.9 72.2 -9.1Q74.3 -6.3 74.3 -1.1Q74.3 4.6 71.2 8.3Q68.1 12 61.8 13.8Q55.4 15.6 45.6 15.6ZM45.4 3Q52.4 3 55.9 2.5Q59.4 1.9 60.6 0.9Q61.8 -0.1 61.8 -1.4Q61.8 -3 60.9 -3.9Q60 -4.8 58.7 -5.2Q57.3 -5.6 55.9 -5.7Q54.5 -5.8 53.5 -5.8H40.2Q36.5 -4.5 35.2 -3.4Q33.8 -2.2 33.8 -0.7Q33.8 0.9 35.2 1.7Q36.7 2.5 39.3 2.8Q41.9 3 45.4 3ZM47.1 -27Q50.9 -27 53 -29.2Q55.1 -31.4 55.1 -35.1Q55.1 -38.9 52.9 -41.2Q50.7 -43.6 46.9 -43.6Q43.2 -43.6 41 -41.2Q38.7 -38.9 38.7 -35.2Q38.7 -32.7 39.7 -30.9Q40.7 -29 42.6 -28Q44.5 -27 47.1 -27Z"/><path d="M78.5 0V-69.5H92.6V-32.3Q96.2 -33.9 99.1 -36.2Q101.9 -38.6 104 -41.4Q106 -44.2 107.2 -47.1Q108.5 -49.9 109.2 -52.5H125.6Q124.6 -48.7 122.5 -45Q120.4 -41.2 117.3 -38Q114.2 -34.7 110.2 -32.1Q106.1 -29.5 101.3 -27.8V-27Q107.5 -27.9 111.6 -27.1Q115.6 -26.2 118 -24.1Q120.3 -22 121.6 -18.9Q122.9 -15.9 123.6 -12.2L126 0H110.4L109.2 -8.6Q108.7 -12.1 107.8 -15.1Q106.8 -18 104.4 -19.8Q102 -21.5 97.2 -21.5H92.6V0Z"/><path d="M130.2 0V-28.5L130.1 -52.5H142.5L142.1 -30.3H143Q143.6 -38.3 145.7 -43.5Q147.7 -48.7 151.5 -51.3Q155.2 -53.9 161 -53.9Q169.6 -53.9 173.9 -48.1Q178.2 -42.2 178.2 -30.4V0H163.8V-28.8Q163.8 -35.1 162 -38.2Q160.1 -41.3 156 -41.3Q152.5 -41.3 149.9 -38.9Q147.4 -36.5 146 -31.3Q144.6 -26.1 144.6 -17.6V0Z"/><path d="M208.6 1.4Q201.1 1.4 195.2 -1.6Q189.4 -4.7 186.2 -10.8Q182.9 -16.9 182.9 -26.2Q182.9 -35.7 186.3 -41.8Q189.7 -47.9 195.6 -50.9Q201.4 -53.9 208.7 -53.9Q216.3 -53.9 222.1 -50.9Q227.9 -47.8 231.2 -41.7Q234.4 -35.5 234.4 -26.2Q234.4 -16.6 231 -10.5Q227.6 -4.4 221.8 -1.5Q215.9 1.4 208.6 1.4ZM208.9 -9.4Q212.4 -9.4 214.8 -11.3Q217.2 -13.2 218.5 -16.8Q219.8 -20.4 219.8 -25.4Q219.8 -30.9 218.4 -34.7Q217 -38.4 214.4 -40.5Q211.9 -42.5 208.3 -42.5Q204.9 -42.5 202.4 -40.6Q200 -38.7 198.8 -35.1Q197.5 -31.4 197.5 -26.3Q197.5 -18.4 200.5 -13.9Q203.5 -9.4 208.9 -9.4Z"/><path d="M247.4 0 234.4 -52.5H249.7L257 -12.2H257.5L265.3 -52.5H281.4L289 -12.2H289.5L297.3 -52.5H311.7L298.8 0H279.9L273.3 -37.1H272.9L266.1 0Z"/></g><rect x="1.31" y="-71.4" width="19.58" height="19.58" rx="4.31" transform="rotate(-14 11.1 -61.61)" class="logo-dot" fill="#F2A93B"/></svg>';
  const header = document.createElement('header');
  header.className = 'site-header';
  // The nav shows Coursework/Assignments from 720px and Practical work from 1080px (.nav-md/.nav-lg);
  // below those widths the Menu panel holds the same links (.menu-sm/.menu-md), plus the theme toggle.
  // The optional Google sign-in / account menu (.site-account, app-auth.js) stays in the bar at every width.
  // My progress (/my-progress.html): units done, bookmarks and where you left off, from this device (and the account when signed in).
  const navLinks = [['/coursework.html', 'Coursework', 'sm'], ['/assignments.html', 'Assignments', 'sm'], ['/practical-work.html', 'Practical work', 'md'], ['/my-progress.html', 'My progress', 'md']];
  header.innerHTML = `<a class="site-brand" href="/" aria-label="igknow home">${LOGO}</a><nav class="site-nav" aria-label="Main navigation">${navLinks.map(([href, label, size]) => `<a class="nav-${size === 'sm' ? 'md' : 'lg'}" href="${href}">${label}</a>`).join('')}</nav><button class="site-menu-toggle" type="button" aria-expanded="false" aria-controls="site-menu">Menu</button><div class="site-menu" id="site-menu">${navLinks.map(([href, label, size]) => `<a class="menu-${size}" href="${href}">${label}</a>`).join('')}<button class="theme-toggle" type="button" aria-label="Switch colour theme">Dark theme</button></div><div class="site-account"></div>`;
  header.querySelectorAll('.site-nav a,.site-menu a').forEach(link => { if (pagePath === link.getAttribute('href')) link.setAttribute('aria-current', 'page'); });
  const landing = document.body.classList.contains('landing-page');
  const menuToggle = header.querySelector('.site-menu-toggle');
  const menu = header.querySelector('.site-menu');
  // Programmes (course-registry.js): MAPC courses have dashboards (IGNOU_COURSES); structure-only
  // programmes (BAPCH, MAEG) live in their own folder and list their course pages.
  const programmes = window.IGNOU_PROGRAMMES || [];
  const currentProgramme = programmes.find(p => p.folder && pagePath.startsWith(`/${p.folder}/`)) || null;
  // Coursework, assignments and practical work cover MAPC only: leave them out of BAPCH/MEG pages.
  if (currentProgramme) header.querySelectorAll('a[href="/coursework.html"],a[href="/assignments.html"],a[href="/practical-work.html"]').forEach(link => link.remove());
  // Course switcher: a disclosure listing the programmes, then the current programme's courses.
  const registry = window.IGNOU_COURSES || [];
  let closeCourses = () => {};
  // Landing page: "Courses" jumps to its course picker (#courses) instead of opening the switcher.
  if (landing && document.getElementById('courses')) {
    header.querySelector('.site-nav').insertAdjacentHTML('afterbegin', '<a class="site-courses-link" href="#courses">Courses</a>');
  } else if (registry.length) {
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
    header.querySelector('.site-nav').prepend(wrap);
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
  menu.hidden = matchMedia('(max-width: 1079px)').matches;
  matchMedia('(max-width: 1079px)').addEventListener?.('change', event => { if (!event.matches) { menu.hidden = false; menuToggle.setAttribute('aria-expanded','false'); } else menu.hidden = menuToggle.getAttribute('aria-expanded') !== 'true'; });
  // Sign in with Google / account menu: rendered and kept up to date by app-auth.js. Without it the slot stays empty.
  const account = header.querySelector('.site-account');
  try { window.MapcAuth?.mountHeader?.(account); } catch {}
  if (!account.firstElementChild) account.remove();
  const theme = header.querySelector('.theme-toggle');
  const paintTheme = () => { const dark = root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); theme.textContent = dark ? 'Light theme' : 'Dark theme'; theme.setAttribute('aria-pressed', String(dark)); paintImages(); };
  // Light/dark screenshots (<source data-theme-dark media="(prefers-color-scheme: dark)">) follow a manual theme choice too.
  function paintImages() { const t = root.dataset.theme; document.querySelectorAll('source[data-theme-dark]').forEach(source => { source.media = t === 'dark' ? 'all' : t === 'light' ? 'not all' : '(prefers-color-scheme: dark)'; }); }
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
  const footerHtml = '<p>igknow · Independent study aid. Not affiliated with or endorsed by IGNOU.</p><nav class="site-programmes" aria-label="Programmes"><a href="/mapc/">MA Psychology (MAPC)</a><a href="/ba-psychology/">BA Psychology Honours (BAPCH)</a><a href="/ma-english/">MA English (MEG)</a></nav><nav class="site-legal" aria-label="Legal"><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/refunds.html">Refunds</a></nav>';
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
    // Every page ships a static copy of the header (data-site-header, written by the build) at the live
    // header's size, so swapping it in place moves nothing. Embedded views show no header.
    const staticHeader = document.querySelector('header[data-site-header]');
    if (!embedded) { if (staticHeader) staticHeader.replaceWith(header); else skip.after(header); }
    else staticHeader?.remove();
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
  // BAPCH course pages (/ba-psychology/bpcc-101.html, bpcc-101-pyq.html) and unit notes under
  // /ba-psychology/bpcc-101/ are recorded too (not the hub). Separate from `course`, which is MAPC-only.
  const bapchCourse = pagePath.match(/\/ba-psychology\/(bp(?:cc|ce)-1\d\d)(?:\/|\.html$|-pyq\.html$)/i);
  if (bapchCourse && !course && !embedded) { try { store.setItem('ignou-last-page', JSON.stringify({ key: bapchCourse[1].toLowerCase().replace('-', ''), href: location.href, title: pageTitle(document.title), time: Date.now() })); } catch {} }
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
    tool.addEventListener('click', event => {
      if (event.target.closest('[data-flash-prev]')) { prevBtn()?.click(); setTimeout(paintStats, 40); return; }
      if (event.target.closest('[data-flash-next]')) { nextBtn()?.click(); setTimeout(paintStats, 40); return; }
      if (event.target.closest('[data-flash-reveal]')) { (revealBtn() || document.querySelector('#practice-card,#flashcard,#card'))?.click(); return; }
      const button = event.target.closest('[data-flash-state]'); if (!button) return;
      const status = button.dataset.flashState;
      // setStatus saves on this device synchronously; the account sync finishes in the background.
      if (window.MapcFlashcardProgress?.setStatus) window.MapcFlashcardProgress.setStatus(status);
      // Fallback without study-progress.js: the event is recorded only once the rating is really stored, and the
      // card's existing note is kept (the same item can also be edited from a revision status note).
      else if (code) { let saved = false; try { const data = JSON.parse(store.getItem('mapc-progress-local-v2') || '{}'); const key = fallbackKey(); const prev = data[code]?.[key]; (data[code] ||= {})[key] = { status, note: (prev && prev.note) || '', updated_at: new Date().toISOString() }; store.setItem('mapc-progress-local-v2', JSON.stringify(data)); saved = true; } catch {} if (saved) { if (window.igkTrack) window.igkTrack('progress_save', { tool: 'flashcards', programme: 'mapc', course: code }); try { dispatchEvent(new CustomEvent('igk:action', { detail: { type: 'progress_save', tool: 'flashcards', programme: 'mapc', course: code } })); } catch {} } }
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
    // The body padding above only clears the END of the page. Mid-page, a control the student moves to (the card's
    // status select and notes box, the card itself, a card opened in the "All cards" list) could sit under the fixed
    // bar: browsers scroll a focused element into view only when it is outside the viewport, and the bar is inside it.
    // html.has-flash-bar sets scroll-padding-bottom (components.css) for browsers that honour it on focus; this
    // handler covers the rest and <details> opened near the bar. It never scrolls the element's top under the header.
    document.documentElement.classList.add('has-flash-bar');
    const clearOfBar = el => {
      const bar = tool.getBoundingClientRect();
      if (!bar.height || getComputedStyle(tool).visibility === 'hidden' || !el.isConnected) return;
      const box = el.getBoundingClientRect();
      const limit = bar.top - 12;
      if (!box.height || box.bottom <= limit || box.top >= innerHeight) return;
      const header = document.querySelector('.site-header');
      const top = header && getComputedStyle(header).position === 'sticky' ? Math.max(0, header.getBoundingClientRect().bottom) + 8 : 8;
      const by = Math.min(box.bottom - limit, box.top - top);
      if (by > 0) window.scrollBy({ top: by, behavior: 'instant' });
    };
    document.addEventListener('focusin', event => { const el = event.target; if (el instanceof Element && !tool.contains(el)) requestAnimationFrame(() => clearOfBar(el)); });
    document.addEventListener('toggle', event => { const el = event.target; if (el instanceof HTMLDetailsElement && el.open && !tool.contains(el)) requestAnimationFrame(() => clearOfBar(el)); }, true);
    // Typing a card note on a phone: the on-screen keyboard leaves little room, and some browsers keep a fixed bar
    // above the keyboard, over the notes box. Hide the bar (visibility only, so its measured height and the page
    // padding stay put) while a text field outside it has focus on touch screens.
    const TEXT_FIELD = 'textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=range]):not([type=color]):not([type=file]),[contenteditable=""],[contenteditable="true"]';
    const coarse = window.matchMedia?.('(pointer: coarse)');
    document.addEventListener('focusin', event => { const el = event.target; document.body.classList.toggle('flash-typing', !!(coarse?.matches && el instanceof Element && !tool.contains(el) && el.matches(TEXT_FIELD))); });
    document.addEventListener('focusout', event => { if (!event.relatedTarget) document.body.classList.remove('flash-typing'); });
    paintStats();
    return true;
  }
  if (flashPage && !mountFlashcardBar()) {
    const retry = () => { if (isFlashPage()) mountFlashcardBar(); };
    document.addEventListener('DOMContentLoaded', retry);
    addEventListener('load', retry);
  }

  const readerTools = !document.body.classList.contains('course-dashboard') && !document.body.classList.contains('home-page') && !document.body.classList.contains('landing-page') && !flashPage && !location.pathname.endsWith('index.html') && location.pathname !== '/';
  if (!readerTools) document.querySelector('.site-reader-ph')?.remove();
  if (readerTools) {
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
    // Course/unit templates: sit on the breadcrumb line. Elsewhere: first row of <main>. The build
    // reserves that spot with an invisible placeholder (scripts/build-site.mjs), so nothing moves.
    const placeholder=document.querySelector('.site-reader-ph');
    const crumbs=main.querySelector(':scope > .ct-crumbs');
    if (placeholder) placeholder.replaceWith(tools);
    else if (crumbs) { const bar=document.createElement('div'); bar.className='site-crumb-bar'; crumbs.before(bar); bar.append(crumbs, tools); }
    else main.prepend(tools);
    const applySize=()=>{main.style.setProperty('--reader-size',`${size}%`); main.style.fontSize=`${size}%`;}; applySize();
    const sizeToggle=tools.querySelector('.site-textsize-toggle'), sizePop=tools.querySelector('.site-textsize-pop'), sizeWrap=tools.querySelector('.site-textsize');
    const closeSize=(focus=false)=>{ if(sizeToggle.getAttribute('aria-expanded')!=='true')return; sizeToggle.setAttribute('aria-expanded','false'); sizePop.hidden=true; if(focus)sizeToggle.focus(); };
    sizeToggle.addEventListener('click',()=>{ const open=sizeToggle.getAttribute('aria-expanded')!=='true'; sizeToggle.setAttribute('aria-expanded',String(open)); sizePop.hidden=!open; if(open) sizePop.querySelector('button').focus(); });
    document.addEventListener('keydown',event=>{ if(event.key==='Escape'&&sizeToggle.getAttribute('aria-expanded')==='true'){ event.stopImmediatePropagation(); closeSize(true); } });
    document.addEventListener('click',event=>{ if(!sizeWrap.contains(event.target)) closeSize(); });
    sizeWrap.addEventListener('focusout',event=>{ if(event.relatedTarget&&!sizeWrap.contains(event.relatedTarget)) closeSize(); });
    tools.addEventListener('click',event=>{const button=event.target.closest('button');if(!button||button===sizeToggle)return;if(button.dataset.size){size=Math.max(90,Math.min(130,size+Number(button.dataset.size)));try{store.setItem('ignou-reader-size',String(size))}catch{}applySize()}else if(button.classList.contains('site-bookmark')){let items=[];try{items=JSON.parse(store.getItem('ignou-bookmarks')||'[]')}catch{}const on=!items.includes(pageKey);items=on?[...items,pageKey]:items.filter(x=>x!==pageKey);try{store.setItem('ignou-bookmarks',JSON.stringify(items))}catch{}button.setAttribute('aria-pressed',String(on));button.setAttribute('aria-label',markLabel(on));button.title=markLabel(on);button.innerHTML=bookmarkIcon(on);if(on){const prog=location.pathname.startsWith('/ba-psychology/')?'bapch':location.pathname.startsWith('/ma-english/')?'meg':'mapc';if(window.igkTrack)window.igkTrack('bookmark',{programme:prog});try{dispatchEvent(new CustomEvent('igk:action',{detail:{type:'bookmark',tool:'bookmark',programme:prog}}))}catch{}}}});
  }

  // Site search: header button + "/" or Ctrl/Cmd+K opens a modal combobox. Two tiers, so typing never
  // waits on the network (Doherty threshold): course codes and titles from the registry already in
  // memory (course-registry.js) answer synchronously on every keystroke; full-text results from
  // /search-index.json (scripts/search-index.mjs) merge in when it arrives. The index is prefetched as
  // soon as the visitor shows intent (pointer over / focus on the button, or "/" / Ctrl+K).
  function setupSearch(header, before, registry, esc) {
    if (embedded) return;
    const names = Object.fromEntries(registry.map(item => [item.code, item.name]));
    const trigger = document.createElement('button');
    trigger.type = 'button'; trigger.className = 'site-search-trigger'; trigger.setAttribute('aria-label', 'Search the library'); trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.innerHTML = '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="site-search-label">Search</span><kbd class="site-search-kbd" aria-hidden="true">/</kbd>';
    header.insertBefore(trigger, before);
    const dialog = document.createElement('dialog');
    dialog.className = 'site-search-dialog'; dialog.setAttribute('aria-labelledby', 'site-search-title');
    dialog.innerHTML = '<div class="site-search-panel"><div class="site-search-head"><h2 id="site-search-title" class="site-search-title">Search the library</h2><button type="button" class="site-search-close">Close</button></div><input id="site-search-input" class="site-search-input" type="search" autocomplete="off" spellcheck="false" placeholder="Search courses, units, topics" role="combobox" aria-expanded="false" aria-controls="site-search-results" aria-autocomplete="list" aria-labelledby="site-search-title"><p class="site-search-status" id="site-search-status" aria-live="polite"></p><div id="site-search-results" class="site-search-results" role="listbox" aria-label="Search results"></div><div class="site-search-skeleton" aria-hidden="true" hidden><span></span><span></span><span></span></div></div>';
    document.body.append(dialog);
    const input = dialog.querySelector('input');
    const list = dialog.querySelector('[role="listbox"]');
    const status = dialog.querySelector('.site-search-status');
    const skeleton = dialog.querySelector('.site-search-skeleton');
    let index = null, loading = null, failed = false, options = [], active = -1;
    const prepare = data => data.map(e => ({ ...e, _t: e.t.toLowerCase(), _u: `${e.u || ''} ${e.c} ${names[e.c] || ''}`.toLowerCase(), _h: (e.h || []).join(' ').toLowerCase(), _k: (e.k || []).join(' ').toLowerCase(), _s: (e.s || '').toLowerCase() }));
    const load = () => {
      if (loading) return loading;
      failed = false;
      return (loading = fetch('/search-index.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(data => (index = prepare(data))).catch(() => { loading = null; failed = true; return null; }));
    };
    // Tier 1: programmes and courses (MAPC, BAPCH, MEG). Codes compare without punctuation, spaces or
    // leading zeros, so "MPC 003", "mpc003", "MPC-3" and "MEG-05" all find their course.
    const canon = value => { const flat = String(value).toLowerCase().replace(/[^a-z0-9]/g, ''); const m = flat.match(/^([a-z]+)0*(\d+)$/); return m ? m[1] + m[2] : flat; };
    const programmeList = window.IGNOU_PROGRAMMES || [];
    const mapcName = programmeList.find(p => !p.folder)?.name || '';
    const local = [
      ...programmeList.map(p => ({ title: p.name, meta: 'Programme', url: `/${p.home}`, codes: [p.code, ...(String(p.name).match(/\(([A-Z]+)\)/) || []).slice(1)], hay: `${p.code} ${p.name}` })),
      ...(window.IGNOU_COURSES || []).map(c => ({ title: `${c.code} · ${c.name}`, meta: mapcName, url: `/${c.path}`, codes: [c.code], hay: `${c.code} ${c.name} ${mapcName}` })),
      ...programmeList.flatMap(p => (p.courses || []).map(c => ({ title: `${c.code} · ${c.name}`, meta: p.name, url: `/${c.path}`, codes: [c.code], hay: `${c.code} ${c.name} ${p.name}` }))),
    ].map(e => ({ ...e, _codes: e.codes.map(canon), _hay: e.hay.toLowerCase() }));
    const LOCAL_MAX = 8;
    const localHits = (query, terms) => {
      const q = canon(query);
      const scored = local.map(e => {
        if (q.length >= 2 && /^[a-z]/.test(q)) {
          if (e._codes.includes(q)) return [100, e];
          if (e._codes.some(c => c.startsWith(q))) return [60, e];
        }
        let total = 0;
        for (const w of terms) { if (!e._hay.includes(w)) return [0, e]; total += 10 + (e._hay.split(/[^\p{L}\p{N}]+/u).some(word => word.startsWith(w)) ? 5 : 0); }
        return [total, e];
      });
      // A code-shaped query ("mpc 3") that names a course gets that course, not every code holding a 3.
      const codeShaped = /^[a-z]+\d+$/.test(q) && scored.some(([s]) => s >= 60);
      return scored.filter(([s]) => (codeShaped ? s >= 60 : s)).sort((a, b) => b[0] - a[0]).slice(0, LOCAL_MAX).map(([, e]) => e);
    };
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
      const query = input.value.trim();
      const terms = tokens(query);
      list.innerHTML = ''; options = []; active = -1; input.removeAttribute('aria-activedescendant');
      skeleton.hidden = true;
      if (!terms.length) { status.textContent = 'Type a course code, like MPC 003, or a topic.'; input.setAttribute('aria-expanded', 'false'); return; }
      const quick = localHits(query, terms);
      const seen = new Set(quick.map(e => e.url));
      const hits = index ? index.map(e => [score(e, terms), e]).filter(([s, e]) => s && !seen.has(e.url)).sort((a, b) => b[0] - a[0]).slice(0, 40).map(([, e]) => e) : [];
      const pending = !index && !failed;
      skeleton.hidden = !pending;
      const total = quick.length + hits.length;
      input.setAttribute('aria-expanded', String(!!total));
      if (pending) status.textContent = `${quick.length ? `${quick.length} course${quick.length === 1 ? '' : 's'} found. ` : ''}Searching units and topics…`;
      else if (!total) status.textContent = failed ? `No course matches “${query}”. Topic search is unavailable right now; try again shortly.` : `No results for “${query}”. Try a course code or a shorter word.`;
      else status.textContent = `${total}${hits.length === 40 ? '+' : ''} result${total === 1 ? '' : 's'}${failed ? '. Topic search is unavailable right now, so these are courses only.' : ''}`;
      if (!total) return;
      let n = 0;
      const option = (url, title, meta, desc) => `<a role="option" id="site-search-o${n++}" aria-selected="false" tabindex="-1" class="site-search-option" href="${esc(url)}"><span class="site-search-option-title">${mark(title, terms)}</span>${meta ? `<span class="site-search-option-meta">${mark(meta, terms)}</span>` : ''}${desc ? `<span class="site-search-option-desc">${mark(desc, terms)}</span>` : ''}</a>`;
      const groups = new Map();
      for (const e of hits) { if (!groups.has(e.c)) groups.set(e.c, []); groups.get(e.c).push(e); }
      const quickGroup = quick.length ? `<div role="group" aria-labelledby="site-search-gq"><p class="site-search-group" id="site-search-gq" role="presentation">Courses and programmes</p>${quick.map(e => option(e.url, e.title, e.meta, '')).join('')}</div>` : '';
      list.innerHTML = quickGroup + [...groups].map(([code, items], g) => `<div role="group" aria-labelledby="site-search-g${g}"><p class="site-search-group" id="site-search-g${g}" role="presentation">${esc(code ? `${code}${names[code] ? ` · ${names[code]}` : ''}` : 'Library')}</p>${items.map(e => {
        const sub = [e.u, e.k?.find(k => terms.some(t => k.toLowerCase().includes(t))) || e.h?.find(h => terms.some(t => h.toLowerCase().includes(t)))].filter(Boolean).join(' · ');
        return option(e.url, e.t, sub, e.s || '');
      }).join('')}</div>`).join('');
      options = [...list.querySelectorAll('[role="option"]')];
      setActive(0);
    };
    const fetchFull = () => { if (!index) load().then(() => dialog.open && render()); };
    // Prefetch on intent: the index is usually in memory before the dialog opens.
    trigger.addEventListener('pointerenter', fetchFull, { once: true });
    trigger.addEventListener('focus', fetchFull, { once: true });
    trigger.addEventListener('touchstart', fetchFull, { once: true, passive: true });
    const open = () => {
      if (dialog.open) return;
      fetchFull();
      if (menuToggle.getAttribute('aria-expanded') === 'true') { menuToggle.setAttribute('aria-expanded', 'false'); menu.hidden = true; }
      closeCourses();
      dialog.showModal(); input.focus(); input.select();
      render();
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
