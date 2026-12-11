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
      'Free, no sign-up. Progress is saved in your browser. Log in only if you want to sync it across devices.'],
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
export function landingMeta(s = loadStats()) {
  return {
    title: 'igknow · Free IGNOU MAPC revision: flashcards, revision sheets, past papers',
    description: `Free, independent revision for IGNOU MA Psychology (MAPC): ${num(s.flashcards.value)} flashcards, ${num(s.revisionSheets.value)} revision sheets, ${num(s.unitPages.value)} unit pages, past-paper analysis. Not affiliated with IGNOU.`,
  };
}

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

  // No font preload here: it competed with the hero image (brand.md §7 lever 1). Text paints in the
  // metric-matched fallback and swaps to Bricolage; measured -24 ms Fast 4G / -128 ms Slow 4G LCP, CLS 0.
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
<link rel="stylesheet" href="assets/css/tokens.css"><link rel="stylesheet" href="assets/css/components.css"><link rel="stylesheet" href="assets/css/landing.css">
</head>
<body class="landing-page">
<a class="skip-link" href="#main">Skip to content</a>
<!-- Static copy of the shared header; the shared chrome script swaps in the full header (search, menu, theme, login) at the same height. -->
<header class="site-header" data-site-header>${logoLink('site-brand')}<nav class="site-nav" aria-label="Main navigation"><a class="site-courses-link" href="#courses">Courses</a><a class="nav-md" href="/coursework.html">Coursework</a><a class="nav-md" href="/assignments.html">Assignments</a><a class="nav-lg" href="/practical-work.html">Practical work</a></nav></header>

<main id="main" tabindex="-1">
  <section class="hero" aria-labelledby="hero-title">
    <div class="wrap hero-in">
      <div class="hero-copy">
        <p class="kicker"><span class="tick" aria-hidden="true"></span>Free · No sign-up</p>
        <h1 id="hero-title">Revise MAPC <span class="hl">faster.</span></h1>
        <p class="lede">Flashcards, revision sheets and <span class="nowrap">past-paper</span> analysis for IGNOU MA&nbsp;Psychology.</p>
        <div class="cta">
          <a class="btn" href="#courses">Pick your course <span class="btn-arrow" aria-hidden="true">→</span></a>
          <a class="link" href="/${href(PAGES.flashcards)}">Try a flashcard deck</a>
        </div>
        <p class="fine">Independent study aid. Not affiliated with IGNOU.</p>
      </div>
      <figure class="deck deck-hero">
        ${picture('hero-flashcard', 480, 682, `An MPC-003 flashcard: card 1 of ${s.flashcards.perCourse['MPC-003']}, ‘Concept and definition of personality’, with Reveal, Forgot and Recalled buttons.`, 'fetchpriority="high" decoding="async"')}
      </figure>
    </div>
  </section>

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
<script defer src="app-auth.js"></script>
<script defer src="study-progress.js"></script>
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
