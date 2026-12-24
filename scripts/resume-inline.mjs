// Inline "Continue where you left off" scripts that run before first paint, right after their slot, so returning
// students see the entry in the first screen without a layout shift and new visitors see nothing new.
//   landingResumeTopScript()      / (scripts/build-landing.mjs): fills <section data-resume-top> at the top of the hero.
//   injectBapchContinue(html, …)  /ba-psychology/ (scripts/build-site.mjs): adds the /mapc/ .continue-card after p.intro.
// Read only: localStorage 'ignou-last-page' (common-chrome.js) and 'mapc-progress-local-v2' (unit-progress.js).
// Text from storage is only ever set with textContent; links are same-origin http(s) paths only.
// lp() and du() mirror lastPage() and doneUnits() in assets/js/resume-entry.js: keep them in step.

const LAST_PAGE_FN = String.raw`function lp(){try{var r=(localStorage.getItem("ignou-last-page")||"").trim();if(!r)return null;var url=r,t="";if(r[0]==="{"){var o=JSON.parse(r);if(!o||typeof o!=="object")return null;url=o.url||o.path||o.href||"";t=o.title||o.name||o.label||""}if(typeof url!=="string"||!(url=url.trim())||/^(javascript|data|vbscript):/i.test(url))return null;if(!/^https?:\/\//i.test(url)&&url[0]!=="/")url="/"+url;var u=new URL(url,location.href);if(!/^https?:$/.test(u.protocol)||u.origin!==location.origin)return null;return{href:u.pathname+u.search+u.hash,title:typeof t==="string"&&t.trim()?t.trim().slice(0,160):"Your last study page"}}catch(e){return null}}`;

// Units marked done whose course key matches `re`: total count and the course of the most recent one.
const DONE_UNITS_FN = String.raw`function du(re){var c=0,k=null,l=-1,d,h=Object.prototype.hasOwnProperty;try{d=JSON.parse(localStorage.getItem("mapc-progress-local-v2")||"{}")}catch(e){return{count:0,course:null}}if(!d||typeof d!=="object")return{count:0,course:null};for(var key in d){var it=d[key];if(!h.call(d,key)||!re.test(key)||!it||typeof it!=="object")continue;for(var i in it){var w=it[i];if(!h.call(it,i)||!/^unit-block-\d+-unit-\d+$/.test(i)||!w||w.status!=="done")continue;c++;var a=Date.parse(w.updated_at||"")||0;if(a>l){l=a;k=key}}}return{count:c,course:k}}`;

const EL_FN = 'function el(t,c,x){var n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n}';

// Landing page. Same card as fillReturning() in resume-entry.js, compact: the saved page title (or, with no saved
// page, the units-done line) and the link. Course links follow coursePage(); MAPC courses need window.IGNOU_COURSES
// (course-registry.js, deferred), so they start at /mapc/ and resume-entry.js refines the link once it runs.
export const landingResumeTopScript = () => '<script>(function(m){' + LAST_PAGE_FN + DONE_UNITS_FN + EL_FN
  + String.raw`try{var last=lp(),done=du(/^[a-z]{1,5}\d{3}$/);if(!m||!(last||done.count))return;var h="/coursework.html",lab="Continue studying",k=done.course;`
  + String.raw`if(last)h=last.href;else if(/^(?:bpcc1(?:0[1-9]|1[0-4])|bpce143)$/.test(k)){var c=k.slice(0,4)+"-"+k.slice(4);h="/ba-psychology/"+c+".html";lab="Continue with "+c.toUpperCase()}else if(/^m(?:pce)?\d{3}$/.test(k)){h="/mapc/";lab="Open your MAPC courses"}else if(/^bp[a-z]{1,3}\d{3}$/.test(k)){h="/ba-psychology/";lab="Open your BAPCH courses"}`
  + 'var card=el("div","igk-resume-card");card.appendChild(el("p","igk-resume-title","Continue where you left off"));'
  + 'card.appendChild(last?el("p","igk-resume-page",last.title):el("p","igk-resume-meta","You have marked "+done.count+" unit"+(done.count===1?"":"s")+" done on this device."));'
  + 'var a=el("a","igk-resume-link",lab),s=el("span",null," →");a.href=h;s.setAttribute("aria-hidden","true");a.appendChild(s);card.appendChild(a);m.appendChild(card);m.hidden=false}catch(e){}'
  + '})(document.currentScript.previousElementSibling)</script>';

// BAPCH hub. The /mapc/ card (common-chrome.js), inserted right after the p.intro this script sits in: the saved last study page, or
// with none, the BAPCH course (BPCC-101 to BPCC-114 and BPCE-143, the courses with unit notes) of the most recent unit marked done,
// linked to its course page as coursePage() does. `courses`: [{ code: 'BPCC-101', title }] from bapch-structure.json.
const BAPCH_MARK = 'data-bapch-continue';
const bapchContinueScript = courses => {
  const titles = JSON.stringify(Object.fromEntries(courses.map(c => [c.code.toLowerCase().replace('-', ''), `${c.code} · ${c.title}`]))).replaceAll('<', '\\u003c');
  return `<script ${BAPCH_MARK}>(function(s){` + LAST_PAGE_FN + DONE_UNITS_FN + EL_FN
    + `try{var T=${titles},last=lp(),h,x;`
    + String.raw`if(last){h=last.href;x=last.title}else{var k=du(/^(?:bpcc1(?:0[1-9]|1[0-4])|bpce143)$/).course;if(k){h="/ba-psychology/"+k.slice(0,4)+"-"+k.slice(4)+".html";x=T[k]||(k.slice(0,4)+"-"+k.slice(4)).toUpperCase()}}`
    + 'var p=s&&s.parentNode;if(!h||!p)return;var c=el("section","continue-card"),d=el("div"),a=el("a",null,"Continue studying");c.id="continue-reading";c.setAttribute("aria-label","Continue where you left off");'
    + 'd.appendChild(el("strong",null,"Continue where you left off"));d.appendChild(el("p",null,x));a.href=h;c.appendChild(d);c.appendChild(a);p.parentNode.insertBefore(c,p.nextSibling)}catch(e){}'
    + 'if(s)s.remove()})(document.currentScript)</script>';
};

// Idempotent. The card goes right after the hub's first p.intro, above the intro note, inside the first screen.
// The script sits INSIDE that p.intro (a script is phrasing content), never between it and its siblings: as a sibling it
// would break `.home-page .intro:has(+.intro-note)` (components.css) and any +/~/:nth-child rule for new and no-JS
// visitors. It runs while the parser still has the p open, inserts the card as the p's next sibling (the parser then
// appends p.intro-note after the card), and removes itself, so with JS the p holds only its own text again.
export function injectBapchContinue(html, courses, file) {
  if (html.includes(BAPCH_MARK)) return html;
  const main = html.indexOf('<main');
  const re = /<p class="intro">[\s\S]*?<\/p>/g;
  re.lastIndex = main;
  const m = main < 0 ? null : re.exec(html);
  if (!m || m.index > html.indexOf('</main>')) throw new Error(`${file}: no <p class="intro"> inside <main> for the Continue entry`);
  const at = m.index + m[0].length - '</p>'.length;
  return html.slice(0, at) + bapchContinueScript(courses) + html.slice(at);
}
