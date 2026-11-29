/* Keep the original MPC-003 content while matching shared dashboard deep links. */
(() => {
  if (typeof window.switchTab !== 'function') return;
  const area = document.querySelector('.content-area');
  const units = document.createElement('section');
  units.id='panel-units'; units.className='tab-panel'; units.setAttribute('aria-label','Prescribed units');
  const frame=document.createElement('iframe');frame.className='iframe-full';frame.title='MPC-003 prescribed units';units.append(frame);area.append(units);
  const reading=document.createElement('p');reading.className='desk-footnote';reading.innerHTML='<a href="?view=units" style="color:var(--amber)">Browse all prescribed units →</a>';
  reading.querySelector('a').addEventListener('click',event=>{event.preventDefault();window.switchTab('units');});
  document.querySelector('.desk-shell').append(reading);
  const original=window.switchTab;
  const aliases={desk:'home',sheets:'cheatsheets',analysis:'pyq-analysis',answers:'pyq-answers'};
  const tabs=[...document.querySelectorAll('.tab-btn')];
  const ids=tabs.map(tab=>tab.getAttribute('onclick').match(/switchTab\(["']([^"']+)/)[1]);
  document.querySelector('.mode-rail').setAttribute('role','tablist');
  tabs.forEach((tab,index)=>{tab.setAttribute('role','tab');tab.setAttribute('aria-controls',`panel-${ids[index]}`);tab.addEventListener('keydown',event=>{let next;if(event.key==='ArrowRight')next=(index+1)%tabs.length;if(event.key==='ArrowLeft')next=(index-1+tabs.length)%tabs.length;if(event.key==='Home')next=0;if(event.key==='End')next=tabs.length-1;if(next!==undefined){event.preventDefault();window.switchTab(ids[next]);tabs[next].focus();}});});
  function activate(requested,update=true) {
    let id=aliases[requested]||requested||'home';
    if(!document.getElementById(`panel-${id}`))id='home';
    original(id);
    if(id==='units'&&!frame.hasAttribute('src'))frame.src='../coursework.html?course=MPC-003&view=desk&embedded=1'+location.hash;
    tabs.forEach((tab,index)=>{tab.setAttribute('aria-selected',String(ids[index]===id));tab.tabIndex=ids[index]===id?0:-1;});
    if(id==='units')tabs[0].tabIndex=0;
    if(update){const url=new URL(location.href);url.searchParams.set('view',id);url.hash='';history.pushState(null,'',url);}
  }
  window.switchTab=activate;
  window.addEventListener('popstate',()=>activate(new URLSearchParams(location.search).get('view'),false));
  activate(new URLSearchParams(location.search).get('view'),false);
})();
