// Inline "Continue where you left off" scripts that run before first paint, right after their slot, so returning
// students see the entry in the first screen without a layout shift and new visitors see nothing new.
//   landingResumeTopScript()      / (scripts/build-landing.mjs): fills <section data-resume-top> at the top of the hero.
//   injectBapchContinue(html, …)  /ba-psychology/ (scripts/build-site.mjs): adds the /mapc/ .continue-card after p.intro.
// Read only: localStorage 'ignou-last-page' (common-chrome.js) and 'mapc-progress-local-v2' (unit-progress.js).
// Text from storage is only ever set with textContent; links are same-origin http(s) paths only.
// doneUnits() is extracted at build time from assets/js/resume-entry.js (single source of truth).
// lp() mirrors lastPage() in assets/js/resume-entry.js: keep them in step.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESUME_ENTRY_PATH = path.join(root, 'assets/js/resume-entry.js');

const LAST_PAGE_FN = String.raw`function lp(){try{var r=(localStorage.getItem("ignou-last-page")||"").trim();if(!r)return null;var url=r,t="";if(r[0]==="{"){var o=JSON.parse(r);if(!o||typeof o!=="object")return null;url=o.url||o.path||o.href||"";t=o.title||o.name||o.label||""}if(typeof url!=="string"||!(url=url.trim())||/^(javascript|data|vbscript):/i.test(url))return null;if(!/^https?:\/\//i.test(url)&&url[0]!=="/")url="/"+url;var u=new URL(url,location.href);if(!/^https?:$/.test(u.protocol)||u.origin!==location.origin)return null;return{href:u.pathname+u.search+u.hash,title:typeof t==="string"&&t.trim()?t.trim().slice(0,160):"Your last study page"}}catch(e){return null}}`;

// Extract doneUnits() from assets/js/resume-entry.js and verify it is self-contained in a clean vm context.
function loadDoneUnitsFn() {
  const src = readFileSync(RESUME_ENTRY_PATH, 'utf8');
  const m = src.match(/\/\/ @shared:doneUnits:start\s*\n([\s\S]*?)\n\s*\/\/ @shared:doneUnits:end/);
  if (!m) throw new Error('assets/js/resume-entry.js: missing @shared:doneUnits markers');
  const raw = m[1].trim();
  if (/\/\/|\/\*/.test(raw)) throw new Error('assets/js/resume-entry.js: comments are not allowed inside @shared:doneUnits');
  const compact = raw.replace(/\s*\n\s*/g, ' ').trim();
  if (!/^function doneUnits\(/.test(compact) || /<\/script/i.test(compact)) {
    throw new Error('scripts/resume-inline.mjs: unexpected @shared:doneUnits source');
  }
  const store = new Map([['mapc-progress-local-v2', JSON.stringify({
    m001: { 'unit-block-1-unit-1': { status: 'done', updated_at: '2026-12-01T00:00:00Z' }, 'unit-block-1-unit-2': { status: 'in-progress', updated_at: '2026-12-03T00:00:00Z' } },
    bpcc101: { 'unit-block-1-unit-1': { status: 'done', updated_at: '2026-12-02T00:00:00Z' } },
    bpce143: { 'unit-block-1-unit-2': { status: 'done', updated_at: '2026-12-04T00:00:00Z' } },
  })]]);
  const fn = vm.runInNewContext(`(${compact})`, { localStorage: { getItem: k => store.get(k) ?? null } }, { filename: 'doneUnits', timeout: 1000 });
  const all = fn();
  const bpcc = fn(/^bpcc1(?:0[1-9]|1[0-4])$/);
  const notes = fn(BAPCH_NOTES_RE);
  if (all.count !== 3 || all.course !== 'bpce143' || bpcc.count !== 1 || bpcc.course !== 'bpcc101' || notes.count !== 2 || notes.course !== 'bpce143') {
    throw new Error(`assets/js/resume-entry.js: doneUnits() self-test failed (${JSON.stringify({ all, bpcc, notes })})`);
  }
  return compact;
}

// BAPCH courses with unit notes (BPCC-101 to BPCC-114 and BPCE-141 to BPCE-143): the inline scripts use this regex as coursePage() does,
// so resume-entry.js's BAPCH_NOTES must be the same literal.
const BAPCH_NOTES_SRC = String.raw`/^(?:bpcc1(?:0[1-9]|1[0-4])|bpce14[1-3])$/`;
const BAPCH_NOTES_RE = /^(?:bpcc1(?:0[1-9]|1[0-4])|bpce14[1-3])$/;
{
  if (String(BAPCH_NOTES_RE) !== BAPCH_NOTES_SRC) throw new Error('scripts/resume-inline.mjs: BAPCH_NOTES_SRC and BAPCH_NOTES_RE differ');
  if (!readFileSync(RESUME_ENTRY_PATH, 'utf8').includes(`const BAPCH_NOTES = ${BAPCH_NOTES_SRC};`)) {
    throw new Error(`assets/js/resume-entry.js: BAPCH_NOTES must be ${BAPCH_NOTES_SRC} (same as the inline Continue scripts)`);
  }
  const ok = ['bpcc101', 'bpcc109', 'bpcc110', 'bpcc114', 'bpce141', 'bpce142', 'bpce143'], no = ['bpcc100', 'bpcc115', 'bpce140', 'bpce144', 'bpcg171', 'm001', 'xbpcc101'];
  if (!ok.every(k => BAPCH_NOTES_RE.test(k)) || no.some(k => BAPCH_NOTES_RE.test(k))) throw new Error('scripts/resume-inline.mjs: BAPCH_NOTES_RE self-test failed');
}

const DONE_UNITS_FN = loadDoneUnitsFn();

const EL_FN = 'function el(t,c,x){var n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n}';

// Landing page. Same card as fillReturning() in resume-entry.js, compact: the saved page title (or, with no saved
// page, the units-done line), the link and a small "My progress" link (/my-progress.html). Course links follow coursePage(); MAPC courses need window.IGNOU_COURSES
// (course-registry.js, deferred), so they start at /mapc/ and resume-entry.js refines the link once it runs.
export const landingResumeTopScript = () => '<script>(function(m){' + LAST_PAGE_FN + DONE_UNITS_FN + EL_FN
  + String.raw`try{var last=lp(),done=doneUnits();if(!m||!(last||done.count))return;var h="/coursework.html",lab="Continue studying",k=done.course;`
  + String.raw`if(last)h=last.href;else if(${BAPCH_NOTES_SRC}.test(k)){var c=k.slice(0,4)+"-"+k.slice(4);h="/ba-psychology/"+c+".html";lab="Continue with "+c.toUpperCase()}else if(/^m(?:pce)?\d{3}$/.test(k)){h="/mapc/";lab="Open your MAPC courses"}else if(/^bp[a-z]{1,3}\d{3}$/.test(k)){h="/ba-psychology/";lab="Open your BAPCH courses"}`
  + 'var card=el("div","igk-resume-card");card.appendChild(el("p","igk-resume-title","Continue where you left off"));'
  + 'card.appendChild(last?el("p","igk-resume-page",last.title):el("p","igk-resume-meta","You have marked "+done.count+" unit"+(done.count===1?"":"s")+" done on this device."));'
  + 'var a=el("a","igk-resume-link",lab),s=el("span",null," →"),row=el("p","igk-resume-links"),mp=el("a","igk-resume-mine","My progress");a.href=h;mp.href="/my-progress.html";s.setAttribute("aria-hidden","true");a.appendChild(s);row.appendChild(a);row.appendChild(mp);card.appendChild(row);m.appendChild(card);m.hidden=false}catch(e){}'
  + '})(document.currentScript.previousElementSibling)</script>';

// BAPCH hub. The /mapc/ card (common-chrome.js), inserted right after the p.intro this script sits in: the saved last study page, or
// with none, the BAPCH course (BPCC-101 to BPCC-114 and BPCE-141 to BPCE-143, the courses with unit notes) of the most recent unit marked done,
// linked to its course page as coursePage() does. `courses`: [{ code: 'BPCC-101', title }] from bapch-structure.json.
const BAPCH_MARK = 'data-bapch-continue';
const bapchContinueScript = courses => {
  const titles = JSON.stringify(Object.fromEntries(courses.map(c => [c.code.toLowerCase().replace('-', ''), `${c.code} · ${c.title}`]))).replaceAll('<', '\\u003c');
  return `<script ${BAPCH_MARK}>(function(s){` + LAST_PAGE_FN + DONE_UNITS_FN + EL_FN
    + `try{var T=${titles},last=lp(),h,x;`
    + String.raw`if(last){h=last.href;x=last.title}else{var k=doneUnits(${BAPCH_NOTES_SRC}).course;if(k){h="/ba-psychology/"+k.slice(0,4)+"-"+k.slice(4)+".html";x=T[k]||(k.slice(0,4)+"-"+k.slice(4)).toUpperCase()}}`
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
