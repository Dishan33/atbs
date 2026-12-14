// Verify the generated BAPCH/MAEG pages against their structure files.
//
//   node scripts/check-programmes.mjs [dist]
//
// Courses with verified papers in coursework/papers.json also get their past-paper analysis page
// (<folder>/<code>-pyq.html) checked: one h1, every paper linked with its checksum, unit rows = the
// structure file's units, a link back to the course page, and the course page links to it.
// Reads data/programmes/*-structure.json directly (not through the registry code)
// and checks every hub and course page in the repo (and in dist/ when given):
// course counts, block and unit counts and order, titles, checklist rows, and
// that every egyankosh.ac.in / ignou.ac.in URL in a page comes from the structure
// JSON or the research notes in docs/programmes/. Exits 1 on any failure.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tidyTitle } from './programme-pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = process.argv[2] ? path.resolve(process.argv[2]) : null;
const PROGRAMMES = [
  { code: 'BAPCH', folder: 'ba-psychology', structure: 'data/programmes/bapch-structure.json', notes: 'docs/programmes/BAPCH.md', courses: 18, units: true },
  { code: 'MAEG', folder: 'ma-english', structure: 'data/programmes/meg-structure.json', notes: 'docs/programmes/MEG.md', courses: 20, units: false },
];
const errors = [];
const fail = (where, message) => errors.push(`${where}: ${message}`);
const decode = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const text = html => decode(html.replace(/<span class="visually-hidden">[\s\S]*?<\/span>|<span class="ct-ext"[^>]*>[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const officialHost = /^https?:\/\/(?:[a-z0-9-]+\.)*(?:egyankosh\.ac\.in|ignou\.ac\.in)\//i;

// Verified past papers (coursework/papers.json): a structure-only course with records has a PYQ analysis
// page <folder>/<code>-pyq.html (scripts/pyq_bapch.py); its official paper URLs are allowed on that page.
const papers = JSON.parse(readFileSync(path.join(root, 'coursework/papers.json'), 'utf8'));
const rows = [];
const pyqRows = [];
for (const prog of PROGRAMMES) {
  const data = JSON.parse(readFileSync(path.join(root, prog.structure), 'utf8'));
  const notes = readFileSync(path.join(root, prog.notes), 'utf8');
  // Allowed official URLs: everything in the structure JSON and the research notes.
  const allowed = new Set();
  JSON.stringify(data).replace(/https?:\/\/[^"\s]+/g, url => allowed.add(url));
  notes.replace(/https?:\/\/[^\s)>\]]+/g, url => allowed.add(url));
  if (data.courses.length !== prog.courses) fail(prog.structure, `expected ${prog.courses} courses, found ${data.courses.length}`);
  for (const base of [root, dist].filter(Boolean)) {
    const where = base === root ? 'repo' : 'dist';
    const dir = path.join(base, prog.folder);
    if (!existsSync(dir)) { fail(`${where}/${prog.folder}`, 'folder missing'); continue; }
    const files = readdirSync(dir).filter(f => f.endsWith('.html')).sort();
    const withPyq = data.courses.filter(c => papers[c.code]?.length);
    const expected = ['index.html', ...data.courses.map(c => `${c.code.toLowerCase()}.html`), ...withPyq.map(c => `${c.code.toLowerCase()}-pyq.html`)].sort();
    if (JSON.stringify(files) !== JSON.stringify(expected)) fail(`${where}/${prog.folder}`, `pages ${files.join(',')} != ${expected.join(',')}`);
    let urls = 0;
    const checkUrls = (file, html, extra = new Set()) => {
      for (const [, url] of html.matchAll(/\bhref="([^"]+)"/g)) {
        const u = decode(url);
        if (!officialHost.test(u)) continue;
        urls++;
        if (!allowed.has(u) && !extra.has(u)) fail(`${where}/${file}`, `URL not in structure JSON, docs or coursework/papers.json: ${u}`);
      }
    };
    // Hub: one card per course, in the structure's group order, linking to the course page.
    const hubFile = `${prog.folder}/index.html`;
    const hub = readFileSync(path.join(base, hubFile), 'utf8');
    checkUrls(hubFile, hub);
    const cards = [...hub.matchAll(/<a class="course" href="([^"]+)"><small>([^<]+)<\/small><h3>([\s\S]*?)<\/h3>/g)].map(m => ({ href: m[1], code: m[2].split(' · ')[0], title: text(m[3]) }));
    if (cards.length !== data.courses.length) fail(`${where}/${hubFile}`, `${cards.length} course cards, expected ${data.courses.length}`);
    for (const c of data.courses) {
      const card = cards.find(x => x.code === c.code);
      if (!card) { fail(`${where}/${hubFile}`, `no card for ${c.code}`); continue; }
      if (card.href !== `${c.code.toLowerCase()}.html`) fail(`${where}/${hubFile}`, `${c.code} card links to ${card.href}`);
      if (card.title !== c.title) fail(`${where}/${hubFile}`, `${c.code} card title "${card.title}" != "${c.title}"`);
    }
    // Course pages.
    for (const c of data.courses) {
      const file = `${prog.folder}/${c.code.toLowerCase()}.html`;
      const html = readFileSync(path.join(base, file), 'utf8');
      checkUrls(file, html);
      const h1 = text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] || '');
      if (h1 !== c.title) fail(`${where}/${file}`, `h1 "${h1}" != "${c.title}"`);
      const facts = text(html.match(/<p class="ct-facts">([\s\S]*?)<\/p>/)?.[1] || '');
      if (!facts.includes(`${c.credits} credits`)) fail(`${where}/${file}`, `credits ${c.credits} not shown`);
      if (c.semester && !facts.includes(`Semester ${c.semester}`)) fail(`${where}/${file}`, `semester ${c.semester} not shown`);
      if (c.year && !facts.includes(`Year ${c.year}`)) fail(`${where}/${file}`, `year ${c.year} not shown`);
      if (c.compulsory && !facts.includes('Compulsory')) fail(`${where}/${file}`, 'compulsory not shown');
      const hours = c.credits * 30;
      if (!html.includes(`<strong>${hours} hours</strong>`)) fail(`${where}/${file}`, `study hours ${hours} not shown`);
      if (c.egyankoshUrl ? !html.includes(`href="${c.egyankoshUrl}"`) : html.includes('on eGyanKosh<span')) fail(`${where}/${file}`, 'eGyanKosh course link wrong');
      if (!c.egyankoshUrl && !/No study material \(SLM\) for [A-Z]+-\d+ is on eGyanKosh yet/.test(html)) fail(`${where}/${file}`, 'missing "no SLM" notice');
      const blocks = c.blocks || [];
      const unitsExpected = blocks.reduce((n, b) => n + (b.units?.length || 0), 0);
      let blocksFound, unitsFound = 0;
      if (prog.units) {
        const sections = [...html.matchAll(/<section class="ct-block" id="([^"]+)"[^>]*><h3[^>]*>([\s\S]*?)<\/h3>([\s\S]*?)<\/section>/g)];
        blocksFound = sections.length;
        sections.forEach((s, i) => {
          const b = blocks[i];
          if (!b) return;
          const want = `Block ${b.block}: ${tidyTitle(b.title)}`;
          if (text(s[2]) !== want) fail(`${where}/${file}`, `block ${i + 1} heading "${text(s[2])}" != "${want}"`);
          const units = [...s[3].matchAll(/<li>([\s\S]*?)<\/li>/g)].map(m => text(m[1]));
          unitsFound += units.length;
          const wantUnits = (b.units || []).map(u => `Unit ${u.unit} ${tidyTitle(u.title)}`);
          if (JSON.stringify(units) !== JSON.stringify(wantUnits)) fail(`${where}/${file}`, `block ${b.block} units ${JSON.stringify(units)} != ${JSON.stringify(wantUnits)}`);
          if (!b.units?.length && /practical/i.test(b.title) && !s[3].includes('class="ct-practical"')) fail(`${where}/${file}`, `block ${b.block} not rendered as a practical block`);
        });
      } else {
        const items = [...(html.match(/<ol class="ct-units ct-block-list">([\s\S]*?)<\/ol>/)?.[1] || '').matchAll(/<li id="[^"]+">([\s\S]*?)<\/li>/g)].map(m => text(m[1]));
        blocksFound = items.length;
        const want = blocks.map(b => `Block ${b.block} ${tidyTitle(b.title)}`);
        if (JSON.stringify(items) !== JSON.stringify(want)) fail(`${where}/${file}`, `blocks ${JSON.stringify(items)} != ${JSON.stringify(want)}`);
      }
      if (blocksFound !== blocks.length) fail(`${where}/${file}`, `${blocksFound} blocks, expected ${blocks.length}`);
      if (unitsFound !== unitsExpected) fail(`${where}/${file}`, `${unitsFound} units, expected ${unitsExpected}`);
      const checks = (html.match(/<input type="checkbox"/g) || []).length;
      if (checks !== blocks.length) fail(`${where}/${file}`, `${checks} checklist rows, expected ${blocks.length}`);
      if (!blocks.length && !html.includes('No blocks or units are published')) fail(`${where}/${file}`, 'missing "no blocks" notice');
      if (!/Coming soon/.test(html)) fail(`${where}/${file}`, 'missing "Coming soon" panel');
      // Past-paper analysis: linked from the course page only when the page and verified papers exist.
      const list = papers[c.code] || [];
      const pyqName = `${c.code.toLowerCase()}-pyq.html`;
      const comingSoon = text(html.match(/<section class="ct-section" id="coming-soon"[\s\S]*?<\/section>/)?.[0] || '');
      if (list.length) {
        if (!html.includes(`<a href="${pyqName}">Open the ${c.code} past-paper analysis</a>`)) fail(`${where}/${file}`, `no link to ${pyqName}`);
        if (/past-paper analysis/i.test(comingSoon)) fail(`${where}/${file}`, '"Coming soon" still lists past-paper analysis');
        const pyqFile = `${prog.folder}/${pyqName}`;
        const pyq = readFileSync(path.join(base, pyqFile), 'utf8');
        const paperUrls = new Set(list.map(p => p.url));
        checkUrls(pyqFile, pyq, paperUrls);
        const h1s = [...pyq.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map(m => text(m[1]));
        const wantH1 = c.title ? `${c.code} ${c.title} — past-paper analysis` : `${c.code} past-paper analysis`;
        if (h1s.length !== 1 || h1s[0] !== wantH1) fail(`${where}/${pyqFile}`, `h1 ${JSON.stringify(h1s)}`);
        for (const p of list) {
          if (!pyq.includes(`href="${p.url}"`)) fail(`${where}/${pyqFile}`, `paper ${p.id} not linked`);
          if (!pyq.includes(`<code>${p.sha256.slice(0, 12)}</code>`)) fail(`${where}/${pyqFile}`, `paper ${p.id} checksum missing`);
        }
        const unitLinks = [...pyq.matchAll(/<a class="unit-title" href="([^"]+)"/g)].map(m => decode(m[1]));
        const wantLinks = blocks.flatMap(b => (b.units || []).map(u => u.egyankoshUrl));
        if (JSON.stringify(unitLinks) !== JSON.stringify(wantLinks)) fail(`${where}/${pyqFile}`, 'unit rows do not match the structure file units');
        if (!pyq.includes(`href="${c.code.toLowerCase()}.html"`)) fail(`${where}/${pyqFile}`, 'no link back to the course page');
        if (where === 'repo') pyqRows.push([c.code, list.length, list.reduce((n, p) => n + p.topics.length, 0), list.reduce((n, p) => n + p.topics.filter(t => t[2]).length, 0)]);
      } else if (html.includes(pyqName)) fail(`${where}/${file}`, `links ${pyqName} without verified papers`);
      if (!/Not affiliated with IGNOU/.test(html)) fail(`${where}/${file}`, 'missing disclaimer');
      if (where === 'repo') rows.push([prog.code, c.code, blocks.length, blocksFound, unitsExpected, unitsFound, checks]);
    }
    console.log(`${where}: ${prog.code} hub + ${data.courses.length} course pages checked, ${urls} official URLs all traced to ${path.basename(prog.structure)} / ${path.basename(prog.notes)}.`);
  }
}
console.log('\nProgramme  Course     Blocks(json/page)  Units(json/page)  Checklist');
for (const [p, c, bj, bp, uj, up, ch] of rows) console.log(`${p.padEnd(10)} ${c.padEnd(10)} ${`${bj}/${bp}`.padEnd(18)} ${`${uj}/${up}`.padEnd(17)} ${ch}`);
if (pyqRows.length) {
  console.log('\nPast-paper analysis pages (coursework/papers.json): Course  Papers  Questions  Mapped');
  for (const [c, n, q, m] of pyqRows) console.log(`  ${c.padEnd(10)} ${String(n).padEnd(7)} ${String(q).padEnd(10)} ${m}`);
}
const totals = rows.reduce((t, r) => ({ blocks: t.blocks + r[3], units: t.units + r[5] }), { blocks: 0, units: 0 });
console.log(`\n${rows.length} course pages; ${totals.blocks} blocks; ${totals.units} units.`);
if (errors.length) { console.error(`\nFAIL (${errors.length}):\n${errors.join('\n')}`); process.exit(1); }
console.log('PASS: generated programme pages match their structure files.');
