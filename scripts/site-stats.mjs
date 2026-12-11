// Site statistics, counted from the repository (never typed by hand).
//
//   node scripts/site-stats.mjs          rewrite data/site-stats.json
//   node scripts/site-stats.mjs --check  fail if data/site-stats.json is out of date
//
// The landing page (scripts/build-landing.mjs) renders these numbers, and
// scripts/build-site.mjs refuses to build when the stats file is stale. Each stat
// carries a `source` string naming the files and the counting rule.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const STATS_PATH = 'data/site-stats.json';
const read = file => readFileSync(path.join(root, file), 'utf8');
const exists = file => existsSync(path.join(root, file));
// Catalogue paths are URL-encoded ("MPC%20001/Cheat%20Sheets/..."); registry paths are plain.
const fileOf = href => decodeURIComponent(String(href).split('#')[0]);

// Source of an array literal assigned to `name` (string- and nesting-aware).
function arrayLiteral(source, name) {
  const start = source.match(new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*=\\s*\\[`));
  if (!start) return null;
  const from = start.index + start[0].length - 1;
  let depth = 0, quote = null;
  for (let i = from; i < source.length; i++) {
    const c = source[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if ('[{('.includes(c)) depth++;
    else if (']})'.includes(c) && --depth === 0) return source.slice(from, i + 1);
  }
  throw new Error(`Unterminated array ${name}`);
}
const arrayLength = (source, name, file) => {
  const literal = arrayLiteral(source, name);
  if (!literal) throw new Error(`${file}: no array ${name}`);
  const value = vm.runInNewContext(`(${literal})`, Object.create(null), { timeout: 1000 });
  if (!Array.isArray(value)) throw new Error(`${file}: ${name} is not an array`);
  return value.length;
};

// A hand-built deck page: its card array (`cards`, or `sourceCards` on MPC-006) plus
// every array the page spreads into it with `<deck>.push(...other)` (MPC-005 adds
// `supplementalCards` this way).
export function deckSize(file) {
  const html = read(file);
  const deck = ['cards', 'sourceCards'].find(name => arrayLiteral(html, name));
  if (!deck) throw new Error(`${file}: no cards or sourceCards array`);
  let total = arrayLength(html, deck, file);
  for (const [, extra] of html.matchAll(new RegExp(`\\b${deck}\\.push\\(\\s*\\.\\.\\.\\s*(\\w+)`, 'g'))) total += arrayLength(html, extra, file);
  return total;
}

// coursework.js builds a deck for courses without their own deck page: a fixed number
// of cards per catalogued unit (the entries of `course.units.flatMap(u => [ ... ])`).
function generatedCardsPerUnit() {
  const js = read('coursework.js');
  const start = js.indexOf('const cards = course.units.flatMap(u => [');
  if (start < 0) throw new Error('coursework.js: generated flashcard deck not found');
  const body = js.slice(start, js.indexOf(']);', start));
  const perUnit = (body.match(/\{unit:u,\s*kind:/g) || []).length;
  if (!perUnit) throw new Error('coursework.js: could not count generated cards per unit');
  return perUnit;
}

const sessionDate = session => {
  const [month, year] = String(session).split(' ');
  const m = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(month);
  if (m < 0 || !/^\d{4}$/.test(year)) throw new Error(`Unrecognised paper session "${session}"`);
  return Number(year) * 12 + m;
};

export function computeStats() {
  const registry = JSON.parse(read('data/programmes.json'));
  const mapc = registry.programmes.find(p => p.code === 'MAPC');
  if (!mapc) throw new Error('data/programmes.json: no MAPC programme');
  const catalogue = JSON.parse(read('coursework-data.js').split('window.COURSEWORK = ')[1].trim().replace(/;$/, ''));
  const byCode = new Map(catalogue.courses.map(c => [c.code, c]));
  const desks = mapc.courses.filter(c => c.dashboard && exists(c.dashboard));
  const prep = mapc.courses.filter(c => !c.dashboard && c.href);

  const perUnit = generatedCardsPerUnit();
  const decks = desks.map(course => {
    const page = course.resources?.flashcards;
    if (page) return { code: course.code, cards: deckSize(page), from: page };
    const units = byCode.get(course.code)?.units?.length || 0;
    return { code: course.code, cards: units * perUnit, from: `coursework.js generated deck (${perUnit} per unit × ${units} units)` };
  }).filter(d => d.cards > 0);

  const sheets = catalogue.courses.flatMap(c => c.sheets.map(s => ({ code: c.code, file: fileOf(s.path) })));
  const missingSheets = sheets.filter(s => !exists(s.file));
  if (missingSheets.length) throw new Error(`Revision sheets missing on disk: ${missingSheets.map(s => s.file).join(', ')}`);

  const analysis = mapc.courses.filter(c => c.resources?.analysis && exists(c.resources.analysis));
  const answers = mapc.courses.filter(c => c.resources?.answers && exists(c.resources.answers));

  const papers = catalogue.courses.flatMap(c => (c.papers || []).filter(p => p.topics?.length).map(p => ({ code: c.code, session: p.session, units: new Set(p.topics.map(t => t[2]).filter(Boolean)) })));
  // Per course: verified papers, and for each unit the number of those papers that asked it
  // (a topic row is [question, label, unit id]; null units are unmapped).
  const papersPerCourse = {};
  for (const p of papers) {
    const row = papersPerCourse[p.code] ||= { papers: 0, units: {} };
    row.papers++;
    for (const u of p.units) row.units[u] = (row.units[u] || 0) + 1;
  }
  for (const row of Object.values(papersPerCourse)) row.units = Object.fromEntries(Object.entries(row.units).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })));
  const ordered = [...papers].sort((a, b) => sessionDate(a.session) - sessionDate(b.session));

  const unitPages = desks.flatMap(c => {
    const dir = path.join(root, c.folder, 'units');
    return existsSync(dir) ? readdirSync(dir).filter(f => /^block-\d+-unit-\d+\.html$/.test(f)) : [];
  });
  const catalogueUnits = catalogue.courses.reduce((n, c) => n + c.units.length, 0);
  if (unitPages.length !== catalogueUnits) throw new Error(`Unit pages on disk (${unitPages.length}) differ from catalogued units (${catalogueUnits}); run npm run generate`);

  // Structure-only programmes (BAPCH, MAEG): courses listed in the programme's structure
  // file whose generated course page exists in the programme folder.
  const allPapers = JSON.parse(read('coursework/papers.json'));
  const hubs = Object.fromEntries(registry.programmes.filter(p => p.structure).map(p => {
    const data = JSON.parse(read(p.structure));
    const pages = data.courses.filter(c => exists(`${p.folder}/${c.code.toLowerCase()}.html`));
    if (pages.length !== data.courses.length) throw new Error(`${p.code}: ${data.courses.length - pages.length} course page(s) missing in ${p.folder}/; run node scripts/build-registry.mjs`);
    if (!exists(p.homePage)) throw new Error(`${p.code}: hub page ${p.homePage} missing`);
    const row = { value: pages.length, hub: p.homePage, source: `${p.structure}: entries of courses[] whose page ${p.folder}/<code>.html exists (hub ${p.homePage}).` };
    // Past-paper analysis of the programme's courses: verified records in coursework/papers.json and the
    // generated page ${p.folder}/<code>-pyq.html (scripts/pyq_bapch.py). Kept apart from the MAPC `stats`.
    const withPapers = data.courses.filter(c => allPapers[c.code]?.length);
    if (withPapers.length) {
      const missingPages = withPapers.filter(c => !exists(`${p.folder}/${c.code.toLowerCase()}-pyq.html`));
      if (missingPages.length) throw new Error(`${p.code}: past-paper page missing for ${missingPages.map(c => c.code).join(', ')}; run sh scripts/py.sh scripts/build_pyq_analysis.py`);
      const list = withPapers.flatMap(c => allPapers[c.code].map(x => ({ code: c.code, session: x.session, units: new Set(x.topics.map(t => t[2]).filter(Boolean)) })));
      const sorted = [...list].sort((a, b) => sessionDate(a.session) - sessionDate(b.session));
      const perCourse = {};
      for (const x of list) {
        const r = perCourse[x.code] ||= { papers: 0, units: {} };
        r.papers++;
        for (const u of x.units) r.units[u] = (r.units[u] || 0) + 1;
      }
      for (const r of Object.values(perCourse)) r.units = Object.fromEntries(Object.entries(r.units).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })));
      row.pyqAnalysisPages = { value: withPapers.length, source: `${p.structure} courses with verified papers in coursework/papers.json whose page ${p.folder}/<code>-pyq.html exists.` };
      row.verifiedPapers = {
        value: list.length, courses: withPapers.length, first: sorted[0].session, last: sorted.at(-1).session, perCourse,
        source: `coursework/papers.json: records of the ${p.code} courses above (official papers, each with a topics map); first/last are the earliest and latest \`session\`; perCourse counts papers and, per unit id, the papers with at least one question mapped to that unit.`,
      };
    }
    return [p.code, row];
  }));

  return {
    $comment: 'Generated by scripts/site-stats.mjs from the files named in each `source`. Do not edit by hand; run node scripts/site-stats.mjs.',
    programme: 'MAPC',
    // `stats` counts MAPC material only.
    stats: {
      studyDesks: { value: desks.length, source: 'data/programmes.json: MAPC courses with a `dashboard` whose file exists.' },
      preparationPages: { value: prep.length, source: 'data/programmes.json: MAPC courses with an `href` and no dashboard (practical, internship and project preparation pages).' },
      courses: { value: desks.length + prep.length, source: 'studyDesks + preparationPages: every MAPC course listed in data/programmes.json.' },
      flashcards: {
        value: decks.reduce((n, d) => n + d.cards, 0),
        courses: decks.length,
        perCourse: Object.fromEntries(decks.map(d => [d.code, d.cards])),
        source: 'Courses with a registry `resources.flashcards` page: length of the page\'s `cards` (or `sourceCards`) array plus every array spread into it with `.push(...)`. Other study-desk courses: coursework.js builds the deck from coursework-data.js, cards per unit (counted from coursework.js) × catalogued units.',
      },
      revisionSheets: { value: sheets.length, courses: new Set(sheets.map(s => s.code)).size, source: 'coursework-data.js: entries of courses[].sheets (one printable revision sheet per block); every file checked on disk.' },
      pyqAnalysisPages: { value: analysis.length, source: 'data/programmes.json: MAPC courses whose `resources.analysis` page exists.' },
      verifiedPapers: {
        value: papers.length,
        courses: new Set(papers.map(p => p.code)).size,
        first: ordered[0]?.session ?? null,
        last: ordered.at(-1)?.session ?? null,
        perCourse: papersPerCourse,
        source: 'coursework-data.js: courses[].papers records with a non-empty `topics` map (verified question papers mapped to topics); first/last are the earliest and latest `session`; perCourse counts each course\'s papers and, per unit id (third field of a topic row), the papers with at least one question mapped to that unit.',
      },
      answerBanks: { value: answers.length, source: 'data/programmes.json: MAPC courses whose `resources.answers` page exists.' },
      unitPages: { value: unitPages.length, source: '<course folder>/units/block-<b>-unit-<n>.html files for MAPC study-desk courses; must equal the units catalogued in coursework-data.js.' },
      blocks: { value: catalogue.courses.reduce((n, c) => n + c.blocks.length, 0), source: 'coursework-data.js: entries of courses[].blocks (prescribed IGNOU blocks).' },
    },
    // Course outlines (structure-only course pages) per programme hub; not MAPC study desks.
    programmeHubs: hubs,
  };
}

export const renderStats = () => JSON.stringify(computeStats(), null, 2) + '\n';

// Returns true when data/site-stats.json matches a fresh count.
export async function statsUpToDate() {
  let current = '';
  try { current = await readFile(path.join(root, STATS_PATH), 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return current === renderStats();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    if (!(await statsUpToDate())) { console.error(`${STATS_PATH} is out of date. Run node scripts/site-stats.mjs`); process.exit(1); }
    console.log(`${STATS_PATH} is up to date.`);
  } else {
    const next = renderStats();
    let current = '';
    try { current = await readFile(path.join(root, STATS_PATH), 'utf8'); } catch {}
    if (next !== current) await writeFile(path.join(root, STATS_PATH), next);
    const { stats, programmeHubs } = JSON.parse(next);
    console.log(`${next === current ? 'Unchanged' : 'Updated'} ${STATS_PATH}: ${Object.entries(stats).map(([k, v]) => `${k}=${v.value}`).join(', ')}; hub course pages: ${Object.entries(programmeHubs).map(([k, v]) => `${k}=${v.value}${v.verifiedPapers ? ` (past papers ${v.verifiedPapers.value} for ${v.pyqAnalysisPages.value} courses)` : ''}`).join(', ')}`);
  }
}
