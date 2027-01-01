// Landing page at / (index.html): Brand v2, "Quiet editorial study desk" (dither art, Newsreader body copy), rendered from
// data/site-stats.json, data/programmes.json and the constants below. The whole file is generated: edit this script, not index.html.
//
//   node scripts/build-landing.mjs          rewrite index.html
//   node scripts/build-landing.mjs --check  fail if index.html is out of date
//
// scripts/build-site.mjs refuses to build when index.html is stale, and
// scripts/seo.mjs emits FAQPage JSON-LD from the same landingFaq() array that
// renders the visible FAQ, so the two cannot drift apart.
import { existsSync, readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRegistrySync, pyqCourses, renderPyqLinks, teePlaceholder } from './discovery.mjs';
import { landingResumeTopScript } from './resume-inline.mjs';
import { notesSummary } from './programme-pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LANDING_PATH = 'index.html';
const STATS_PATH = 'data/site-stats.json';

const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// Repository path -> relative URL from the site root (spaces and "&" encoded).
const href = file => esc(encodeURI(file).replaceAll('&', '%26'));
const num = n => Number(n).toLocaleString('en-IN');

// MAPC counts (`stats`) plus course-page counts of the structure-only hubs (`hubs`).
export const loadStats = () => {
  const data = JSON.parse(readFileSync(path.join(root, STATS_PATH), 'utf8'));
  return { ...data.stats, hubs: data.programmeHubs };
};

// The igknow wordmark, inlined in the header and footer (scripts/build-site.mjs checks it
// matches assets/igknow-wordmark-inline.svg). Decorative inside links that carry aria-label.
const LOGO = readFileSync(path.join(root, 'assets/igknow-wordmark-inline.svg'), 'utf8').trim().replace(' role="img" aria-label="igknow"', ' aria-hidden="true"');

// MAPC study-desk courses for the course picker: registry order, short name from `landingTitle`.
const REGISTRY_PATH = 'data/programmes.json';
export const loadMapcCourses = () => {
  const registry = JSON.parse(readFileSync(path.join(root, REGISTRY_PATH), 'utf8'));
  const mapc = registry.programmes.find(p => p.code === 'MAPC');
  return mapc.courses.filter(c => c.dashboard).map(c => ({ code: c.code, name: c.landingTitle ?? c.shortTitle ?? c.title, href: c.dashboard }));
};

// Structure-only programmes, linked from the picker. Course counts: data/site-stats.json programmeHubs.
export const PROGRAMMES = [
  { name: 'BA Psychology', code: 'BAPCH', statsKey: 'BAPCH', registryCode: 'BAPCH', href: 'ba-psychology/' },
  { name: 'MA English', code: 'MEG', statsKey: 'MAEG', registryCode: 'MAEG', href: 'ma-english/' },
];

// Notes coverage of each structure-only programme (scripts/programme-pages.mjs notesSummary: courses whose
// every unit has a notes page, plus handbook notes), so the catalogue badge only says "Notes" when every course has them.
const programmeNotes = registry => Object.fromEntries(PROGRAMMES.map(p => [p.code, notesSummary(registry.programmes.find(r => r.code === p.registryCode))]));

// First-screen links straight into a unit's notes page, where "Mark unit done" lives (unit-progress.js, injected
// at build). [href, code, text]; scripts/build-site.mjs link checks fail the build if a page goes missing.
const FIRST_UNITS = [
  ['/MPC%20001%20-%20Cognitive%20Psychology/units/block-1-unit-1.html', 'MPC-001', 'MPC-001, Unit 1 notes'],
  ['/ba-psychology/bpcc-101/block-1-unit-1.html', 'BPCC-101', 'BPCC-101, Unit 1 notes'],
];

// "Browse free notes and exam resources": one static block of plain links into study pages a level or two below
// the hubs (BAPCH course note hubs, MAPC Unit 1 notes, past papers), so crawlers and students reach them from /.
// Course names come from the registry; every target must exist (browseGroups throws otherwise, and
// scripts/build-site.mjs link checks run over index.html too).
const BROWSE_BAPCH = ['BPCC-101', 'BPCC-102', 'BPCC-103', 'BPCC-104', 'BPCC-105', 'BPCC-112'];
const BROWSE_MAPC_UNITS = ['MPC-005', 'MPC-002', 'MPC-003'];
const BROWSE_PYQ = ['BPCC-112', 'MPC-005'];
function browseGroups(registry) {
  const course = code => {
    for (const p of registry.programmes) { const c = p.courses.find(x => x.code === code); if (c) return c; }
    throw new Error(`browseGroups: ${code} is not in the registry`);
  };
  const page = file => {
    if (!existsSync(path.join(root, file))) throw new Error(`browseGroups: ${file} does not exist`);
    return `/${href(file)}`;
  };
  const pyq = pyqCourses(registry);
  const pyqOf = code => pyq.find(c => c.code === code) ?? (() => { throw new Error(`browseGroups: no PYQ page for ${code}`); })();
  const bapchHub = page('ba-psychology/index.html').replace(/index\.html$/, '');
  if (!readFileSync(path.join(root, 'ba-psychology/index.html'), 'utf8').includes('id="pyq-by-course-h"')) throw new Error('browseGroups: ba-psychology/index.html has no #pyq-by-course-h');
  const mpc5 = pyqOf('MPC-005');
  return [
    { id: 'browse-bapch', title: 'BA Psychology (BAPCH) notes', rows: [
      ...BROWSE_BAPCH.map(code => { const c = course(code); return [page(c.href), code, `${c.title} notes`]; }),
      [bapchHub, 'BAPCH', 'All BA Psychology courses'],
    ] },
    { id: 'browse-mapc', title: 'MA Psychology (MAPC) notes', rows: [
      ...BROWSE_MAPC_UNITS.map(code => { const c = course(code); return [page(`${c.folder}/units/block-1-unit-1.html`), code, `${c.landingTitle ?? c.title}, Unit 1 notes`]; }),
      [page('coursework.html'), 'MAPC', 'Coursework map: every unit’s notes'],
    ] },
    { id: 'browse-papers', title: 'Assignments and past papers', rows: [
      [page('assignments.html'), 'MAPC', 'Assignment booklets and preparation'],
      [`${bapchHub}#pyq-by-course-h`, 'BAPCH', 'Previous year papers by course'],
      ...BROWSE_PYQ.map(code => { const c = pyqOf(code); return [page(c.pyq), code, `${c.title} previous year questions`]; }),
      ...(mpc5.answers ? [[page(mpc5.answers), 'MPC-005', `${mpc5.title} PYQ answer bank`]] : []),
    ] },
  ];
}

// One array for the visible FAQ and the FAQPage JSON-LD (scripts/seo.mjs). Answers are HTML;
// the JSON-LD gets their plain text.
export function landingFaq() {
  return [
    ['Is this an official IGNOU website?',
      'No. igknow is an independent study aid. It is not affiliated with or endorsed by IGNOU. Check official notices and study material on ignou.ac.in.'],
    ['Is it free? Do I need an account?',
      'Free, no sign-up. Progress is saved in your browser. Sign in with Google only if you want to sync it across devices.'],
    ['Does past paper analysis predict my exam?',
      'No. It counts what past papers asked, unit by unit. Every unit stays on the syllabus.'],
  ].map(([question, answer]) => ({ question, answer }));
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
export const plainText = html => String(html).replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ENTITIES[e]).replace(/\s+/g, ' ').trim();

export const faqJsonLd = faq => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map(({ question, answer }) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: plainText(answer) } })),
});

// "December 2011" -> "Dec 2011"
const shortSession = session => String(session).replace(/^(\w{3})\w*/, '$1');

// Title and description (scripts/seo.mjs uses these for index.html). Counts from data/site-stats.json.
// The mock's description reads "... unit pages and past-paper analysis ..." (161 characters); the build
// allows at most 160, so "and" became a comma.
// Every claim is scoped to the programme it is true for: unit notes pages, flashcards and sheets counted are MAPC
// (stats.unitPages, flashcards, revisionSheets); "notes for all N BA Psychology courses" only while every BAPCH course
// has unit or handbook notes (programmeNotes); past-paper analysis covers MAPC and BAPCH. At most 155 characters.
export function landingMeta(s = loadStats()) {
  const bapch = programmeNotes(loadRegistrySync()).BAPCH;
  const description = `Free IGNOU notes: ${num(s.unitPages.value)} MA Psychology unit notes, ${num(s.flashcards.value)} flashcards, ${num(s.revisionSheets.value)} revision sheets`
    + `${bapch?.covering ? `, notes for all ${num(s.hubs.BAPCH.value)} BA Psychology courses` : ''} and past-paper analysis.`;
  if (description.length > 155) throw new Error(`landingMeta: description is ${description.length} characters (max 155): ${description}`);
  return {
    // Past papers exist for MAPC and BAPCH, notes for MAPC and BAPCH (the description scopes each claim).
    title: 'Free IGNOU previous year papers and revision notes | igknow',
    description,
  };
}

// Static copy of the shared header (common-chrome.js builds the live one after `defer`). Same elements,
// classes and text, so the live header swaps in at the same size and nothing below it moves. The
// controls that need the script (Search, Menu, theme, account) are there but invisible
// (.site-header-ph, visibility:hidden: no focus, not in the accessibility tree) to hold their width.
// scripts/build-site.mjs writes it into every other page; `programme` drops the MAPC-only links on
// BAPCH/MEG pages, as common-chrome.js does.
// The account slot holds a neutral placeholder (no "Sign in" text) matching app-auth.js's loading state.
const SEARCH_ICON = '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
export function siteHeaderHtml({ coursesHref = '#courses', programme = false, current = '' } = {}) {
  const links = [...(programme ? [] : [['/coursework.html', 'Coursework', 'nav-md'], ['/assignments.html', 'Assignments', 'nav-md'], ['/practical-work.html', 'Practical work', 'nav-lg']]), ['/my-progress.html', 'My progress', 'nav-lg']];
  const nav = links.map(([url, label, cls]) => `<a class="${cls}" href="${url}"${url === current ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<header class="site-header" data-site-header><a class="site-brand" href="/" aria-label="igknow home">${LOGO}</a>`
    + `<nav class="site-nav" aria-label="Main navigation"><a class="site-courses-link" href="${esc(coursesHref)}">Courses</a>${nav}</nav>`
    + `<button class="site-search-trigger site-header-ph" type="button" tabindex="-1">${SEARCH_ICON}<span class="site-search-label">Search</span><kbd class="site-search-kbd">/</kbd></button>`
    + '<button class="site-menu-toggle site-header-ph" type="button" tabindex="-1">Menu</button>'
    + '<div class="site-menu site-header-ph" hidden><button class="theme-toggle" type="button" tabindex="-1">Dark theme</button></div>'
    + '<div class="site-account site-header-ph" aria-hidden="true"><span class="site-account-placeholder"></span></div></header>';
}

// Hero programme pills: plain links straight into each programme hub (work without JavaScript). The study-kit
// sheet (assets/js/onboarding.js) stays one tap away on "Build my study kit", which asks for the programme first.
const PILLS = [['/mapc/', 'MAPC', 'MA Psychology'], ['/ba-psychology/', 'BAPCH', 'BA Psychology'], ['/ma-english/', 'MEG', 'MA English']];

// Brand v2 dither art (assets/landing/dither/*.png, Bayer grain, drawn pixelated). Each piece is a light/dark
// <img> pair; landing.css shows the one matching the theme (data-theme first, then prefers-color-scheme), so the
// header theme toggle swaps it at once. Decorative, so alt="". Lazy pairs only fetch the visible image.
// The hero is not lazy, so it is a single <span class="hero-dither"> painted as a theme-keyed CSS background
// (landing.css): only the active theme's image downloads.
const DITHER = 'assets/landing/dither';
const dither = (name, width, height, extra) => ['light', 'dark'].map(t => `<img class="dither dither-${t}" src="${DITHER}/${name}-${t}.png" width="${width}" height="${height}" ${extra} alt="">`).join('');

// "How it works": [title, one-line description].
const STEPS = [
  ['Pick your programme', 'MAPC, BAPCH or MEG, and the year or semester you are in.'],
  ['Get your study kit', 'Your courses, flashcards and past papers, pinned in one place.'],
  ['Revise a little each day', 'Progress stays on this device. No account needed.'],
];

export function renderLanding(s = loadStats()) {
  const courses = loadMapcCourses();
  const papers = s.verifiedPapers;
  const lazy = 'loading="lazy" decoding="async"';
  const arrow = '<span class="row-arrow" aria-hidden="true">→</span>';
  // The six core MAPC courses as dithered tiles; every other study desk follows in the ruled catalogue below.
  const core = courses.filter(c => /^MPC-00[1-6]$/.test(c.code));
  const electives = courses.filter(c => !core.includes(c));
  const tileMeta = code => [
    s.flashcards.perCourse?.[code] && `${num(s.flashcards.perCourse[code])} flashcards`,
    papers.perCourse?.[code]?.papers && `${num(papers.perCourse[code].papers)} past papers`,
  ].filter(Boolean).join(' · ');
  const tiles = core.map(c => `        <li class="course-tile">
          <a href="/${href(c.href)}">
            <span class="course-art" aria-hidden="true">${dither(c.code.toLowerCase(), 720, 480, lazy)}</span>
            <div class="course-body"><span class="course-code">${esc(c.code)}</span><h3 class="course-name">${esc(c.name)}</h3>${tileMeta(c.code) ? `<p class="course-meta">${tileMeta(c.code)}</p>` : ''}</div>
          </a>
        </li>`).join('\n');
  const catRow = (url, code, name) => `            <li><a class="cat-row" href="${url}"><span class="course-code">${code}</span><span class="cat-name">${name}</span>${arrow}</a></li>`;
  const electiveRows = electives.map(c => catRow(`/${href(c.href)}`, esc(c.code), esc(c.name))).join('\n');
  const notes = programmeNotes(loadRegistrySync());
  const browse = browseGroups(loadRegistrySync()).map(g => `        <div class="cat-group">
          <h3 class="cat-title" id="${g.id}">${esc(g.title)}</h3>
          <ul class="cat-list" aria-labelledby="${g.id}">
${g.rows.map(([url, code, name]) => catRow(url, esc(code), esc(name))).join('\n')}
          </ul>
        </div>`).join('\n');
  const programmeRows = PROGRAMMES.map(p => catRow(`/${href(p.href)}`, esc(p.code), `${esc(p.name)}<span class="cat-badge">${notes[p.code]?.covering ? 'Notes' : 'Outlines'} · ${num(s.hubs[p.statsKey].value)} courses</span>`)).join('\n');
  // Past-paper analysis now also exists for some structure-only courses (data/site-stats.json programmeHubs).
  const hubPyq = PROGRAMMES.filter(p => s.hubs[p.statsKey].pyqAnalysisPages).map(p => {
    const n = s.hubs[p.statsKey].pyqAnalysisPages.value;
    return `${num(n)} ${esc(p.code)} course${n === 1 ? '' : 's'}`;
  });
  // Per programme: "All 18 BA Psychology courses have notes (unit notes; handbook notes for BPCE-144)" when every
  // course has notes, else "<name> courses have outlines" (MEG outlines list blocks only: its guide lists no units).
  const coverage = PROGRAMMES.map(p => {
    const n = notes[p.code];
    if (!n?.covering) return `${esc(p.name)} courses have outlines listing each course’s blocks, with a study planner.`;
    const hb = n.handbookCodes.length ? `; handbook notes for ${n.handbookCodes.map(esc).join(' and ')}` : '';
    return `All ${num(s.hubs[p.statsKey].value)} ${esc(p.name)} courses have notes (unit notes${hb}).`;
  }).join(' ');
  const outlinesNote = hubPyq.length
    ? `${coverage} Flashcards and sheets are MAPC only; past-paper analysis covers MAPC and ${hubPyq.join(' and ')}.`
    : `${coverage} Flashcards, sheets and past papers are MAPC only.`;
  const [firstUnit, ...moreUnits] = FIRST_UNITS;
  const firstUnitHtml = `<p class="first-unit"><a class="first-unit-link" href="${firstUnit[0]}">New here? Start with ${esc(firstUnit[2])} <span aria-hidden="true">→</span></a>`
    + `${moreUnits.map(([u, code, text]) => ` <a class="first-unit-alt" href="${u}">or ${esc(text)}</a>`).join('')}`
    + ` <span class="first-unit-note">Tap “Mark unit done” there and it shows on My progress.</span></p>`;
  const stats = [
    [papers.value, 'verified past papers'], [s.flashcards.value, 'flashcards'], [s.revisionSheets.value, 'revision sheets'], [s.unitPages.value, 'unit pages'],
  ].map(([n, label]) => `            <li><strong>${num(n)}</strong><span>${label}</span></li>`).join('\n');
  const steps = STEPS.map(([title, text], i) => `        <li class="step"><span class="step-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><h3>${esc(title)}</h3><p>${esc(text)}</p></li>`).join('\n');
  const faq = landingFaq().map(({ question, answer }) => `        <details><summary>${esc(question)}</summary><p>${answer}</p></details>`).join('\n');
  const meta = landingMeta(s);
  const logoLink = cls => `<a class="${cls}" href="/" aria-label="igknow home">${LOGO}</a>`;
  const pills = PILLS.map(([hubHref, code, name]) => `          <a class="programme-pill" href="${hubHref}"><span class="programme-pill-code">${code}</span><span class="programme-pill-name">${name}</span><span class="programme-pill-go" aria-hidden="true">→</span></a>`).join('\n');

  // No font preload: it competed with the hero art (brand.md §7 lever 1). Text paints in the metric-adjusted
  // fallbacks (tokens.css) and swaps to Bricolage Grotesque / Newsreader.
  return `<!doctype html>
<!-- Generated by scripts/build-landing.mjs from data/site-stats.json and data/programmes.json. Edit the script, not this file. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.title)}</title>
<meta name="description" content="${esc(meta.description)}">
<link rel="stylesheet" href="assets/css/tokens.css"><link rel="stylesheet" href="assets/css/components.css"><link rel="stylesheet" href="assets/css/landing.css"><link rel="stylesheet" href="assets/css/onboarding.css">
</head>
<body class="landing-page">
<a class="skip-link" href="#main">Skip to content</a>
${siteHeaderHtml()}

<main id="main" tabindex="-1">
  <section class="hero" aria-labelledby="hero-title">
    <div class="wrap hero-in">
      <div class="hero-copy">
        <!-- Returning students (a saved last study page or units marked done on this device): "Continue where you left off" in the first screen. Ships empty and hidden; the inline script fills and shows it before first paint (scripts/resume-inline.mjs), resume-entry.js keeps it in step. New visitors and no-JS visitors never see it. -->
        <section class="igk-resume igk-resume--top igk-resume--back" data-resume-top aria-label="Continue studying" hidden></section>
        ${landingResumeTopScript()}
        <p class="kicker"><span class="tick" aria-hidden="true"></span>Free · No sign-up</p>
        <h1 id="hero-title"><span class="h1-line">Revise for your</span> <span class="h1-line">IGNOU exam,</span> <em class="h1-line hero-accent">calmly.</em></h1>
        <p class="lede">Free flashcards, revision sheets and <span class="nowrap">past-paper</span> analysis for IGNOU psychology.</p>
        <p class="pick-label" id="pick-label">Start with your programme</p>
        <div class="programme-pills" role="group" aria-labelledby="pick-label">
${pills}
        </div>
        <div class="cta">
          <button type="button" class="btn-primary" data-onboarding-trigger>Build my study kit <span class="btn-arrow" aria-hidden="true">→</span></button>
          <a class="link" href="#courses">Browse all courses</a>
        </div>
        <!-- Direct, crawlable link into a unit's notes page (FIRST_UNITS), where "Mark unit done" lives. Hidden by CSS (components.css) while the first-step entry after the programme choices shows, since that entry links to the same unit's notes; no-JS visitors and crawlers keep it. -->
        ${firstUnitHtml}
        <!-- My progress (/my-progress.html): one small, honest text entry. The first-step entry ("Open unit notes" + "Mark unit done"; scripts/build-site.mjs ensureSavePrompt, with its own My progress link and the optional Google sign-in) goes right after the programme choices (.programme-pills), above the CTA row, and hides this line while it shows (components.css). Also hidden by CSS (landing.css) while the returning-visitor card at the top of the hero shows, since that card links to My progress itself. -->
        <p class="igk-mp-entry"><a href="/my-progress.html">My progress <span aria-hidden="true">→</span></a> <span class="igk-mp-entry-note">See your units done, bookmarks and where you left off. Sign in to keep them on every device.</span></p>
      </div>
      <figure class="hero-art" aria-hidden="true"><span class="hero-dither"></span></figure>
    </div>
  </section>
  <div id="igknow-study-kit-mount" hidden></div>
  <!-- Returning students: reserve the kit panel's last measured height before first paint (onboarding.js renderMount stores it) so it does not push the page down. Reserves nothing when the panel is hidden. -->
  <script>(function(m){try{var k=JSON.parse(localStorage.getItem("igknow-kit-h")||"null"),d=JSON.parse(localStorage.getItem("igknow-onboarding-v1")||"null");if(m&&k&&d&&d.v===1&&(d.status==="completed"||d.status==="in_progress")&&k.w===innerWidth&&k.h>0){m.style.minHeight=k.h+"px";m.hidden=false}}catch(e){}})(document.getElementById("igknow-study-kit-mount"))</script>
  <!-- Track / resume progress (assets/js/resume-entry.js). Ships hidden with the one-line new-visitor sentence; the inline script shows it before first paint unless the top entry in the hero is showing or the study-kit card is expected (that card already offers "Continue where you left off"), and the deferred script swaps in "Continue where you left off" for returning visitors if the top entry is missing. -->
  <section class="igk-resume igk-resume--landing" data-resume-entry aria-label="Track your progress" hidden><p class="igk-resume-hint">Track your progress: open any <a href="/coursework.html">unit’s notes</a> and tap “Mark unit done”. It stays on this device, no account needed.</p></section>
  <script>(function(m){var t=document.querySelector("[data-resume-top]");if(t&&!t.hidden)return;try{var d=JSON.parse(localStorage.getItem("igknow-onboarding-v1")||"null");if(d&&d.v===1&&(d.status==="completed"||d.status==="in_progress"))return}catch(e){}if(m)m.hidden=false})(document.currentScript.previousElementSibling)</script>

  ${teePlaceholder('all')}

  <section class="section" id="courses" aria-labelledby="courses-title">
    <div class="wrap">
      <div class="section-head">
        <h2 id="courses-title">Pick your course</h2>
        <p class="section-sub">MA Psychology core courses, each with flashcards, revision sheets and unit pages. <a class="link" href="/mapc/">All MAPC courses</a></p>
      </div>
      <p class="samples">See a sample: <a href="/MPC%20003%20-%20Personality/Flashcards%20%26%20Notes/MPC003_Flashcards.html">MPC-003 flashcards</a> <span class="samples-item"><span aria-hidden="true">·</span> <a href="/MPC%20004%20-%20Social%20Psychology/Cheat%20Sheets/MPC004_Block1_Revision.html">MPC-004 Block 1 revision sheet</a></span></p>
      <ul class="course-tiles">
${tiles}
      </ul>
      <div class="catalogue">
        <div class="cat-group">
          <h3 class="cat-title" id="cat-electives">MAPC electives</h3>
          <ul class="cat-list" aria-labelledby="cat-electives">
${electiveRows}
          </ul>
        </div>
        <div class="cat-group">
          <h3 class="cat-title" id="cat-programmes">Other programmes</h3>
          <ul class="cat-list" aria-labelledby="cat-programmes">
${programmeRows}
          </ul>
          <p class="note">${outlinesNote}</p>
        </div>
      </div>
    </div>
  </section>

  <!-- Plain links into note and past-paper pages below the hubs (browseGroups): static, never collapsed. -->
  <section class="section" id="browse" aria-labelledby="browse-title">
    <div class="wrap">
      <div class="section-head">
        <h2 id="browse-title">Browse free notes and exam resources</h2>
        <p class="section-sub">Course notes, Unit 1 notes and previous year questions for BA and MA Psychology.</p>
      </div>
      <div class="catalogue catalogue--browse">
${browse}
      </div>
    </div>
  </section>

  <section class="section" id="how" aria-labelledby="how-title">
    <div class="wrap">
      <h2 id="how-title">How it works</h2>
      <ol class="steps">
${steps}
      </ol>
    </div>
  </section>

  <section class="section" id="pyq" aria-labelledby="pyq-title">
    <div class="wrap">
      <div class="pyq-panel">
        <div class="pyq-copy">
          <h2 id="pyq-title">Previous year questions</h2>
          <p class="pyq-desc">Verified IGNOU term-end papers, ${esc(shortSession(papers.first))} – ${esc(shortSession(papers.last))}, mapped unit by unit for ${num(papers.courses)} MAPC courses${hubPyq.length ? `, plus ${hubPyq.join(' and ')}` : ''}.</p>
          <ul class="pyq-stats" aria-label="What is in the MAPC library">
${stats}
          </ul>
          <a class="btn-primary" href="#past-papers">Browse past papers <span class="btn-arrow" aria-hidden="true">→</span></a>
          <p class="note">Counts are for MA Psychology (MAPC) only.</p>
        </div>
        <figure class="pyq-art" aria-hidden="true">${dither('pyq', 480, 480, lazy)}</figure>
      </div>
    </div>
  </section>

  <div class="section" id="past-papers">
    <div class="wrap">
      ${renderPyqLinks(pyqCourses(loadRegistrySync()), { id: 'pyq-all', grouped: true })}
    </div>
  </div>

  <section class="section" id="faq" aria-labelledby="faq-title">
    <div class="wrap faq">
      <h2 id="faq-title">Questions</h2>
      <div class="faq-list">
${faq}
      </div>
    </div>
  </section>
</main>

<footer class="site-footer" data-site-footer>${logoLink('site-footer-brand')}<nav class="site-programmes" aria-label="Footer"><a href="#courses">Courses</a><a href="#past-papers">Past papers</a><a href="/mapc/">MA Psychology</a><a href="/ba-psychology/">BA Psychology</a><a href="/ma-english/">MA English</a></nav><p>Independent study aid. Not affiliated with or endorsed by IGNOU.</p><nav class="site-legal" aria-label="Legal"><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/refunds.html">Refunds</a></nav></footer>
<script defer src="supabase-client.js"></script>
<script defer src="account-sync.js"></script>
<script defer src="app-auth.js"></script>
<script defer src="study-progress.js"></script>
<script defer src="course-registry.js"></script>
<script defer src="common-chrome.js"></script>
<script defer src="assets/js/onboarding.js"></script>
<script defer src="assets/js/resume-entry.js"></script>
</body>
</html>
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = path.join(root, LANDING_PATH);
  let current = '';
  try { current = await readFile(target, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const next = renderLanding();
  if (process.argv.includes('--check')) {
    if (next !== current) { console.error(`${LANDING_PATH} is out of date. Run node scripts/build-landing.mjs`); process.exit(1); }
    console.log(`${LANDING_PATH} (landing page) is up to date.`);
  } else {
    if (next !== current) await writeFile(target, next);
    console.log(`${next === current ? 'Unchanged' : 'Updated'} ${LANDING_PATH} (landing page).`);
  }
}
