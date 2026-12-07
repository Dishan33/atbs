// Landing page at / (index.html), rendered from data/site-stats.json and the
// constants below. The whole file is generated: edit this script, not index.html.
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

// Programme cards. `href: null` would render a plain, non-focusable "Coming soon"
// card (no link, no tabindex). BAPCH and MEG were switched on when the programmes
// branch merged: their hubs (/ba-psychology/, /ma-english/) hold course outlines and
// study planners only, so their status lines say so. Course counts come from
// data/site-stats.json (programmeHubs, keyed by registry code: BAPCH, MAEG).
const outlineNote = 'Notes and revision tools are not available yet.';
export const PROGRAMMES = [
  { code: 'MAPC', name: 'MA Psychology', href: 'mapc/', status: stats => `${stats.studyDesks.value} course study desks with flashcards, revision sheets, unit pages and past-paper analysis, plus ${stats.preparationPages.value} practical, internship and project preparation pages.`, cta: 'Open MAPC courses' },
  { code: 'BAPCH', name: 'BA Psychology Honours', href: 'ba-psychology/', status: stats => `Course outlines for ${stats.hubs.BAPCH.value} courses, semester by semester: each course’s official blocks and units, linked to eGyanKosh, and a study planner. ${outlineNote}`, cta: 'Open BAPCH course outlines' },
  { code: 'MEG', name: 'MA English', href: 'ma-english/', status: stats => `Course outlines for ${stats.hubs.MAEG.value} courses in Year 1 and Year 2: block titles from the official Programme Guide, eGyanKosh links and a study planner. ${outlineNote}`, cta: 'Open MEG course outlines' },
];

// One array for the visible FAQ and the FAQPage JSON-LD. Answers are HTML; the
// JSON-LD gets their plain text.
export function landingFaq(stats = loadStats()) {
  return [
    ['Is the IGNOU Study Library free?',
      'Yes. Every study page is free to use and there are no paid products. You do not need an account to study.'],
    ['Is this an official IGNOU website?',
      'No. It is an independent study aid, not affiliated with or endorsed by IGNOU. Always check official IGNOU sources for the syllabus, exam dates, fees and assignment rules, and submit your assignments the way IGNOU tells you to.'],
    ['Do you provide solved assignments?',
      'No. The site does not provide solved or ready-to-submit assignments. For MAPC courses, the <a href="assignments.html">assignments page</a> links to the official IGNOU assignment booklets and helps you plan your own answers from the prescribed reading. IGNOU treats copied assignments as misconduct.'],
    ['Does this replace the IGNOU study material?',
      'No. It is built around the official IGNOU study material. Every MAPC course lists its prescribed blocks and units, and every MAPC unit page links to the unit in the block PDF. BAPCH and MEG course pages link to the study material on eGyanKosh. Read the blocks first, then use the site to plan and revise.'],
    ['Do I need an account?',
      'No. Your revision progress is saved in your browser. An optional account only syncs your MAPC revision progress and notes across devices. See the <a href="privacy.html">privacy policy</a> for what is stored.'],
    ['Which programmes are covered?',
      `IGNOU MA Psychology (MAPC): ${stats.studyDesks.value} course study desks with flashcards, revision sheets, unit pages and past-paper analysis, covering the Year 1 core courses and the Year 2 Industrial and Organisational Psychology courses. BA Psychology Honours (BAPCH, ${stats.hubs.BAPCH.value} courses) and MA English (MEG, ${stats.hubs.MAEG.value} courses): course outlines with the official blocks and a study planner for each course. Notes and revision tools for BAPCH and MEG are not available yet.`],
  ].map(([question, answer]) => ({ question, answer }));
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
export const plainText = html => String(html).replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ENTITIES[e]).replace(/\s+/g, ' ').trim();

export const faqJsonLd = faq => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map(({ question, answer }) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: plainText(answer) } })),
});

// Small decorative icons (inline, aria-hidden). 24px grid, stroke only.
const ICON = {
  cards: '<rect x="3" y="6" width="14" height="13" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v11"/>',
  sheet: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  unit: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 7h6"/>',
  answer: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
};
const icon = name => `<svg class="lp-icon" aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;

export function renderLanding(stats = loadStats()) {
  const s = stats;
  const papers = s.verifiedPapers;
  const sheetsPerBlock = s.revisionSheets.value === s.blocks.value;
  const inside = [
    ['cards', 'Flashcards',
      `${num(s.flashcards.value)} flashcards across ${s.flashcards.courses} MAPC courses. Try to recall the answer, then check it.`,
      'MPC 003 - Personality/Flashcards & Notes/MPC003_Flashcards.html', 'Try the MPC-003 deck'],
    ['sheet', 'Revision sheets',
      `${num(s.revisionSheets.value)} one-page revision sheets${sheetsPerBlock ? ', one for every prescribed block' : ''} across ${s.revisionSheets.courses} MAPC courses, for a quick review before the exam.`,
      'MPC 004 - Social Psychology/Cheat Sheets/MPC004_Block1_Revision.html', 'See an MPC-004 sheet'],
    ['chart', 'Past-paper (PYQ) analysis',
      `PYQ analysis for ${s.pyqAnalysisPages.value} MAPC courses shows which topics past papers ask about, so you know what to revise first. For ${papers.courses} courses, ${num(papers.value)} verified question papers (${esc(papers.first)} to ${esc(papers.last)}) are mapped to topics and units.`,
      'MPC 003 - Personality/MPC003_PYQ_Analysis.html', 'See the MPC-003 analysis'],
    ['unit', 'Unit pages',
      `${num(s.unitPages.value)} MAPC unit pages for the ${s.blocks.value} prescribed blocks, each with the unit’s objectives and a link to the unit in the official block PDF, plus study notes and practice questions where available.`,
      'MPC 001 - Cognitive Psychology/units/block-1-unit-1.html', 'Open an MPC-001 unit'],
    ['answer', 'Answer frameworks',
      `Answer banks for ${s.answerBanks.value} MAPC courses show how to structure exam answers to past questions.`,
      'MPC 005 - Research Methods/MPC005_PYQ_Answer_Bank.html', 'See the MPC-005 answer bank'],
    ['check', 'Progress tracking',
      'Mark flashcards and past-paper topics as revised. Your progress is saved in your browser and shows on the MAPC course list.',
      'mapc/', 'Open the course list'],
  ];
  const insideHtml = inside.map(([ic, title, text, link, label]) => `        <li class="lp-feature">${icon(ic)}<h3>${title}</h3><p>${text}</p><a href="${href(link)}">${label}</a></li>`).join('\n');

  const programmeHtml = PROGRAMMES.map(p => {
    const label = `${esc(p.name)} <span class="lp-code">(${esc(p.code)})</span>`;
    const status = esc(p.status(s));
    // Coming-soon cards are not links: no href, no tabindex.
    if (!p.href) return `        <li class="lp-programme lp-soon" data-programme="${esc(p.code)}"><h3>${label}</h3><p class="lp-badge">${status}</p></li>`;
    return `        <li class="lp-programme" data-programme="${esc(p.code)}"><h3><a href="${href(p.href)}">${label}</a></h3><p>${status}</p><p class="lp-badge lp-badge-live" aria-hidden="true">${esc(p.cta)} →</p></li>`;
  }).join('\n');

  const faqHtml = landingFaq(s).map(({ question, answer }) => `        <details class="lp-faq-item"><summary>${esc(question)}</summary><p>${answer}</p></details>`).join('\n');

  const facts = [
    [num(s.flashcards.value), 'flashcards'],
    [num(s.revisionSheets.value), 'revision sheets'],
    [num(s.unitPages.value), 'unit pages'],
    [num(s.pyqAnalysisPages.value), 'PYQ analysis pages'],
  ].map(([n, label]) => `<li><strong>${n}</strong> ${label}</li>`).join('');

  return `<!doctype html>
<!-- Generated by scripts/build-landing.mjs from data/site-stats.json. Edit the script, not this file. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#101827">
  <title>IGNOU Study Library</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="assets/fonts/inter-latin-400.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="assets/fonts/inter-latin-600.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="assets/css/tokens.css"><link rel="stylesheet" href="assets/css/components.css"><link rel="stylesheet" href="assets/css/landing.css">
</head>
<body class="landing-page">
  <main id="main" class="lp">
    <section class="lp-hero" aria-labelledby="lp-title">
      <p class="lp-eyebrow">IGNOU MAPC · BAPCH · MEG</p>
      <h1 id="lp-title">Free exam revision for IGNOU MA Psychology (MAPC)</h1>
      <p class="lp-lede">Flashcards, one-page revision sheets, unit pages and past-paper (PYQ) analysis for ${s.studyDesks.value} MAPC courses, built around the prescribed IGNOU blocks. New: course outlines and study planners for <a href="ba-psychology/">BA Psychology Honours (BAPCH)</a> and <a href="ma-english/">MA English (MEG)</a>.</p>
      <p class="lp-actions"><a class="lp-button lp-primary" href="mapc/">Start studying MAPC</a><a class="lp-button" href="#inside">See what’s inside</a></p>
      <p class="lp-trust">Free. No sign-up needed. Independent study aid. Not affiliated with or endorsed by IGNOU.</p>
      <p class="lp-facts-label" id="lp-facts-label">In the MA Psychology (MAPC) library</p>
      <ul class="lp-facts" aria-labelledby="lp-facts-label">${facts}</ul>
    </section>

    <section class="lp-section" id="inside" aria-labelledby="inside-title">
      <h2 id="inside-title">What’s inside</h2>
      <p class="lp-intro">For MA Psychology (MAPC), organised by course, block and unit, following the prescribed IGNOU blocks. The counts below are MAPC only.</p>
      <ul class="lp-grid lp-features">
${insideHtml}
      </ul>
    </section>

    <section class="lp-section" id="programmes" aria-labelledby="programmes-title">
      <h2 id="programmes-title">Programmes</h2>
      <ul class="lp-grid lp-programmes">
${programmeHtml}
      </ul>
    </section>

    <section class="lp-section" id="how" aria-labelledby="how-title">
      <h2 id="how-title">How it works</h2>
      <ol class="lp-grid lp-steps">
        <li><h3>Pick your course</h3><p>Open your programme (<a href="mapc/">MAPC</a>, <a href="ba-psychology/">BAPCH</a> or <a href="ma-english/">MEG</a>) and choose a course to see its blocks and units.</p></li>
        <li><h3>Study and revise</h3><p>Read the official blocks. For MAPC courses, also use the unit pages, test yourself with flashcards, review the revision sheets and check which topics past papers ask about.</p></li>
        <li><h3>Track what you have covered</h3><p>On MAPC courses, mark flashcards and past-paper topics as revised and pick up where you left off. On BAPCH and MEG course pages, tick each block in the checklist when you finish reading it.</p></li>
      </ol>
    </section>

    <section class="lp-section lp-free" id="free" aria-labelledby="free-title">
      <h2 id="free-title">Free to use. Signing in is optional.</h2>
      <p>Every study page is free and works without an account.</p>
      <p>Your revision progress is saved in this browser on this device. If you want it on your other devices too, you can create an optional account with your name, email address and a password. Signing in then syncs your MAPC revision progress and notes across devices. Block checklist ticks on BAPCH and MEG course pages stay in this browser only. Read the <a href="privacy.html">privacy policy</a> for what is stored.</p>
    </section>

    <section class="lp-section" id="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">Questions</h2>
      <div class="lp-faq">
${faqHtml}
      </div>
    </section>
  </main>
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
