/* Bring the older filter-chip decks into the MPC-003 flashcard layout. */
(() => {
  // The build adds every card as a static list at the end of the deck's main content (scripts/crawlable.mjs),
  // hidden for JS readers until this runs: avoid repeating the deck title already shown in <h1>, reveal the
  // list, and let Space/Enter/arrows inside the list act on the list, not on the deck shortcuts.
  const readyList=list=>{
    const listHeading=list.querySelector('#fc-list-title');
    if(listHeading){const n=list.querySelectorAll('details').length;listHeading.textContent=n?`All ${n} cards`:'All cards';}
    list.setAttribute('data-fc-ready','');
    list.addEventListener('keydown',event=>event.stopPropagation());
  };
  const filters=document.getElementById('filters');
  if(!filters){
    // Decks with their own layout (MPC-001, MPC-002, MPC-003, MPC-006): only the static list needs revealing.
    const list=document.querySelector('[data-flashcard-list]');
    if(list)readyList(list);
    return;
  }
  const code=document.title.match(/MPC[- ]?\d{3}/)?.[0]||'Course';
  document.body.classList.add('reference-flashcards');
  const style=document.createElement('link');style.rel='stylesheet';style.href=new URL('course-panel.css',document.currentScript.src).href;document.head.append(style);
  const header=document.createElement('header');header.className='reference-flash-header';
  // Reuse the deck's own (now hidden) heading so the page keeps exactly one h1 element.
  const title=document.querySelector('body>.top h1, body>.head h1')||document.createElement('h1');title.textContent=`${code} Flashcards`;
  const controls=document.createElement('div');controls.className='reference-flash-controls';
  const select=document.createElement('select');select.setAttribute('aria-label','Filter flashcards by topic');
  const buttons=[...filters.querySelectorAll('button')];
  buttons.forEach((button,i)=>select.add(new Option(button.textContent,i)));
  select.addEventListener('change',()=>buttons[Number(select.value)].click());
  controls.append(select);
  ['shuffle','reset'].forEach(id=>{const button=document.getElementById(id);if(button)controls.append(button);});
  header.append(title,controls);document.body.prepend(header);
  const progress=document.createElement('progress');progress.className='reference-progress';progress.setAttribute('aria-label','Position in deck');header.after(progress);
  const count=document.getElementById('count')||document.getElementById('counter');
  const card=document.getElementById('card');
  const update=()=>{const match=count.textContent.match(/Card\s+(\d+)\s+of\s+(\d+)/);if(match){progress.max=Number(match[2]);progress.value=Number(match[1]);}const active=buttons.findIndex(button=>button.classList.contains('active'));if(active>=0)select.value=String(active);card.setAttribute('aria-pressed',String(card.classList.contains('flip')));};
  new MutationObserver(update).observe(count,{childList:true,subtree:true,characterData:true});
  new MutationObserver(update).observe(card,{attributes:true,attributeFilter:['class']});
  const help=document.createElement('p');help.className='reference-keyboard';help.textContent='← Previous · → Next · Space Flip · S Shuffle';
  // Keep this help with the deck, above the static list.
  const list=document.querySelector('[data-flashcard-list]');
  if(list&&list.parentElement===card.parentElement)list.before(help);else card.parentElement.append(help);
  if(list)readyList(list);
  update();
})();
