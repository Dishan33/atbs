/* Shared MPC-003-style panel navigation. Source pages retain their own study logic. */
(() => {
  'use strict';
  const root = document.body;
  const code = root.dataset.course;
  const tabs = [...document.querySelectorAll('.tab-btn[data-tab]')];
  const panels = [...document.querySelectorAll('.tab-panel')];
  const aliases = {desk:'home', sheets:'cheatsheets', blocks:'cheatsheets', 'pyq-analysis':'analysis', 'pyq-answers':'answers'};
  const normalise = value => aliases[value] || value || 'home';
  const styleURL = new URL('course-panel.css', document.currentScript.src).href;
  const embeddedURL = value => {
    const url = new URL(value, location.href);
    if (url.pathname.endsWith('.html')) url.searchParams.set('embedded', '1');
    return url.href;
  };
  const frames = [...document.querySelectorAll('iframe')];

  function prepare(frame) {
    const doc = frame.contentDocument;
    if (!doc?.body) return;
    // Printable sheets keep their own paper layout. Other content inherits the reference palette.
    if (frame.id !== 'sheet-frame') {
      doc.body.classList.add('dashboard-embedded');
      if (!doc.getElementById('dashboard-panel-style')) {
        const style = doc.createElement('link');
        style.id = 'dashboard-panel-style'; style.rel = 'stylesheet'; style.href = styleURL;
        doc.head.append(style);
      }
    }
    doc.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.hasAttribute('download')) return;
      if(link.getAttribute('href').startsWith('#'))return;
      const url = new URL(link.href, frame.src);
      if (url.origin !== location.origin || url.pathname.toLowerCase().endsWith('.pdf')) return;
      if (url.pathname.endsWith('/coursework.html') && url.searchParams.get('course') === code) {
        event.preventDefault();
        const mode = url.searchParams.get('view') === 'desk' ? 'units' : normalise(url.searchParams.get('view'));
        const destination = document.querySelector(`#panel-${mode} iframe`);
        if (destination && mode !== 'cheatsheets') { url.searchParams.set('embedded','1'); destination.src=url.href; }
        show(mode, true, url.hash);
      } else if (url.pathname.endsWith('_Dashboard.html') || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/') || url.pathname.endsWith('/coursework.html')) {
        event.preventDefault(); window.location.href=url.href;
      }
    });
  }
  frames.forEach(frame => frame.addEventListener('load', () => prepare(frame)));

  function show(requested, update=true, hash='') {
    let id = normalise(requested);
    let panel = document.getElementById(`panel-${id}`);
    if (!panel) { id='home'; panel=document.getElementById('panel-home'); }
    tabs.forEach(tab => {
      const active=tab.dataset.tab===id;
      tab.classList.toggle('active',active);
      tab.setAttribute('aria-selected',String(active));
      tab.tabIndex=active?0:-1;
    });
    // Supplemental reading/test panels keep Study Desk reachable by keyboard.
    if (!tabs.some(t=>t.dataset.tab===id)) tabs[0].tabIndex=0;
    panels.forEach(p => {p.hidden=p!==panel; p.classList.toggle('active',p===panel);});
    const frame=panel.querySelector('iframe');
    if (frame && !frame.hasAttribute('src')) {
      const address=new URL(embeddedURL(frame.dataset.src));
      if (hash) address.hash=hash;
      const session=new URLSearchParams(location.search).get('session');
      if(id==='analysis' && session) address.searchParams.set('session',session);
      frame.src=address.href;
    }
    if (frame?.hasAttribute('src') && hash && new URL(frame.src).hash !== hash) { const address=new URL(frame.src);address.hash=hash;frame.src=address.href; }
    if (update) {
      const url=new URL(location.href);url.searchParams.set('view',id);url.hash=hash;
      history.pushState({view:id},'',url);
    }
    document.title=`${code} · ${tabs.find(t=>t.dataset.tab===id)?.textContent.trim().replace(/^[✦◇▶☷☰★✎]\s*/,'') || ({units:'Prescribed units',tests:'Statistical test guide',worked:'Worked calculations'}[id] || 'Study Desk')} · Study Dashboard`;
  }
  document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click',()=>show(button.dataset.tab)));
  tabs.forEach((tab,index) => tab.addEventListener('keydown',event=>{
    let next;
    if (event.key==='ArrowRight') next=(index+1)%tabs.length;
    if (event.key==='ArrowLeft') next=(index-1+tabs.length)%tabs.length;
    if (event.key==='Home') next=0;
    if (event.key==='End') next=tabs.length-1;
    if (next!==undefined) {event.preventDefault();show(tabs[next].dataset.tab);tabs[next].focus();}
  }));
  document.querySelectorAll('[data-sheet]').forEach(button=>button.addEventListener('click',()=>{
    document.querySelectorAll('[data-sheet]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});
    document.getElementById('sheet-frame').src=embeddedURL(button.dataset.sheet);
    document.getElementById('open-sheet').href=button.dataset.sheet;
  }));
  document.querySelector('.dashboard-skip').addEventListener('click',event=>{event.preventDefault();show('home');const home=document.getElementById('panel-home');home.tabIndex=-1;home.focus();});
  window.addEventListener('message',event=>{
    const frame=document.querySelector('#panel-analysis iframe');
    if(event.origin!==location.origin || event.source!==frame?.contentWindow || event.data?.type!=='mapc-paper-session' || event.data.course!==code || typeof event.data.session!=='string')return;
    const url=new URL(location.href);url.searchParams.set('session',event.data.session);history.replaceState(null,'',url);
  });
  window.addEventListener('popstate',()=>show(new URLSearchParams(location.search).get('view'),false,location.hash));
  show(new URLSearchParams(location.search).get('view'),false,location.hash);
})();
