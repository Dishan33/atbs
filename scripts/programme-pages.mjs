// Structure-only programmes (BAPCH, MAEG): course list, hub pages and course pages.
//
// A programme in data/programmes.json with a `structure` field gets its courses from
// that file (data/programmes/<slug>-structure.json, the researched official structure;
// see docs/programmes/). Those courses have no block PDFs, no coursework catalogue
// entry and no unit pages: they are marked `structureOnly` and link (`href`) to a
// course page generated here. build-registry.mjs adds every page to its GENERATED
// outputs, so `node scripts/build-registry.mjs --check` covers them.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { shareLink } from './discovery.mjs';

const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const SITE_NAME = 'igknow';
const SITE_ORIGIN = String(JSON.parse(readFileSync(new URL('../data/programmes.json', import.meta.url), 'utf8')).site?.canonicalOrigin || 'https://igknow.com').replace(/\/+$/, '');
export const DISCLAIMER = 'Independent study aid. Not affiliated with IGNOU.';
const NEW_TAB = '<span class="visually-hidden"> (opens in a new tab)</span><span class="ct-ext" aria-hidden="true"> ↗</span>';
const fit = (s, max) => s.length <= max ? s : s.slice(0, max - 1).replace(/[\s,;:·—–-]+\S*$/, '') + '…';

// Display clean-up only: collapse whitespace, drop a leading "Block-N"/"Unit-N" label
// (the number is shown separately) and capitalise the first letter. Spelling and
// wording stay exactly as published.
export function tidyTitle(value) {
  let title = String(value).replace(/\s+/g, ' ').trim();
  title = title.replace(/^(?:block|unit)[\s-]*\d+[a-z]?\s*[:.\-–—]?\s+/i, '');
  return title.charAt(0).toUpperCase() + title.slice(1);
}

// A link URL for a generated file: folder index pages are addressed as the folder.
export const pageUrl = file => file === 'index.html' ? 'index.html' : file.replace(/(^|\/)index\.html$/, '$1');

// Relative href from one generated file to another registry path (root-relative, unencoded).
export function relativeHref(fromFile, target) {
  const fromDir = path.posix.dirname(fromFile);
  const [file, hash] = target.split('#');
  let rel = path.posix.relative(fromDir === '.' ? '' : fromDir, file) || '';
  if (file.endsWith('/') && rel && !rel.endsWith('/')) rel += '/';
  if (!rel) rel = './';
  return encodeURI(rel) + (hash ? `#${hash}` : '');
}

const isStructureCourse = course => !!course.structureOnly;

// Unit study notes written for a structure-only course live at <folder>/<code>/block-B-unit-U.html.
// When such a page exists, the course page links the unit to it instead of to eGyanKosh (the block
// header and the unit page itself keep the eGyanKosh links).
const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const unitPageFile = (programme, course, block, unit) => `${programme.folder}/${course.code.toLowerCase()}/block-${block}-unit-${unit}.html`;
const hasUnitPage = (programme, course, block, unit) => existsSync(path.join(REPO_ROOT, unitPageFile(programme, course, block, unit)));
// Handbook study notes for a course with no blocks (BPCE-144: IGNOU's Handbook on Dissertation) live at
// <folder>/<code>/handbook.html. Returns { href, title } (title from the page's <h1>) or null.
export const handbookPageFile = (programme, code) => `${programme.folder}/${code.toLowerCase()}/handbook.html`;
function handbookInfo(programme, code) {
  const file = handbookPageFile(programme, code);
  if (!existsSync(path.join(REPO_ROOT, file))) return null;
  const h1 = readFileSync(path.join(REPO_ROOT, file), 'utf8').match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1].replace(/<[^>]*>/g, '').trim();
  if (!h1) throw new Error(`${file}: no <h1> for the handbook title`);
  return { href: file, title: h1 };
}
const unitNotesComplete = (programme, course) => {
  const units = course.blockList.flatMap(b => (b.units || []).map(u => [b.block, u.unit]));
  return units.length > 0 && units.every(([b, u]) => hasUnitPage(programme, course, b, u));
};

// Past-paper (PYQ) analysis of a structure-only course: written by scripts/build_pyq_analysis.py
// (scripts/pyq_bapch.py) to <folder>/<code>-pyq.html from the course's verified records in
// coursework/papers.json. Returns null when the course has no verified papers.
const SHORT_MONTH = { June: 'Jun', December: 'Dec' };
const shortSession = session => session.replace(/^(\w+)/, m => SHORT_MONTH[m] ?? m);
const sessionOrder = session => { const [m, y] = session.split(' '); return Number(y) * 12 + (m === 'June' ? 6 : 12); };
export const pyqFile = (programme, code) => `${programme.folder}/${code.toLowerCase()}-pyq.html`;
function pyqInfo(programme, code, papers) {
  const list = papers[code];
  if (!list?.length) return null;
  const sessions = list.map(p => p.session).sort((a, b) => sessionOrder(a) - sessionOrder(b));
  return { href: pyqFile(programme, code), papers: list.length, first: shortSession(sessions[0]), last: shortSession(sessions.at(-1)),
    firstKey: { label: shortSession(sessions[0]), order: sessionOrder(sessions[0]) }, lastKey: { label: shortSession(sessions.at(-1)), order: sessionOrder(sessions.at(-1)) } };
}

// Read programme.structure and build registry course objects from it.
export function expandStructure(programme, root) {
  if (!programme.structure) return programme;
  const data = JSON.parse(readFileSync(path.join(root, programme.structure), 'utf8'));
  const papers = JSON.parse(readFileSync(path.join(root, 'coursework/papers.json'), 'utf8'));
  if (data.programme !== programme.code) throw new Error(`${programme.structure}: programme ${data.programme} does not match ${programme.code}`);
  const courses = data.courses.map(source => {
    const code = source.code;
    const slug = code.toLowerCase().replace(/[^a-z0-9]/g, '');
    const blocks = source.blocks || [];
    const units = blocks.reduce((n, b) => n + (b.units?.length || 0), 0);
    const semester = source.semester;
    const year = source.year;
    const group = semester ? `semester-${semester}` : `year-${year}`;
    const dse = source.type === 'dse';
    const compulsory = source.compulsory === true;
    let description;
    // Hub card line: keep it to one line on a 360 px phone (about 37 characters); see the
    // body.programme-hub .course p rule in assets/css/components.css.
    const handbook = blocks.length ? null : handbookInfo(programme, code);
    if (handbook) description = `${source.credits} credits · ${handbook.title}`;
    else if (!blocks.length) description = `${source.credits} credits · no blocks on eGyanKosh`;
    else if (programme.slug === 'meg') description = `${source.credits} credits · ${blocks.length} blocks${source.egyankoshUrl ? '' : ' · not on eGyanKosh'}`;
    else description = `${source.credits} credits · ${blocks.length} blocks · ${units} units`;
    const pyq = pyqInfo(programme, code, papers);
    if (pyq) description += ' · PYQs';
    return {
      code, slug,
      title: source.title,
      cardTitle: source.title,
      ...(dse ? { badge: 'DSE' } : compulsory ? { badge: 'Compulsory' } : {}),
      ...(semester ? { semester } : {}),
      ...(year ? { year } : {}),
      group,
      type: dse ? 'elective' : (compulsory || source.type === 'core') ? 'core' : 'elective',
      structureOnly: true,
      href: `${programme.folder}/${code.toLowerCase()}.html`,
      credits: source.credits,
      creditsSource: { url: programme.sources[programme.creditsSource].url, label: programme.sources[programme.creditsSource].label },
      egyankoshUrl: source.egyankoshUrl ?? null,
      ...(source.note ? { note: source.note } : {}),
      compulsory,
      blockList: blocks,
      ...(handbook ? { handbook } : {}),
      pyq,
      home: { description, cta: 'Open course page' },
    };
  });
  return { ...programme, courses };
}

// ---------- shared bits ----------

// Inline citations use a source's `short` label; lists use the full `label`.
function sourceLinks(programme, ids, short = true) {
  return ids.map(id => {
    const s = programme.sources[id];
    if (!s) throw new Error(`${programme.code}: unknown source ${id}`);
    return `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(short && s.short ? s.short : s.label)}${NEW_TAB}</a>`;
  }).join('; ');
}

export function programmePicker(registry, current, fromFile) {
  if (registry.programmes.length < 2) return '';
  const links = registry.programmes.map(p => {
    const here = p.code === current.code;
    // A programme homed at index.html would be the site root; MAPC lives at mapc/index.html (/mapc/).
    const href = p.homePage === 'index.html' ? '/' : relativeHref(fromFile, pageUrl(p.homePage));
    return `<a href="${escapeHtml(href)}"${here ? ' aria-current="page"' : ''}>${escapeHtml(p.shortName ?? p.code)}</a>`;
  });
  return `    <nav class="programme-picker" aria-label="Programmes">${links.join('')}</nav>`;
}

// Extra hub sections (facts before the course groups, status and sources after).
export function hubFacts(programme) {
  if (!programme.facts?.length) return [];
  const rows = programme.facts.map(f => `<div><dt>${escapeHtml(f.label)}</dt><dd>${escapeHtml(f.value)} <span class="fact-source">Source: ${sourceLinks(programme, f.sources)}${f.sourceNote ? `, ${escapeHtml(f.sourceNote)}` : ''}</span></dd></div>`);
  return [
    '    <section class="programme-facts" aria-labelledby="programme-facts-h">',
    '    <h2 class="label" id="programme-facts-h">Programme at a glance</h2>',
    `    <dl class="facts">${rows.join('')}</dl>`,
    ...(programme.structureNote ? [`    <p class="programme-note">${escapeHtml(programme.structureNote)}</p>`] : []),
    '    </section>',
  ];
}

// Hub lead line. When the programme has verified past-paper analysis it opens with the counts from
// coursework/papers.json (via course.pyq); a note that notes/revision tools are missing is kept only
// while no course of the programme has a study desk.
export function hubIntroNote(programme) {
  const note = escapeHtml(programme.page.introNote);
  const withPyq = programme.courses.filter(c => c.pyq);
  if (!withPyq.length) return note;
  const papers = withPyq.reduce((n, c) => n + c.pyq.papers, 0);
  const first = withPyq.map(c => c.pyq.firstKey).sort((a, b) => a.order - b.order)[0];
  const last = withPyq.map(c => c.pyq.lastKey).sort((a, b) => b.order - a.order)[0];
  const kind = withPyq.every(c => c.type === 'core') ? 'core courses' : 'courses';
  const codes = withPyq.map(c => c.code);
  const range = codes.length > 2 ? `${codes[0]} to ${codes.at(-1)}` : listCodes(codes);
  const noDesks = programme.courses.every(c => c.structureOnly);
  const notes = notesSummary(programme);
  const notesSentence = notes ? ` ${escapeHtml(notes.lead)}${notes.covering ? `, covering all ${programme.courses.length} courses,` : ''} are linked from each course page.`
    : noDesks ? ` Notes and revision tools for ${escapeHtml(programme.code)} courses are not available yet.` : '';
  return `<strong>Past-paper analysis for ${withPyq.length} ${kind}</strong> (${escapeHtml(range)}), counted unit by unit from ${papers} official IGNOU term-end papers, ${escapeHtml(first.label)} to ${escapeHtml(last.label)}. `
    + `Course outlines and study planners for all ${programme.courses.length} courses.${notesSentence}`;
}

// Courses whose every unit has a notes page (same test the course pages use to link units to notes), and
// courses with no blocks whose handbook has a notes page. Ranges are per course type ("BPCC-101 to BPCC-114
// and BPCE-141 to BPCE-143"). `lead` is "Unit notes for … (…) and <handbook> study notes for <code>".
export function notesSummary(programme) {
  const structured = programme.courses.filter(c => isStructureCourse(c) && c.blockList.length);
  const withNotes = structured.filter(c => unitNotesComplete(programme, c));
  const handbooks = programme.courses.filter(c => isStructureCourse(c) && c.handbook);
  if (!withNotes.length && !handbooks.length) return null;
  const range = codes => codes.length > 2 ? `${codes[0]} to ${codes.at(-1)}` : listCodes(codes);
  const types = [...new Set(withNotes.map(c => c.type))];
  const ranges = listCodes(types.map(t => range(withNotes.filter(c => c.type === t).map(c => c.code))));
  const n = withNotes.length;
  const kind = withNotes.every(c => c.type === 'core') ? (n === 1 ? 'core course' : 'core courses') : (n === 1 ? 'course' : 'courses');
  const units = !n ? '' : n === structured.length && n > 1 ? `all ${n} block-based courses` : `the ${n} ${kind}`;
  const hb = listCodes(handbooks.map(c => `${c.handbook.title} study notes for ${c.code}`));
  return {
    units: units && `Unit notes for ${units} (${ranges})`,
    handbooks: hb,
    lead: [units && `Unit notes for ${units} (${ranges})`, hb].filter(Boolean).join(' and '),
    covering: n + handbooks.length === programme.courses.length,
    unitCourses: n,
    handbookCodes: handbooks.map(c => c.code),
  };
}

const listCodes = codes => codes.length < 3 ? codes.join(' and ') : `${codes.slice(0, -1).join(', ')} and ${codes.at(-1)}`;

export function hubFooter(programme) {
  if (!programme.status) return [];
  const list = items => `<ul>${items.map(i => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`;
  const withPyq = programme.courses.filter(c => c.pyq);
  const notes = notesSummary(programme);
  const now = [
    ...programme.status.now,
    ...(notes?.units ? [`${notes.units}, linked from each course page.`] : []),
    ...(notes?.handbooks ? [`${notes.handbooks}${notes.covering ? `, so all ${programme.courses.length} ${programme.code} courses have notes` : ', linked from its course page'}.`] : []),
    ...(withPyq.length ? [`Past-paper analysis for ${listCodes(withPyq.map(c => c.code))}, counted from official IGNOU term-end papers.`] : []),
  ];
  return [
    '    <section class="programme-status" aria-labelledby="programme-status-h">',
    '    <h2 class="label" id="programme-status-h">What is here now, and what is coming</h2>',
    `    <div class="status-grid"><div class="card"><h3>Here now</h3>${list(now)}</div><div class="card"><h3>Coming later</h3>${list(programme.status.later)}</div></div>`,
    '    </section>',
    '    <section class="programme-sources" aria-labelledby="programme-sources-h">',
    '    <h2 class="label" id="programme-sources-h">Sources</h2>',
    `    <ul class="source-row">${programme.sourceRow.map(id => `<li>${sourceLinks(programme, [id], false)}</li>`).join('')}</ul>`,
    `    <p class="programme-note">${escapeHtml(programme.status.disclaimer)} ${DISCLAIMER}</p>`,
    '    </section>',
  ];
}

// ---------- hub page ----------

const HUB_START = '<!-- registry:start · generated by scripts/build-registry.mjs from data/programmes.json; edit the data, not this block -->';
const HUB_END = '<!-- registry:end -->';

export function renderHubPage(programme, region) {
  const meta = programmePageMeta(programme);
  let bodyRegion = region;
  if (programme.slug === 'bapch' && !bodyRegion.includes('class="igk-share')) {
    const share = shareLink({
      code: programme.code,
      text: `IGNOU ${programme.shortName} – free ${notesSummary(programme)?.covering ? 'notes, ' : ''}course outlines, study planners and past papers`,
      url: `${SITE_ORIGIN}/${pageUrl(programme.homePage)}`,
    });
    bodyRegion = bodyRegion.replace(/(<p class="hero-links">[\s\S]*?<\/p>)/, `$1\n    ${share}`);
  }
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#101827">
  <title>${escapeHtml(meta.title)}</title>
  <meta name="description" content="${escapeHtml(meta.description)}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
</head>
<body class="home-page programme-hub">
  <main>
    ${HUB_START}
${bodyRegion}
    ${HUB_END}
  </main>
</body>
</html>
`;
}

// ---------- course page ----------

function courseFacts(programme, course) {
  const facts = [];
  if (course.semester) facts.push(`Semester ${course.semester}`);
  if (course.year) facts.push(`Year ${course.year}`);
  if (programme.slug === 'bapch') facts.push(course.badge === 'DSE' ? 'Discipline Specific Elective' : 'Core course');
  else facts.push(course.compulsory ? 'Compulsory' : `Optional: choose from the Year ${course.year} list`);
  facts.push(`${course.credits} credits`);
  const blocks = course.blockList.length;
  if (blocks) facts.push(`${blocks} blocks`);
  const units = course.blockList.reduce((n, b) => n + (b.units?.length || 0), 0);
  if (units) facts.push(`${units} units`);
  return facts;
}

// Block anchors: "block-3a"; a repeated label (MEG-19 has two "Block 7") gets "-2".
function blockIds(blocks) {
  const seen = new Map();
  return blocks.map(b => {
    const base = `block-${String(b.block).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  });
}

const isPracticalBlock = b => !b.units?.length && /practical/i.test(b.title);

function renderBlocks(programme, course) {
  const ids = blockIds(course.blockList);
  if (programme.slug === 'meg') {
    const items = course.blockList.map((b, i) => `<li id="${ids[i]}"><span class="ct-unit-no">Block ${escapeHtml(b.block)}</span> ${escapeHtml(tidyTitle(b.title))}</li>`).join('');
    return `<p>Block titles as listed in the MAEG Programme Guide. The guide does not list units, so none are shown here.</p>${course.egyankoshUrl ? `<p class="ct-block-meta"><a href="${escapeHtml(course.egyankoshUrl)}" target="_blank" rel="noopener">${escapeHtml(course.code)} study material on eGyanKosh${NEW_TAB}</a></p>` : ''}<ol class="ct-units ct-block-list">${items}</ol>`;
  }
  return course.blockList.map((b, i) => {
    const heading = `<h3 id="${ids[i]}-h">Block ${escapeHtml(b.block)}: ${escapeHtml(tidyTitle(b.title))}</h3>`;
    const meta = b.egyankoshUrl ? `<p class="ct-block-meta"><a href="${escapeHtml(b.egyankoshUrl)}" target="_blank" rel="noopener">Block ${escapeHtml(b.block)} on eGyanKosh${NEW_TAB}</a></p>` : '';
    let inner;
    if (b.units?.length) {
      inner = `<ol class="ct-units">${b.units.map(u => {
        const label = `<span class="ct-unit-no">Unit ${escapeHtml(u.unit)}</span> ${escapeHtml(tidyTitle(u.title))}`;
        if (hasUnitPage(programme, course, b.block, u.unit)) return `<li><a href="${escapeHtml(relativeHref(course.href, unitPageFile(programme, course, b.block, u.unit)))}">${label}</a></li>`;
        return `<li>${u.egyankoshUrl ? `<a href="${escapeHtml(u.egyankoshUrl)}" target="_blank" rel="noopener">${label}${NEW_TAB}</a>` : label}</li>`;
      }).join('')}</ol>`;
    } else if (isPracticalBlock(b)) {
      inner = '<p class="ct-practical">Practical block: guidelines for the practical component. eGyanKosh lists no units for this block.</p>';
    } else {
      inner = '<p class="ct-note">eGyanKosh lists no units for this block.</p>';
    }
    return `<section class="ct-block" id="${ids[i]}" aria-labelledby="${ids[i]}-h">${heading}${meta}${inner}</section>`;
  }).join('');
}

function renderChecklist(programme, course) {
  if (!course.blockList.length) return '';
  const ids = blockIds(course.blockList);
  const items = course.blockList.map((b, i) => {
    const units = b.units?.length ? ` (${b.units.length} unit${b.units.length > 1 ? 's' : ''})` : isPracticalBlock(b) ? ' (practical)' : '';
    const id = `check-${ids[i]}`;
    return `<li><input type="checkbox" id="${id}" data-key="${ids[i]}"><label for="${id}">Block ${escapeHtml(b.block)}: ${escapeHtml(tidyTitle(b.title))}${units}</label></li>`;
  }).join('');
  return `<h3>Block checklist</h3><p class="ct-note">Tick a block when you have finished reading it. Your progress saves in this browser. Sign in with Google to sync it across your devices.</p><ul class="ct-checklist" data-checklist="${escapeHtml(course.slug)}" data-programme="${escapeHtml(programme.slug)}">${items}</ul><p><button type="button" class="ct-print" hidden>Print this checklist</button></p>`;
}

// Inline, dependency-free: restores and saves ticks in localStorage under one key.
const CHECKLIST_SCRIPT = '<script>(()=>{const list=document.querySelector("[data-checklist]");if(!list)return;const KEY="ignou-block-checklist-v1",id=list.dataset.checklist,prog=list.dataset.programme||"";let all={};try{all=JSON.parse(localStorage.getItem(KEY)||"{}")||{}}catch{}const mine=all[id]||{};list.querySelectorAll("input[data-key]").forEach(box=>{box.checked=!!mine[box.dataset.key];box.addEventListener("change",()=>{let next={};try{next=JSON.parse(localStorage.getItem(KEY)||"{}")||{}}catch{}const row=next[id]||{};if(box.checked)row[box.dataset.key]=1;else delete row[box.dataset.key];next[id]=row;try{localStorage.setItem(KEY,JSON.stringify(next))}catch{}if(box.checked){if(window.igkTrack)window.igkTrack("progress_save",{tool:"checklist",programme:prog,course:id});try{dispatchEvent(new CustomEvent("igk:action",{detail:{type:"progress_save",tool:"checklist",programme:prog,course:id}}))}catch{}}})});const print=document.querySelector(".ct-print");if(print){print.hidden=false;const root=document.documentElement;addEventListener("afterprint",()=>root.classList.remove("print-checklist"));print.addEventListener("click",()=>{root.classList.add("print-checklist");window.print()})}})();</script>';

export function renderCoursePage(programme, course) {
  const meta = programmePageMeta(programme, course);
  const file = course.href;
  const hub = relativeHref(file, pageUrl(programme.homePage));
  const facts = courseFacts(programme, course);
  const hours = course.credits * programme.hoursPerCredit;
  const toc = [['overview', 'Overview'], ['blocks', 'Blocks and units'], ['planner', 'Study planner'], ...(course.pyq ? [['past-papers', 'Past-paper analysis']] : []), ['coming-soon', 'Coming soon'], ['sources', 'Official sources']];
  let body = '';
  // Overview
  let overview;
  if (!course.blockList.length && course.handbook) {
    overview = `<p>${escapeHtml(course.code)} ${escapeHtml(course.title)} has no blocks or units on eGyanKosh. IGNOU publishes the official ${escapeHtml(course.handbook.title)} for this course on eGyanKosh, IGNOU's official repository of study material. Study notes for the handbook are available on this site: objectives, synopsis and dissertation format, submission, evaluation, ethics, FAQs and appendices, with a link to the handbook on eGyanKosh.</p>`;
  } else if (!course.blockList.length) {
    overview = `<p>${escapeHtml(course.code)} ${escapeHtml(course.title)} has no blocks or units on eGyanKosh. ${course.note ? escapeHtml(course.note) + ' ' : ''}Open the eGyanKosh page below for what IGNOU has published for this course.</p>`;
  } else if (programme.slug === 'meg') {
    overview = `<p>This page lists the blocks of ${escapeHtml(course.code)} as published in the MAEG Programme Guide${course.egyankoshUrl ? ', with a link to the official study material on eGyanKosh' : ''}.</p>`;
    if (!course.egyankoshUrl) overview += `<p class="ct-empty">No study material (SLM) for ${escapeHtml(course.code)} is on eGyanKosh yet. The block titles below come from the Programme Guide only.</p>`;
  } else if (unitNotesComplete(programme, course)) {
    overview = `<p>This page lists the blocks and units of ${escapeHtml(course.code)} as published on eGyanKosh, IGNOU's official repository of study material. Each block links to its eGyanKosh page, and each unit links to its study notes page: objectives, study notes, the IGNOU summary and key words, the unit's self-assessment questions and a link to the unit on eGyanKosh.</p>`;
  } else {
    overview = `<p>This page lists the blocks and units of ${escapeHtml(course.code)} as published on eGyanKosh, IGNOU's official repository of study material. Each block and unit links to its eGyanKosh page.</p>`;
  }
  if (programme.slug === 'meg') overview += `<p>${course.compulsory ? `${escapeHtml(course.code)} is the compulsory course in Year 1.` : `In Year ${course.year} you choose ${course.year === 1 ? 'any four courses from the Year 1 list, alongside the compulsory MEG-05' : 'any five courses from the Year 2 list'}.`} <span class="ct-note">Source: ${sourceLinks(programme, ['programmeGuidePdf'])}</span></p>`;
  body += section('overview', 'Overview', overview);
  // Blocks
  const handbookHref = course.handbook ? escapeHtml(relativeHref(file, course.handbook.href)) : '';
  const handbookLink = course.handbook ? `<a href="${handbookHref}">${escapeHtml(course.handbook.title)} — study notes</a>` : '';
  body += section('blocks', 'Blocks and units', course.blockList.length ? renderBlocks(programme, course)
    // Keeps the "No blocks or units are published" notice (scripts/check-programmes.mjs) and links the handbook notes.
    : course.handbook ? `<p>No blocks or units are published for ${escapeHtml(course.code)} on eGyanKosh. IGNOU publishes the official ${escapeHtml(course.handbook.title)} instead.</p><ul class="ct-links"><li>${handbookLink}</li>${course.egyankoshUrl ? `<li><a href="${escapeHtml(course.egyankoshUrl)}" target="_blank" rel="noopener">${escapeHtml(course.handbook.title)} on eGyanKosh${NEW_TAB}</a> <span class="ct-note">official IGNOU handbook</span></li>` : ''}</ul>`
    : `<p class="ct-empty">No blocks or units are published for ${escapeHtml(course.code)} on eGyanKosh${course.note ? ` (${escapeHtml(course.note.replace(/\.+$/, ''))})` : ''}.</p>`);
  // Planner
  let planner = `<p>IGNOU counts one credit as ${programme.hoursPerCredit} hours of study, so this ${course.credits}-credit course means about <strong>${hours} hours</strong> of study in total. <span class="ct-note">Source: ${sourceLinks(programme, programme.hoursSources)}${programme.hoursSourceNote ? `, ${escapeHtml(programme.hoursSourceNote)}` : ''}</span></p>`;
  if (programme.evaluationNote) planner += `<p>${escapeHtml(programme.evaluationNote.text)} <span class="ct-note">Source: ${sourceLinks(programme, programme.evaluationNote.sources)}</span></p>`;
  planner += renderChecklist(programme, course);
  body += section('planner', 'Study planner', planner);
  // Past-paper analysis (only when verified papers exist)
  if (course.pyq) {
    const { papers, first, last } = course.pyq;
    const href = relativeHref(file, course.pyq.href);
    body += section('past-papers', 'Past-paper analysis', `<p>Which units the term-end exams asked about, counted from ${papers} official IGNOU ${escapeHtml(course.code)} question papers (${escapeHtml(first)} to ${escapeHtml(last)}). Every question links to its official PDF, and sessions whose paper could not be found are listed.</p><p class="ct-cta"><a href="${escapeHtml(href)}">Open the ${escapeHtml(course.code)} past-paper analysis</a></p>`);
  }
  // Coming soon
  if (programme.slug === 'bapch' && unitNotesComplete(programme, course)) {
    const units = course.blockList.reduce((n, b) => n + (b.units?.length || 0), 0);
    const missing = course.pyq ? 'Flashcards, revision sheets and assignment guides' : 'Flashcards, revision sheets, past-paper analysis and assignment guides';
    body += section('coming-soon', 'Coming soon', `<div class="ct-empty"><p>Unit notes for all ${units} units of ${escapeHtml(course.code)} are now available: open any unit above. ${missing} for ${escapeHtml(course.code)} are not available on this site yet. We add them only when they can be built from official sources.</p><p>Read the official material linked on this page alongside the notes, and check assignments and exam notices on ignou.ac.in.</p></div>`);
  } else if (course.handbook) {
    const missing = course.pyq ? 'Flashcards, revision sheets and assignment guides' : 'Flashcards, revision sheets, past-paper analysis and assignment guides';
    body += section('coming-soon', 'Coming soon', `<div class="ct-empty"><p>Study notes for the ${escapeHtml(course.handbook.title)} are now available: open ${handbookLink}. ${missing} for ${escapeHtml(course.code)} are not available on this site yet. We add them only when they can be built from official sources.</p><p>Read the official handbook linked on this page alongside the notes, and check assignments and exam notices on ignou.ac.in.</p></div>`);
  } else {
    const missing = course.pyq ? 'Study notes, flashcards, revision sheets and assignment guides' : 'Study notes, flashcards, revision sheets, past-paper analysis and assignment guides';
    body += section('coming-soon', 'Coming soon', `<div class="ct-empty"><p>${missing} for ${escapeHtml(course.code)} are not available on this site yet. We add them only when they can be built from official sources.</p><p>Until then, read the official material linked on this page and check assignments and exam notices on ignou.ac.in.</p></div>`);
  }
  // Sources
  const sources = [];
  if (course.egyankoshUrl) sources.push(`<li><a href="${escapeHtml(course.egyankoshUrl)}" target="_blank" rel="noopener">${escapeHtml(course.code)} on eGyanKosh${NEW_TAB}</a> <span class="ct-note">official study material${programme.slug === 'bapch' ? ' (blocks and units)' : ''}</span></li>`);
  else sources.push(`<li>${escapeHtml(course.code)}: no eGyanKosh course page yet.</li>`);
  for (const id of programme.courseSources) {
    const s = programme.sources[id];
    sources.push(`<li><a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.label)}${NEW_TAB}</a></li>`);
  }
  body += section('sources', 'Official sources', `<ul class="ct-links">${sources.join('')}</ul><p class="ct-note">${escapeHtml(programme.courseSourceNote)} ${DISCLAIMER}</p>`);

  const tocHtml = `<nav class="ct-toc" aria-label="On this page"><ul>${toc.map(([id, label]) => `<li><a href="#${id}">${escapeHtml(label)}</a></li>`).join('')}</ul></nav>`;
  const shareHtml = programme.slug === 'bapch'
    ? shareLink({
        code: course.code,
        text: `IGNOU ${course.code} ${course.title} – free ${{ 'outline and unit notes': 'unit notes, course outline', 'outline and handbook notes': 'handbook notes, course outline' }[courseTitleKind(programme, course)] ?? 'course outline'}${course.pyq ? ', study planner and past papers' : ' and study planner'}`,
        url: `${SITE_ORIGIN}/${course.href}`,
      })
    : '';
  const head = `<header class="ct-head"><p class="ct-kicker">${escapeHtml(programme.code)} · ${escapeHtml(course.code)}</p><h1>${escapeHtml(course.title)}</h1><p class="ct-facts">${escapeHtml(facts.join(' · '))}</p>${tocHtml}${shareHtml}</header>`;
  const crumbs = `<nav class="ct-crumbs" aria-label="Breadcrumb"><a href="${escapeHtml(hub)}">${escapeHtml(programme.code)}</a> <span aria-hidden="true">/</span> <span aria-current="page">${escapeHtml(course.code)}</span></nav>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(meta.title)}</title>
<meta name="description" content="${escapeHtml(meta.description)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="../assets/fonts/bricolage-grotesque-var-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../assets/css/tokens.css"><link rel="stylesheet" href="../assets/css/components.css">
<link rel="stylesheet" href="../assets/css/course-template.css">
</head><body class="course-template programme-course">
<main id="content" class="ct-main ct-wide">
${crumbs}
${head}
${body}</main>
${course.blockList.length ? CHECKLIST_SCRIPT : ''}
</body></html>
`;
}

function section(id, heading, inner) {
  return `<section class="ct-section" id="${id}" aria-labelledby="${id}-h"><h2 id="${id}-h">${escapeHtml(heading)}</h2>${inner}</section>\n`;
}

// Title, description and JSON-LD inputs for a hub (course omitted) or a course page.
// Used by the generator (<title>, <meta description>) and by scripts/seo.mjs.
export function programmePageMeta(programme, course) {
  if (!course) {
    return {
      title: `${programme.page.metaTitle} | ${SITE_NAME}`,
      description: fit(programme.page.metaDescription, 160),
    };
  }
  const where = course.semester ? `semester ${course.semester}` : `year ${course.year}`;
  const what = programme.slug === 'meg' ? 'official block list' : course.blockList.length ? 'official blocks and units' : 'official course status';
  let description = `IGNOU ${course.code} ${course.title} (${programme.code}, ${where}): ${what}, eGyanKosh links and a ${course.credits * programme.hoursPerCredit}-hour study planner.`;
  if (description.length > 160) description = `IGNOU ${course.code} ${course.title} (${programme.code}): ${what}, eGyanKosh links and a study planner.`;
  return { title: courseTitle(programme, course), description: fit(description, 160) };
}

// Course page <title>, at most COURSE_TITLE_MAX characters with the " | igknow" suffix (scripts/seo.mjs TITLE_MAX).
// A course page that links unit or handbook notes for the whole course (courseTitleKind) leads with what students
// search: "IGNOU CODE Notes & PYQs: Title" (with past papers) or "IGNOU CODE Notes: Title"; when the course title
// does not fit whole or cut at a natural break, the name is dropped ("IGNOU CODE Notes & PYQs"), never cut mid-phrase.
// Other courses (MEG, BAPCH courses without notes): "IGNOU CODE Title: course outline", the title shortened at a
// natural break, then on a word boundary, then dropped (the code and programme stay).
export const COURSE_TITLE_MAX = 60;
function courseTitle(programme, course) {
  const suffix = ` | ${SITE_NAME}`;
  const fits = t => (t + suffix).length <= COURSE_TITLE_MAX;
  const head = course.title.split(/:|,|;| [–—-] | \(/)[0].trim();
  const names = [...new Set([course.title, head])];
  const kind = courseTitleKind(programme, course);
  if (kind !== 'course outline') {
    const pick = [
      ...(course.pyq ? names.map(n => `IGNOU ${course.code} Notes & PYQs: ${n}`) : []),
      ...names.map(n => `IGNOU ${course.code} Notes: ${n}`),
    ].find(fits) ?? `IGNOU ${course.code} ${course.pyq ? 'Notes & PYQs' : kind === 'outline and handbook notes' ? 'Handbook Notes' : 'Unit Notes'}`;
    return `${pick}${suffix}`;
  }
  const make = t => `IGNOU ${course.code} ${t}: course outline`;
  const room = COURSE_TITLE_MAX - suffix.length - make('').length;
  const cut = (s, max) => { let out = ''; for (const w of s.split(/\s+/)) { const next = out ? `${out} ${w}` : w; if (next.length + 1 > max) break; out = next; } out = out.replace(/(?:[\s,;:·—–-]+|\s+(?:and|or|of|the|in|to|for|a|an|with|on|at|by|from|&))+$/i, ''); return out ? `${out}…` : ''; };
  const pick = [course.title, head.length <= room ? head : '', cut(course.title, room)].filter(Boolean).map(make).find(fits)
    ?? `IGNOU ${course.code}: ${programme.code} course outline`;
  return `${pick}${suffix}`;
}

// What a structure-only course page offers, for its <title> (courseTitle: "Notes" when it links notes), share text
// and Course JSON-LD description: "course outline" alone, or with the unit / handbook notes it links to (only when every unit has a notes page,
// or the handbook notes exist).
export function courseTitleKind(programme, course) {
  if (programme.slug !== 'bapch') return 'course outline';
  if (course.blockList.length && unitNotesComplete(programme, course)) return 'outline and unit notes';
  if (!course.blockList.length && course.handbook) return 'outline and handbook notes';
  return 'course outline';
}

// PYQ analysis pages of structure-only courses (written by scripts/build_pyq_analysis.py, not here): [file, programme, course].
export function programmePyqPages(registry) {
  return registry.programmes.filter(p => p.structure).flatMap(p => p.courses.filter(c => c.pyq).map(c => [c.pyq.href, p, c]));
}

// Every generated file for structure-only programmes: [file, programme, course?].
export function programmePages(registry) {
  const pages = [];
  for (const programme of registry.programmes) {
    if (!programme.structure) continue;
    pages.push([programme.homePage, programme, null]);
    for (const course of programme.courses.filter(isStructureCourse)) pages.push([course.href, programme, course]);
  }
  return pages;
}

export { SITE_NAME, HUB_START, HUB_END };
