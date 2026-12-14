// Landing page at / (index.html): the designer's v2 landing (igknow brand), rendered from
// data/site-stats.json, data/programmes.json and the constants below. The whole file is generated: edit this script, not index.html.
//
//   node scripts/build-landing.mjs          rewrite index.html
//   node scripts/build-landing.mjs --check  fail if index.html is out of date
//
// scripts/build-site.mjs refuses to build when index.html is stale, and
// scripts/seo.mjs emits FAQPage JSON-LD from the same landingFaq() array that
// renders the visible FAQ, so the two cannot drift apart.
import { readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRegistrySync, pyqCourses, renderPyqLinks, teePlaceholder } from './discovery.mjs';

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
  { name: 'BA Psychology', code: 'BAPCH', statsKey: 'BAPCH', href: 'ba-psychology/' },
  { name: 'MA English', code: 'MEG', statsKey: 'MAEG', href: 'ma-english/' },
];

// Pages shown in the screenshots (assets/landing/*.webp) and linked from the hero and tiles.
const PAGES = {
  flashcards: 'MPC 003 - Personality/Flashcards & Notes/MPC003_Flashcards.html',
  revision: 'MPC 004 - Social Psychology/Cheat Sheets/MPC004_Block1_Revision.html',
  pyq: 'MPC 003 - Personality/MPC003_PYQ_Analysis.html',
};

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
// Every claim is scoped to the programme it is true for: flashcards and sheets are MAPC only,
// past-paper analysis covers MAPC and BAPCH (programmeHubs.BAPCH.pyqAnalysisPages), MEG has outlines.
export function landingMeta(s = loadStats()) {
  return {
    // Past papers exist for MAPC and BAPCH, notes for MAPC (the description scopes each claim).
    title: 'Free IGNOU previous year papers and revision notes | igknow',
    description: `Free IGNOU revision: ${num(s.flashcards.value)} MA Psychology flashcards, ${num(s.revisionSheets.value)} revision sheets, past-paper analysis for MAPC and ${num(s.hubs.BAPCH.pyqAnalysisPages.value)} BAPCH courses, MA English outlines.`,
  };
}

// Static copy of the shared header (common-chrome.js builds the live one after `defer`). Same elements,
// classes and text, so the live header swaps in at the same size and nothing below it moves. The
// controls that need the script (Search, Menu, theme, Sign in) are there but invisible
// (.site-header-ph, visibility:hidden: no focus, not in the accessibility tree) to hold their width.
// scripts/build-site.mjs writes it into every other page; `programme` drops the MAPC-only links on
// BAPCH/MEG pages, as common-chrome.js does.
// Google "G" mark, as in app-auth.js (the placeholder holds the signed-out "Sign in" button's width).
const G_MARK = '<svg class="site-account-g" viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const SEARCH_ICON = '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
export function siteHeaderHtml({ coursesHref = '#courses', programme = false, current = '' } = {}) {
  const links = programme ? [] : [['/coursework.html', 'Coursework', 'nav-md'], ['/assignments.html', 'Assignments', 'nav-md'], ['/practical-work.html', 'Practical work', 'nav-lg']];
  const nav = links.map(([url, label, cls]) => `<a class="${cls}" href="${url}"${url === current ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<header class="site-header" data-site-header><a class="site-brand" href="/" aria-label="igknow home">${LOGO}</a>`
    + `<nav class="site-nav" aria-label="Main navigation"><a class="site-courses-link" href="${esc(coursesHref)}">Courses</a>${nav}</nav>`
    + `<button class="site-search-trigger site-header-ph" type="button" tabindex="-1">${SEARCH_ICON}<span class="site-search-label">Search</span><kbd class="site-search-kbd">/</kbd></button>`
    + '<button class="site-menu-toggle site-header-ph" type="button" tabindex="-1">Menu</button>'
    + '<div class="site-menu site-header-ph" hidden><button class="theme-toggle" type="button" tabindex="-1">Dark theme</button></div>'
    + `<div class="site-account site-header-ph"><button class="site-account-button" type="button" tabindex="-1">${G_MARK}<span class="site-account-label">Sign in</span></button></div></header>`;
}

// Hero programme pills (assets/js/onboarding.js opens the study-kit sheet at step 2 with the programme picked).
const PILLS = [['mapc', 'MAPC', 'MA Psychology'], ['bapch', 'BAPCH', 'BA Psychology'], ['meg', 'MEG', 'MA English']];

// Light/dark screenshot. The dark <source> is marked data-theme-dark so common-chrome.js can
// follow a manual theme choice (it rewrites the media query); otherwise it follows the system.
const picture = (name, width, height, alt, extra) => `<picture><source srcset="assets/landing/${name}-dark.webp" media="(prefers-color-scheme: dark)" data-theme-dark width="${width}" height="${height}"><img src="assets/landing/${name}.webp" width="${width}" height="${height}" ${extra} alt="${esc(alt)}"></picture>`;

export function renderLanding(s = loadStats()) {
  const courses = loadMapcCourses();
  const papers = s.verifiedPapers;
  const pyq = papers.perCourse['MPC-003'];
  const unit1 = pyq.units.b1u1;
  // Heat bands on the analysis pages: asked in 75% or more of the papers is "Very high".
  const pyqAlt = `MPC-003 past-paper analysis table: Unit 1 asked in ${unit1} of ${pyq.papers} papers${unit1 / pyq.papers >= 0.75 ? ', marked Very high' : ''}.`;
  const lazy = 'loading="lazy" decoding="async"';
  const tiles = [
    [PAGES.flashcards, 'tile-flashcards', 'Revealed flashcard answer quoting Allport’s 1937 definition of personality.', 'Flashcards', 'Recall, reveal, mark it.'],
    [PAGES.revision, 'tile-revision', 'MPC-004 Block 1 revision sheet: Foundations of social psychology.', 'Revision sheets', 'One page per block.'],
    [PAGES.pyq, 'tile-pyq', pyqAlt, 'Past paper analysis', 'What past papers asked, by unit.'],
  ].map(([page, img, alt, title, text], i) => `        <li class="tile">
          <a href="/${href(page)}">
            <div class="deck deck-tile">${picture(img, 640, 800, alt, lazy)}</div>
            <h3><span class="num">${String(i + 1).padStart(2, '0')}</span>${title}</h3>
            <p>${text}</p>
          </a>
        </li>`).join('\n');
  const tileCount = tiles.split('<li class="tile">').length - 1;
  const stats = [
    [s.flashcards.value, 'flashcards'], [s.revisionSheets.value, 'revision sheets'], [s.unitPages.value, 'unit pages'], [papers.value, 'past papers'],
  ].map(([n, label]) => `        <li><strong>${num(n)}</strong><span>${label}</span></li>`).join('\n');
  const courseList = courses.map(c => `            <li><a href="/${href(c.href)}"><span class="code">${esc(c.code)}</span>${esc(c.name)}</a></li>`).join('\n');
  // Past-paper analysis now also exists for some structure-only courses (data/site-stats.json programmeHubs).
  const hubPyq = PROGRAMMES.filter(p => s.hubs[p.statsKey].pyqAnalysisPages).map(p => {
    const n = s.hubs[p.statsKey].pyqAnalysisPages.value;
    return `${num(n)} ${esc(p.code)} course${n === 1 ? '' : 's'}`;
  });
  const outlinesNote = hubPyq.length
    ? `Outlines list each course’s blocks and units, with a study planner. Flashcards and sheets are MAPC only; past-paper analysis covers MAPC and ${hubPyq.join(' and ')}.`
    : 'Outlines list each course’s blocks and units, with a study planner. Flashcards, sheets and past papers are MAPC only.';
  const outlines = PROGRAMMES.map(p => `          <a class="prog prog-row" href="/${href(p.href)}"><span><b>${esc(p.name)}</b> <span class="code">${esc(p.code)}</span></span><span class="badge">Outlines · ${num(s.hubs[p.statsKey].value)} courses</span></a>`).join('\n');
  const faq = landingFaq().map(({ question, answer }) => `        <details><summary>${esc(question)}</summary><p>${answer}</p></details>`).join('\n');
  const meta = landingMeta(s);
  const logoLink = cls => `<a class="${cls}" href="/" aria-label="igknow home">${LOGO}</a>`;
  const pills = PILLS.map(([key, code, name]) => `          <button type="button" class="programme-pill" data-onboarding-programme="${key}"><span class="programme-pill-code">${code}</span><span class="programme-pill-name">${name}</span></button>`).join('\n');

  // No font preload here: it competed with the hero image (brand.md §7 lever 1). Text paints in the
  // metric-matched fallbacks (tokens.css: one for body text, one for the display heading) and swaps to Bricolage.
  return `<!doctype html>
<!-- Generated by scripts/build-landing.mjs from data/site-stats.json and data/programmes.json. Edit the script, not this file. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.title)}</title>
<meta name="description" content="${esc(meta.description)}">
<link rel="preload" href="assets/landing/hero-flashcard.webp" as="image" type="image/webp" fetchpriority="high" media="(prefers-color-scheme: light)">
<link rel="preload" href="assets/landing/hero-flashcard-dark.webp" as="image" type="image/webp" fetchpriority="high" media="(prefers-color-scheme: dark)">
<link rel="stylesheet" href="assets/css/tokens.css"><link rel="stylesheet" href="assets/css/components.css"><link rel="stylesheet" href="assets/css/landing.css"><link rel="stylesheet" href="assets/css/onboarding.css">
</head>
<body class="landing-page">
<a class="skip-link" href="#main">Skip to content</a>
${siteHeaderHtml()}

<main id="main" tabindex="-1">
  <section class="hero" aria-labelledby="hero-title">
    <div class="wrap hero-in">
      <div class="hero-copy">
        <p class="kicker"><span class="tick" aria-hidden="true"></span>Free · No sign-up</p>
        <h1 id="hero-title">Revise for your IGNOU <span class="hl">exam.</span></h1>
        <p class="lede">Flashcards, revision sheets and <span class="nowrap">past-paper</span> analysis. Pick your programme to start.</p>
        <p class="pick-label" id="pick-label">Choose your programme</p>
        <div class="programme-pills" role="group" aria-labelledby="pick-label">
${pills}
        </div>
        <div class="cta">
          <button type="button" class="btn-primary" data-onboarding-trigger>Build my study kit <span class="btn-arrow" aria-hidden="true">→</span></button>
          <a class="link" href="#courses">Browse all courses</a>
        </div>
        <p class="fine">Independent study aid. Not affiliated with IGNOU.</p>
      </div>
      <figure class="deck deck-hero">
        ${picture('hero-flashcard', 480, 682, `An MPC-003 flashcard: card 1 of ${s.flashcards.perCourse['MPC-003']}, ‘Concept and definition of personality’, with Reveal, Forgot and Recalled buttons.`, 'fetchpriority="high" decoding="async"')}
      </figure>
    </div>
  </section>
  <div id="igknow-study-kit-mount" hidden></div>
  <!-- Returning students: reserve the kit panel's last measured height before first paint (onboarding.js renderMount stores it) so it does not push the page down. Reserves nothing when the panel is hidden. -->
  <script>(function(m){try{var k=JSON.parse(localStorage.getItem("igknow-kit-h")||"null"),d=JSON.parse(localStorage.getItem("igknow-onboarding-v1")||"null");if(m&&k&&d&&d.v===1&&(d.status==="completed"||d.status==="in_progress")&&k.w===innerWidth&&k.h>0){m.style.minHeight=k.h+"px";m.hidden=false}}catch(e){}})(document.getElementById("igknow-study-kit-mount"))</script>

  ${teePlaceholder('all')}

  <section class="stats" aria-label="What is in the MAPC library">
    <div class="wrap">
      <ul class="stats-row">
${stats}
      </ul>
      <p class="stats-note">MAPC only. Past papers: verified IGNOU term-end papers, ${esc(shortSession(papers.first))} – ${esc(shortSession(papers.last))}, mapped unit by unit for ${num(papers.courses)} courses.</p>
    </div>
  </section>

  <section class="section" id="inside" aria-labelledby="inside-title">
    <div class="wrap">
      <h2 id="inside-title">See it before you open it</h2>
      <p class="swipe-hint">${tileCount} screens · swipe for more</p>
      <ol class="tiles">
${tiles}
      </ol>
      <ul class="also" aria-label="Also included">
        <li>Unit pages</li>
        <li>Answer frameworks · ${num(s.answerBanks.value)} courses</li>
        <li>Progress saved on your device</li>
      </ul>
    </div>
  </section>

  <section class="section section-alt" id="courses" aria-labelledby="courses-title">
    <div class="wrap">
      <h2 id="courses-title">Pick your course</h2>
      <div class="courses">
        <article class="prog prog-full" aria-labelledby="p-mapc">
          <header class="prog-head">
            <h3 id="p-mapc"><a href="/mapc/">MA Psychology <span class="code">MAPC</span></a></h3>
            <span class="badge badge-full">Full library</span>
          </header>
          <ul class="course-list">
${courseList}
          </ul>
        </article>
        <div class="outlines">
${outlines}
          <p class="note">${outlinesNote}</p>
        </div>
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

<footer class="site-footer" data-site-footer>${logoLink('site-footer-brand')}<p>Independent study aid. Not affiliated with or endorsed by IGNOU.</p><nav class="site-legal" aria-label="Legal"><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/refunds.html">Refunds</a></nav></footer>
<script defer src="supabase-client.js"></script>
<script defer src="account-sync.js"></script>
<script defer src="app-auth.js"></script>
<script defer src="study-progress.js"></script>
<script defer src="course-registry.js"></script>
<script defer src="common-chrome.js"></script>
<script defer src="assets/js/onboarding.js"></script>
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
