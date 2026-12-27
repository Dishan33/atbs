(()=>{
'use strict';
const KEY='igknow-onboarding-v1',LAST='ignou-last-page',MOUNT='igknow-study-kit-mount',TID='ob-step-title';
const pre=(p,s)=>s.split(' ').map(x=>p+x);
const PROGS={
mapc:['MAPC','MA Psychology','/mapc/','Year',[['year-1','Year 1',pre('MPC-','001 002 003 004 005 006').concat('MPCL-007')],['year-2','Year 2',pre('MPCE-','031 032 033 046 034 035 036')]]],
bapch:['BAPCH','BA Psychology (Honours)','/ba-psychology/','Semester',[['sem-1','Semester 1',pre('BPCC-','101 102')],['sem-2','Semester 2',pre('BPCC-','103 104')],['sem-3','Semester 3',pre('BPCC-','105 106 107')],['sem-4','Semester 4',pre('BPCC-','108 109 110')],['sem-5','Semester 5',pre('BPCC-','111 112').concat(pre('BPCE-','141 143'))],['sem-6','Semester 6',pre('BPCC-','113 114').concat(pre('BPCE-','142 144'))]]],
meg:['MEG','MA English','/ma-english/','Year',[['year-1','Year 1',pre('MEG-','01 02 03 05 06 07 08 09 12')],['year-2','Year 2',pre('MEG-','04 10 11 13 14 15 16 17 18 19 20')]]]
};
const PRAC={'MPCL-007':['Practical','/practical-work.html#mpcl007'],'MPCE-034':['Practical','/practical-work.html#mpce034'],'MPCE-035':['Internship','/practical-work.html#mpce035'],'MPCE-036':['Project','/practical-work.html#mpce036']};
const FC={'MPC-001':37,'MPC-002':29,'MPC-003':56,'MPC-004':59,'MPC-005':72,'MPC-006':30,'MPCE-031':32,'MPCE-032':32,'MPCE-033':32,'MPCE-046':34};
const BP_PP=new Set(pre('BPCC-','101 102 103 104 105 106 107 108 109 110 111 112 113 114')),BLKS=new Set(['MPC-001','MPC-002']),ELEC=new Set(pre('BPCE-','141 142 143 144'));
const CARDS={
'MPC-001':['MPC 001 - Cognitive Psychology/Flashcards & Notes/MPC001_Flashcards.html','Cognitive Psychology: Meaning, History, Domains',
'Define cognitive psychology. Outline its history from ancient philosophy to the modern neocognitive revolution. List the twelve principal domains.',
'Definition: "The study of how people perceive, learn, remember, and think about information" (Neisser, 1967). Also: "the scientific study of the mind."\nHistory — three periods: Early thoughts: Empiricists (knowledge from experience) vs. nativists (innate). Aristotle — knowledge in heart; Plato — in brain.\nRenaissance & beyond: Mundus sensibilis (senses) + mundus intellectualis (divine)...'],
'MPC-002':['MPC 002 - Life Span Psychology/Flashcards & Notes/MPC002_Flashcards.html','Issues, Areas & Approaches to Lifespan Development',
"What are the major issues in lifespan development? What are Paul Baltes' characteristics? What are the four areas and four interactive forces of development?",
"Three major issues: Continuity vs. Discontinuity — smooth accumulation vs. age-specific stages. Stability vs. Change — does a trait stay stable or change over time? Nature vs. Nurture — hereditary vs. environmental. Today: interaction of both.\nPaul Baltes' 11 characteristics: Lifelong · Multidimensional · Multidirectional · Plasticity · Contextual · Multidisciplinary · Growth/Maintenance/Regulation · Embedded in History..."],
'MPC-003':['MPC 003 - Personality/Flashcards & Notes/MPC003_Flashcards.html','Concept & Definition of Personality',
"Define personality. What are Allport's key components? Distinguish personality from character and temperament.",
'Allport (1937): "Personality is the dynamic organisation within the person of the psychophysical systems that determine the unique adjustments to one\'s environment."\nTwo pillars: Individuality (Kluckhohn & Murray, 1953: "like all other persons, like some other persons, and like no other person") + Consistency (gives rise to traits).\nThree characteristics: (1) distinguish individuals, (2) caused by internal factors...']
};
const ic=(c,d)=>`<svg class="${c}" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true"><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
const ARR=ic('ob-ar','M6 3.5 10.5 8 6 12.5'),CHK=ic('ob-ck','M3.5 8.5 6.5 11.5 12.5 4.5');
const EM={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>EM[c]);
const pl=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const q=(r,s)=>r&&r.querySelector(s);
const norm=v=>{if(typeof v!=='string')return null;const k=v.trim().toLowerCase(),id=k==='maeg'?'meg':k;return PROGS[id]?id:null;};
const stageOf=(p,s)=>PROGS[p]?PROGS[p][4].find(x=>x[0]===s)||null:null;
const read=()=>{try{const d=JSON.parse(localStorage.getItem(KEY)||'null');return d&&d.v===1?d:null;}catch(e){return null;}};
const write=d=>{try{localStorage.setItem(KEY,JSON.stringify(d));}catch(e){}};
const emit=(step,action)=>{
  try{window.dispatchEvent(new CustomEvent('igknow:onboarding',{detail:{step,action}}));}catch(e){}
  try{if(typeof window.va==='function')window.va('event',{name:`onboarding_${action}`});}catch(e){}
};

let dlg=null,trig=null,bound=false;
const st={step:1,prog:null,stage:null,exam:null,done:false,rev:false,win:null};

const resolve=(pid,sid)=>{
  const p=PROGS[pid],s=stageOf(pid,sid);if(!p||!s)return[];
  const reg={};
  (Array.isArray(window.IGNOU_COURSES)?window.IGNOU_COURSES:[]).forEach(c=>{if(c&&c.code)reg[c.code]=c;});
  (Array.isArray(window.IGNOU_PROGRAMMES)?window.IGNOU_PROGRAMMES:[]).forEach(pr=>{if(pr&&Array.isArray(pr.courses))pr.courses.forEach(c=>{if(c&&c.code)reg[c.code]=c;});});
  return s[2].map(code=>{
    const pr=PRAC[code],hit=reg[code];
    const href=pr?pr[1]:(hit&&hit.path?(hit.path[0]==='/'?hit.path:'/'+hit.path):p[2]);
    const chips=pr?['Practical']:[FC[code]&&`Flashcards · ${FC[code]}`,(FC[code]||BP_PP.has(code))&&'Past papers',BLKS.has(code)&&'Block library',pid==='bapch'&&(code==='BPCE-144'?'Handbook notes':'Unit notes'),pid==='meg'&&'Course outline',ELEC.has(code)&&'Elective'].filter(Boolean);
    return{code,name:pr?pr[0]:(hit&&hit.name?hit.name:''),href,chips};
  });
};

// Canonical Dec 2026 TEE start (MPCE-032) mirrors data/upcoming-tee.json (IGNOU revised date sheet, 30 Nov 2026).
const TEE_START={'dec-2026':[2026,11,15]};
const dayNum=(y,m,d)=>Math.floor(Date.UTC(y,m,d)/86400000);
const parseYmd=s=>{
  if(typeof s!=='string')return null;
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if(!m)return null;
  const y=+m[1],mo=+m[2]-1,d=+m[3],dt=new Date(y,mo,d);
  return dt.getFullYear()===y&&dt.getMonth()===mo&&dt.getDate()===d?[y,mo,d]:null;
};
const localToday=now=>{
  if(now instanceof Date&&!Number.isNaN(now.getTime()))return[now.getFullYear(),now.getMonth(),now.getDate()];
  const parsed=parseYmd(now);if(parsed)return parsed;
  try{
    const qs=typeof location!=='undefined'&&location&&location.search?new URLSearchParams(location.search).get('obNow'):null;
    const qp=parseYmd(qs);if(qp)return qp;
  }catch(e){}
  const d=new Date();return[d.getFullYear(),d.getMonth(),d.getDate()];
};
const sessionWindow=(ex,yr)=>ex==='jun'
  ?{start:TEE_START[`jun-${yr}`]||[yr,5,1],end:[yr,6,10]}
  :{start:TEE_START[`dec-${yr}`]||[yr,11,1],end:[yr+1,0,10]};
const examInfo=(ex,sy,now)=>{
  if(ex!=='jun'&&ex!=='dec')return null;
  const [ny,nm,nd]=localToday(now),td=dayNum(ny,nm,nd);
  let yr=typeof sy==='number'&&Number.isInteger(sy)?sy:(ex==='dec'?ny-1:ny);
  let w=sessionWindow(ex,yr),sDay=dayNum(...w.start),eDay=dayNum(...w.end);
  if(eDay<td){
    yr=ex==='dec'?ny-1:ny;
    while(dayNum(...sessionWindow(ex,yr).end)<td)yr+=1;
    w=sessionWindow(ex,yr);sDay=dayNum(...w.start);eDay=dayNum(...w.end);
  }
  const onNow=td>=sDay&&td<=eDay,days=onNow?0:Math.max(0,sDay-td);
  const weeks=onNow?0:Math.max(1,Math.round(days/7));
  const text=onNow?'Exams on now':days===0?'starts today':days===1?'starts tomorrow':days<14?`${days} days away`:`about ${pl(weeks,'week')} away`;
  return{label:ex==='jun'?'June':'December',year:yr,status:onNow?'on_now':'before',days,weeks,text};
};

const lastPage=()=>{
  try{
    const raw=(localStorage.getItem(LAST)||'').trim();if(!raw)return null;
    let url=raw,title='';
    if(raw[0]==='{'){const o=JSON.parse(raw);if(!o||typeof o!=='object')return null;url=o.url||o.path||o.href||'';title=o.title||o.name||o.label||'';}
    if(typeof url!=='string'||!(url=url.trim())||/^(javascript|data|vbscript):/i.test(url))return null;
    if(/^https?:\/\//i.test(url)){const u=new URL(url);if(location&&location.origin&&u.origin!==location.origin)return null;url=u.pathname+u.search+u.hash;}
    else if(url[0]!=='/')url='/'+url;
    return{url,title:typeof title==='string'&&title.trim()?title.trim():'Resume your last study page'};
  }catch(e){return null;}
};

const save=status=>{
  const cs=st.prog&&st.stage?resolve(st.prog,st.stage):[],ex=st.exam==='jun'||st.exam==='dec'?st.exam:'none',info=examInfo(ex);
  const rec={v:1,status,programme:st.prog||null,stage:st.stage||null,exam:ex,pinned:cs.map(c=>c.code),updatedAt:new Date().toISOString()};
  if(info)rec.examYear=info.year;
  if(st.win&&st.win.course)rec.firstWin=st.win;
  write(rec);
};

const lock=on=>[document.documentElement,document.body].forEach(n=>{if(n)n.classList.toggle('ob-lock',on);});
const revealInBody=el=>{
  const bd=q(dlg,'.ob-bd');if(!bd||!el)return;
  const card=el.closest('.ob-w')||el;
  const br=bd.getBoundingClientRect(),cr=card.getBoundingClientRect(),er=el.getBoundingClientRect();
  const pad=16,need=cr.bottom-(br.bottom-pad);
  if(need<=0)return;
  const maxShift=Math.max(0,er.top-(br.top+pad)),delta=Math.min(need,maxShift);
  if(delta<=0)return;
  const reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(typeof bd.scrollBy==='function')bd.scrollBy({top:delta,behavior:reduce?'instant':'smooth'});
  else bd.scrollTop+=delta;
};
const focusTitle=()=>{const t=q(dlg,'#'+TID);if(t&&t.focus)try{t.focus();}catch(e){}};
const isOpen=()=>Boolean(dlg&&(dlg.open||dlg.hasAttribute('open')));
const close=why=>{
  if(!dlg)return;
  if((why==='esc'||why==='backdrop'||why==='skip')&&!st.done&&st.step<3){save('skipped');emit(st.step,'skip');}
  else if(why!=='reset')emit(st.step,'close');
  if(typeof dlg.close==='function'&&dlg.open)try{dlg.close();}catch(e){}
  else{dlg.removeAttribute('open');dlg.classList.remove('ob-fb');}
  lock(false);renderMount();
  if(why!=='reset'&&trig&&trig.focus&&document.contains(trig))try{trig.focus();}catch(e){}
};

const B=(cls,act,txt,x)=>`<button type="button" class="ob-b${cls?' '+cls:''}" data-a="${act}"${x||''}>${txt}</button>`;
const barHtml=(won,cls)=>{const c=won?2:1;return`<div class="ob-pb${cls||''}"${cls?' style="--ob-i:1"':''}><p data-pbl>Kit set up · ${c} of 4 first steps</p><div role="progressbar" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${c}" aria-label="First steps completed" data-pb><i></i><b class="${won?'ob-on':''}" data-pd></b></div></div>`;};
const rowHtml=(c,cm)=>{
  const lbl=`<span class="ob-rt"><span class="ob-cd">${esc(c.code)}</span>${c.name?`<span class="ob-nm">${esc(c.name)}</span>`:''}</span>`;
  return cm?`<a class="ob-r ob-cm" href="${esc(c.href)}">${lbl}${ARR}</a>`:`<a class="ob-r" href="${esc(c.href)}"><span class="ob-fx">${lbl}${ARR}</span>${c.chips.length?`<span class="ob-wr">${c.chips.map(t=>`<span class="ob-t">${esc(t)}</span>`).join('')}</span>`:''}</a>`;
};
const savedHtml=(href,n)=>`<div class="ob-sv"><span>Saved on this device</span>${href&&n?`<a class="ob-sl" href="${esc(href)}">Open the full deck (${n} cards)</a>`:''}</div>`;
const rateHtml=c=>B('ob-wa','rate','I knew it',` data-v="${esc(c)}"`)+B('','rate','Not yet',` data-v="${esc(c)}"`);
const chip=(name,val,main,cur)=>`<label class="ob-ch"><input type="radio" name="${name}" class="ob-sr" value="${val}"${cur===val?' checked':''}><span class="ob-f">${main}${CHK}</span></label>`;
const syncBar=(r,won)=>{const c=won?2:1,l=q(r,'[data-pbl]'),b=q(r,'[data-pb]'),d=q(r,'[data-pd]');if(l)l.textContent=`Kit set up · ${c} of 4 first steps`;if(b)b.setAttribute('aria-valuenow',String(c));if(d)d.classList.toggle('ob-on',Boolean(won));};

const ensureDlg=()=>{
  if(dlg&&document.body.contains(dlg))return dlg;
  dlg=document.createElement('dialog');dlg.id='ob-dialog';dlg.className='ob-d';
  dlg.setAttribute('role','dialog');dlg.setAttribute('aria-modal','true');dlg.setAttribute('aria-labelledby',TID);
  dlg.addEventListener('cancel',e=>{e.preventDefault();close('esc');});
  dlg.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();close('esc');return;}
    if(e.key!=='Tab')return;
    const ls=[].slice.call(dlg.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(n=>!n.hidden);
    if(ls.length&&e.shiftKey&&document.activeElement===ls[0]){e.preventDefault();ls[ls.length-1].focus();}
    else if(ls.length&&!e.shiftKey&&document.activeElement===ls[ls.length-1]){e.preventDefault();ls[0].focus();}
  });
  dlg.addEventListener('change',e=>{
    const t=e.target;if(!t)return;
    if(t.name==='ob-stage'){st.stage=t.value;const g=q(dlg,'[data-a="go"]');if(g)g.disabled=false;emit(2,'stage_select');}
    else if(t.name==='ob-exam'){st.exam=t.value;emit(2,'exam_select');}
    else if(t.getAttribute('data-a')==='blk'){
      st.win=t.checked?{type:'block',course:t.getAttribute('data-v'),at:new Date().toISOString()}:null;
      save('completed');syncBar(dlg,t.checked);renderMount();
      const l=q(dlg,'#ob-win-live');if(l){l.innerHTML=t.checked?savedHtml(null,0):'';if(t.checked)revealInBody(q(l,'.ob-sv')||l);}
      if(t.checked)emit(3,'first_win');
    }
  });
  document.body.appendChild(dlg);return dlg;
};

const renderDlg=()=>{
  const d=ensureDlg(),cm=st.done||st.step===3;
  const ws=st.step===1?['33.33%','0%','0%']:st.step===2?['100%','50%','0%']:['100%','100%','100%'];
  const rail=ws.map((w,i)=>`<i><b class="${(st.step===1&&i===0)||(st.step===3&&i===2)?'ob-ac':''}" style="width:${w}"></b></i>`).join('');
  let body='',foot='';

  if(st.step===1){
    const cards=['mapc','bapch','meg'].map(id=>`<button type="button" class="ob-pc" data-a="prog" data-v="${id}" aria-pressed="${st.prog===id}"><span class="ob-st"><span class="ob-cd">${PROGS[id][0]}</span><span class="ob-pn">${PROGS[id][1]}</span></span>${ARR}</button>`).join('');
    body=`<h2 id="${TID}" class="ob-h" tabindex="-1">Which IGNOU programme are you studying?</h2><p class="ob-sub">One tap sets up your courses, past papers, and flashcards.</p><div class="ob-col">${cards}</div>`;
  }else if(st.step===2){
    if(!PROGS[st.prog])st.prog='mapc';
    const p=PROGS[st.prog],j=examInfo('jun'),dc=examInfo('dec');
    const stages=p[4].map(s=>chip('ob-stage',s[0],`<span>${s[1]}</span>`,st.stage)).join('');
    const exams=[['jun','June term-end',j.text],['dec','December term-end',dc.text],['none','No date yet','Set a date any time']]
      .map(o=>chip('ob-exam',o[0],`<span class="ob-st"><span>${o[1]}</span><span class="ob-m">${o[2]}</span></span>`,st.exam)).join('');
    body=`<h2 id="${TID}" class="ob-h" tabindex="-1">Where are you in the programme?</h2><p class="ob-sub">${p[0]} · ${p[1]}</p><fieldset class="ob-gp"><legend>${p[3]}</legend><div class="ob-cs${p[4].length>2?' ob-s3':''}">${stages}</div></fieldset><fieldset class="ob-gp"><legend>Which exam are you preparing for?</legend><div class="ob-cs ob-1">${exams}</div></fieldset>`;
    foot=`<div class="ob-ft">${B('ob-sc','back','Back')}${B('btn-primary ob-primary','go','Show my study kit',stageOf(st.prog,st.stage)?'':' disabled')}</div>`;
  }else{
    const p=PROGS[st.prog]||PROGS.mapc,s=stageOf(st.prog,st.stage)||p[4][0],cs=resolve(st.prog,s[0]),first=cs[0]||{code:p[0],href:p[2]};
    const rows=cs.map((c,i)=>`<li class="ob-g" style="--ob-i:${Math.min(i+4,9)}">${rowHtml(c,0)}</li>`).join('');
    const hit=cs.find(c=>Boolean(CARDS[c.code])),hasWin=Boolean(st.win&&cs.some(c=>c.code===st.win.course));
    let win;
    if(hit){
      const c=CARDS[hit.code],href='/'+encodeURI(c[0]),n=FC[hit.code]||0,won=Boolean(st.win&&st.win.type==='flashcard'&&st.win.course===hit.code);
      const back=`<div class="ob-wb"${won||st.rev?'':' hidden'} data-wb>${c[3].split('\n').map(t=>`<p>${esc(t)}</p>`).join('')}</div>`;
      const acts=won?'':st.rev?rateHtml(hit.code):B('ob-wa','rev','Reveal',` data-v="${hit.code}"`);
      win=`<section class="ob-w ob-g" style="--ob-i:2"><p class="ob-wk">First study win · ${esc(hit.code)} flashcard</p><p class="ob-m">${esc(c[1])}</p><p class="ob-wf">${esc(c[2])}</p>${back}<div class="ob-wr" data-wa>${acts}</div><div id="ob-win-live" aria-live="polite">${won?savedHtml(href,n):''}</div></section>`;
    }else{
      const fc=first.code,won=Boolean(st.win&&st.win.type==='block'&&st.win.course===fc);
      win=`<section class="ob-w ob-g" style="--ob-i:2"><p class="ob-wk">First study win</p><label class="ob-cr"><input type="checkbox" class="ob-ci" data-a="blk" data-v="${esc(fc)}"${won?' checked':''}><span>Block 1 of ${esc(fc)}: I have opened the study material</span></label><div id="ob-win-live" aria-live="polite">${won?savedHtml(null,0):''}</div></section>`;
    }
    const ex=examInfo(st.exam),exTxt=ex?(ex.status==='before'&&ex.days>=14?`${ex.label} term-end: ${ex.text}. About ${pl(Math.max(1,Math.ceil(cs.length/Math.max(ex.weeks,1))),'course')} a week to cover each once.`:`${ex.label} term-end: ${ex.text}. Focus on your next paper first.`):'No exam date yet. Your kit is saved; add a date any time.';
    body=`<div class="ob-ry"><i aria-hidden="true"></i><span>${p[0]} · ${s[1]}</span></div><h2 id="${TID}" class="ob-h" tabindex="-1">Your study kit is ready</h2>${barHtml(hasWin,' ob-g')}${win}<p class="ob-ex ob-g" style="--ob-i:3">${esc(exTxt)}</p><section class="ob-pl" aria-labelledby="ob-pl-h"><h3 id="ob-pl-h" class="ob-plh">${pl(cs.length,'course')} pinned for this stage</h3><ul class="ob-col ob-cp">${rows}</ul></section>`;
    foot=`<div class="ob-ft">${B('ob-sc','edit','Edit kit')}<a class="btn-primary ob-b ob-primary" href="${esc(first.href)}" data-a="start">Start with ${esc(first.code)}</a></div>`;
  }
  d.innerHTML=`<div class="ob-sh"><div class="ob-hd"><div class="ob-fx"><span class="ob-m">Step ${st.step} of 3</span>${B('ob-sk',cm?'close':'skip',cm?'Close':'Skip')}</div><div class="ob-rl" aria-hidden="true">${rail}</div></div><div class="ob-bd">${body}</div>${foot}</div>`;
  focusTitle();
};

const openFlow=(initial,tEl,force)=>{
  trig=tEl||document.activeElement;
  const saved=read(),pid=norm(initial),sPid=saved?norm(saved.programme):null;
  st.done=Boolean(saved&&saved.status==='completed');st.win=saved&&saved.firstWin?saved.firstWin:null;st.rev=false;
  const tPid=force===2&&sPid?sPid:(pid||sPid),same=Boolean(tPid&&tPid===sPid);
  st.prog=tPid;st.stage=same&&saved&&stageOf(tPid,saved.stage)?saved.stage:null;
  st.exam=same&&saved&&(saved.exam==='jun'||saved.exam==='dec'||(force===2&&saved.exam==='none'))?saved.exam:null;
  st.step=(force===2&&sPid)||pid?2:1;
  if(pid&&!force&&!st.done)save('in_progress');
  const d=ensureDlg();renderDlg();
  if(!isOpen()){if(typeof d.showModal==='function')try{d.showModal();}catch(e){d.setAttribute('open','');d.classList.add('ob-fb');}else{d.setAttribute('open','');d.classList.add('ob-fb');}}
  lock(true);focusTitle();emit(st.step,'open');
};

const KH='igknow-kit-h';
const keepH=m=>{try{m.style.minHeight='';if(m.hidden)localStorage.removeItem(KH);else localStorage.setItem(KH,JSON.stringify({w:window.innerWidth,h:m.offsetHeight}));}catch(e){}};
const renderMount=()=>{
  const m=document.getElementById(MOUNT);if(!m)return;
  paintMount(m);keepH(m);
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>keepH(m));
};
const topResumeShown=()=>{const t=document.querySelector('[data-resume-top]');return Boolean(t&&!t.hidden);};
const paintMount=m=>{
  const saved=read();
  if(!saved||(saved.status!=='completed'&&saved.status!=='in_progress')){m.hidden=true;m.innerHTML='';return;}
  if(saved.status==='in_progress'){m.innerHTML=`<div class="ob-c ob-sm"><p class="ob-nm">Finish setting up your study kit · 1 step left</p>${B('ob-sb','resume','Resume')}</div>`;m.hidden=false;return;}
  const pid=norm(saved.programme),p=pid?PROGS[pid]:null,s=p?stageOf(pid,saved.stage):null;
  if(!p||!s){m.hidden=true;m.innerHTML='';return;}
  const cs=resolve(pid,s[0]),ex=examInfo(saved.exam,saved.examYear),last=topResumeShown()?null:lastPage();
  const meta=[p[0],s[1]].concat(ex?[`${ex.label} term-end · ${ex.text}`]:[]).join(' · ');
  const cont=last?`<a class="ob-cn" href="${esc(last.url)}"><span class="ob-m">Continue where you left off</span><span class="ob-nm ob-ct">${esc(last.title)}</span></a>`:'';
  const rows=cs.map((c,i)=>`<li${i>=6?' hidden data-ex':''}>${rowHtml(c,1)}</li>`).join('');
  const more=cs.length>6?B('ob-mr','more',`+${cs.length-6} more`,' aria-expanded="false"'):'';
  m.innerHTML=`<section class="ob-c" aria-labelledby="ob-kit-heading"><div class="ob-fx ob-kh"><div><h2 id="ob-kit-heading">Your study kit</h2><p class="ob-m">${esc(meta)}</p></div>${B('','medit','Edit kit')}</div>${barHtml(Boolean(saved.firstWin&&saved.firstWin.course))}${cont}<ul class="ob-kl">${rows}</ul>${more}</section>`;
  m.hidden=false;
};

const reset=()=>{
  try{localStorage.removeItem(KEY);localStorage.removeItem(KH);}catch(e){}
  Object.assign(st,{step:1,prog:null,stage:null,exam:null,done:false,rev:false,win:null});
  if(isOpen())close('reset');
  const m=document.getElementById(MOUNT);if(m){m.hidden=true;m.innerHTML='';}
  emit(0,'reset');
};

const onClick=e=>{
  const t=e.target;if(!t)return;
  if(dlg&&t===dlg){close('backdrop');return;}
  if(typeof t.closest!=='function')return;
  const b=t.closest('[data-a]');
  if(b){
    const a=b.getAttribute('data-a'),v=b.getAttribute('data-v'),saved=read();
    if(a==='skip'||a==='close')close(a);
    else if(a==='prog'){if(st.prog!==v){st.prog=v;st.stage=null;}if(!st.done)save('in_progress');emit(1,'programme_select');st.step=2;renderDlg();}
    else if(a==='back'){st.step=1;renderDlg();}
    else if(a==='go'&&stageOf(st.prog,st.stage)){st.step=3;st.done=true;st.rev=false;save('completed');emit(3,'complete');renderMount();renderDlg();}
    else if(a==='edit'){st.step=2;emit(2,'edit');renderDlg();}
    else if(a==='start')emit(3,'start_course');
    else if(a==='rev'){st.rev=true;const wb=q(dlg,'[data-wb]'),wa=q(dlg,'[data-wa]');if(wb)wb.hidden=false;if(wa){wa.innerHTML=rateHtml(v);revealInBody(wa);}}
    else if(a==='rate'){const c=CARDS[v],wa=q(dlg,'[data-wa]'),l=q(dlg,'#ob-win-live');st.win={type:'flashcard',course:v,at:new Date().toISOString()};save('completed');syncBar(dlg,true);renderMount();emit(3,'first_win');if(wa)wa.innerHTML='';if(l){l.innerHTML=savedHtml(c?'/'+encodeURI(c[0]):null,FC[v]||0);revealInBody(q(l,'.ob-sv')||l);}}
    else if(a==='medit')openFlow(saved&&saved.programme,b,2);
    else if(a==='resume')openFlow(saved&&saved.programme,b,saved&&saved.programme?2:1);
    else if(a==='more'){const exp=b.getAttribute('aria-expanded')==='true',m=document.getElementById(MOUNT),exs=m?[].slice.call(m.querySelectorAll('[data-ex]')):[];exs.forEach(li=>{li.hidden=exp;});b.setAttribute('aria-expanded',String(!exp));b.textContent=exp?`+${exs.length} more`:'Show fewer';}
    return;
  }
  const pEl=t.closest('[data-onboarding-programme]');
  if(pEl){const pid=norm(pEl.getAttribute('data-onboarding-programme'));if(pid){e.preventDefault();openFlow(pid,pEl);return;}}
  const gEl=t.closest('[data-onboarding-trigger]');
  if(gEl){e.preventDefault();openFlow(null,gEl);}
};

const init=()=>{if(!bound){bound=true;document.addEventListener('click',onClick);}renderMount();};
window.IgknowOnboarding={open:p=>openFlow(p,document.activeElement),reset,examInfo};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
})();
/* Contract: window.IgknowOnboarding.{open,reset,examInfo}; optional ?obNow=YYYY-MM-DD test override; delegated [data-onboarding-trigger] & [data-onboarding-programme];
 * DOMContentLoaded #igknow-study-kit-mount; its rendered height goes to localStorage 'igknow-kit-h' {w,h} for the landing's inline pre-paint reservation; localStorage 'igknow-onboarding-v1' (try/catch) & 'ignou-last-page';
 * runtime IGNOU_COURSES/IGNOU_PROGRAMMES lookup; window CustomEvent 'igknow:onboarding' & window.va hook. */
