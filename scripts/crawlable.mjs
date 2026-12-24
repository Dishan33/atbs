// Plain-HTML content for pages whose main content is otherwise drawn by JavaScript, so that it is
// readable without JS (crawlers, no-JS readers). Used by scripts/build-site.mjs at build time; nothing
// here is written back to the source files, so the output is regenerated from the data on every build.
//
// Only existing text is rendered: course codes/titles, unit titles and page copy from coursework-data.js
// and coursework.js, and the flashcard topics/questions/answers from each deck's own inline data.
//
// 1. coursework.html: coursework.js replaces <main id="content"> with the interactive map. The build fills
//    the marked region inside <main> (<!-- coursework-index --> … <!-- /coursework-index -->) with every
//    course, linked to its study desk (dashboard), and every unit, linked to its unit-notes page.
// 2. Flashcard decks in FLASHCARD_LIST_PAGES: the cards are drawn one at a time by inline scripts. The build
//    evaluates only the deck's data declarations (node:vm, empty context, no DOM) and adds every card,
//    grouped by topic, as a <details> list at the end of <main>. flashcard-format.js keeps the deck's
//    keyboard help above the list and keeps the list's keys away from the deck shortcuts.
import vm from 'node:vm';

const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// coursework-data.js → window.COURSEWORK (same parsing as the link check in build-site.mjs).
export const parseCatalogue = text => JSON.parse(text.split('window.COURSEWORK = ')[1].trim().replace(/;$/, ''));

export const COURSEWORK_INDEX_RE = /<!-- coursework-index -->[\s\S]*?<!-- \/coursework-index -->/;

// Unit-notes pages live next to the course dashboard: <course folder>/units/block-B-unit-U.html.
// The folder keeps the data's own URL encoding (e.g. MPC%20001%20-%20Cognitive%20Psychology).
const unitHref = (course, unit) => `${course.dashboard.slice(0, course.dashboard.lastIndexOf('/'))}/units/block-${unit.block}-unit-${unit.unit}.html`;

export function renderCourseworkIndex(catalogue) {
  // Heading and intro copy are the catalogue overview's own (coursework.js overview()).
  const courses = catalogue.courses.map(c => {
    const id = `cw-index-${c.code.toLowerCase()}`;
    const links = [`<a href="${esc(c.dashboard)}">Open study desk →</a>`];
    if (c.existingFlashcards) links.push(`<a href="${esc(c.existingFlashcards)}">Open ${esc(c.code)} flashcards →</a>`);
    const blocks = c.blocks.map(b => {
      const units = c.units.filter(u => u.block === b.number);
      if (!units.length) return '';
      return `<h3>Block ${b.number}</h3><ol class="cw-index-units" role="list">${units.map(u => `<li><a href="${esc(unitHref(c, u))}"><span class="cw-index-unit-no">Unit ${u.unit}:</span> ${esc(u.title)}</a></li>`).join('')}</ol>`;
    }).join('');
    return `<section class="course-tile cw-index-course" aria-labelledby="${id}"><span class="code">YEAR ${c.year} / ${esc(c.code)}</span><h2 id="${id}">${esc(c.title)}</h2><p>${c.blocks.length} blocks · ${c.units.length} units</p><p class="cw-index-links">${links.join(' ')}</p>${blocks}</section>`;
  }).join('');
  return `<section class="cw-index" aria-labelledby="cw-index-title"><p class="eyebrow">IGNOU MAPC · Coursework map</p><h1 id="cw-index-title">Every block.<br>A place to start.</h1>`
    + '<p class="intro">The six core theory courses, Industrial &amp; Organisational specialisation and Applied Positive Psychology elective, organised by prescribed unit.</p>'
    + '<p class="intro">This map covers the MAPC programme only. For BA Psychology Honours and MA English, see the <a href="ba-psychology/">BAPCH</a> and <a href="ma-english/">MEG</a> programme pages.</p>'
    + `<div class="course-grid cw-index-courses">${courses}</div></section>`;
}

// Idempotent: the markers stay, so the output can be processed again.
export function injectCourseworkIndex(html, catalogue) {
  if (!COURSEWORK_INDEX_RE.test(html)) throw new Error('coursework.html: missing the <!-- coursework-index --> … <!-- /coursework-index --> markers inside <main id="content">');
  return html.replace(COURSEWORK_INDEX_RE, () => `<!-- coursework-index -->${renderCourseworkIndex(catalogue)}<!-- /coursework-index -->`);
}

export const FLASHCARD_LIST_PAGES = new Set([
  'MPC 004 - Social Psychology/Flashcards & Notes/MPC004_Flashcards.html',
  'MPC 005 - Research Methods/Flashcards & Notes/MPC005_Flashcards.html',
]);

export const CRAWLABLE_JS_CLASS = 'igk-js';

// The deck's data, exactly as the page builds it: the inline script that declares `const cards=[…]`, up to
// its first DOM statement (`let topic=…`), plus the `frameworkFor` / `rangeGroups` block (MPC-005 "Exam answer
// build" prompts) and the `const sourceAnchors={…};` declaration when present.
// MPC-005 also pushes supplementalCards (with their indexes) and supplementalAnswers in that range.
export function flashcardData(html, file) {
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m => !/\bsrc\s*=/i.test(m[1])).map(m => m[2]);
  const deck = inline.find(text => /\bconst cards\s*=\s*\[/.test(text));
  if (!deck) throw new Error(`${file}: no inline "const cards=[…]" for the static flashcard list`);
  const end = deck.search(/^let topic\s*=/m);
  if (end < 0) throw new Error(`${file}: the card data is not followed by "let topic=…"; update scripts/crawlable.mjs`);
  const buildScript = inline.find(text => /\bconst frameworkFor\s*=/.test(text));
  let buildCode = '';
  if (buildScript) {
    const buildEnd = buildScript.search(/^const baseDraw\s*=/m);
    if (buildEnd < 0) throw new Error(`${file}: frameworkFor is not followed by "const baseDraw=…"; update scripts/crawlable.mjs`);
    buildCode = buildScript.slice(0, buildEnd);
  }
  const anchors = inline.map(text => text.match(/^const sourceAnchors\s*=\s*\{[\s\S]*?^\};/m)?.[0]).find(Boolean) || '';
  const code = `${deck.slice(0, end)}\n${buildCode}\n${anchors}\n(() => {\n`
    + `  const answerBuilds = [];\n`
    + `  if (typeof frameworkFor === 'function' && typeof priorityByCard !== 'undefined') {\n`
    + `    for (const c of cards) { const p = priorityByCard[c[3]]; if (p) answerBuilds[c[3]] = frameworkFor(c[0], p.marks); }\n`
    + `  }\n`
    + `  return { cards, detailedAnswers: typeof detailedAnswers === 'undefined' ? [] : detailedAnswers, answerBuilds, sourceAnchors: typeof sourceAnchors === 'undefined' ? {} : sourceAnchors };\n`
    + `})();`;
  const data = vm.runInNewContext(code, {}, { filename: file, timeout: 2000 });
  const cards = Array.from(data.cards, c => Array.from(c));
  if (!cards.length || cards.some(c => typeof c[0] !== 'string' || typeof c[1] !== 'string' || typeof c[2] !== 'string')) throw new Error(`${file}: unexpected card data`);
  return { cards, detailedAnswers: Array.from(data.detailedAnswers), answerBuilds: Array.from(data.answerBuilds), sourceAnchors: { ...data.sourceAnchors } };
}

// The answer the deck shows: the detailed answer (page HTML, set with innerHTML there) when the card has one,
// else the card's own answer text; then the card's "Exam answer build" prompt (MPC-005) and source anchor when present.
function answerHtml(card, data) {
  const detailed = Number.isInteger(card[3]) ? data.detailedAnswers[card[3]] : undefined;
  let out = typeof detailed === 'string' ? detailed : `<p>${esc(card[2])}</p>`;
  const build = Number.isInteger(card[3]) ? data.answerBuilds[card[3]] : undefined;
  if (typeof build === 'string') out += build;
  const note = data.sourceAnchors[card[1]];
  if (typeof note === 'string') out += `<p class="fc-list-source">${note}</p>`;
  return out;
}

// Returns { section, style } for injectFlashcardList, built from the source page (before the build edits it).
export function renderFlashcardList(html, file) {
  const data = flashcardData(html, file);
  // The heading is the page's own <title> (e.g. "MPC-004 Flashcards").
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1].trim();
  if (!title) throw new Error(`${file}: no <title> for the flashcard list heading`);
  const topics = [...new Set(data.cards.map(c => c[0]))];
  const groups = topics.map((topic, n) => {
    const id = `fc-list-topic-${n + 1}`;
    const items = data.cards.filter(c => c[0] === topic).map(c => `<li><details><summary>${esc(c[1])}</summary><div class="fc-list-answer">${answerHtml(c, data)}</div></details></li>`).join('');
    return `<section class="fc-list-group" aria-labelledby="${id}"><h3 id="${id}">${esc(topic)}</h3><ol class="fc-list-cards" role="list">${items}</ol></section>`;
  }).join('');
  const section = `<section class="fc-list" data-flashcard-list aria-labelledby="fc-list-title"><h2 id="fc-list-title">${title}</h2>${groups}</section>`;
  return { section, style: FLASHCARD_LIST_STYLE };
}

// Theme-aware through the design tokens (assets/css/tokens.css); the topic colour follows each deck's
// own accent (--sun on MPC-004, --mint on MPC-005). Hidden before first paint when JS is enabled until
// flashcard-format.js finishes formatting the deck and updates the heading (no flash; visible with JS off).
const FLASHCARD_LIST_STYLE = '<style data-flashcard-list-style>'
  + `.${CRAWLABLE_JS_CLASS} .fc-list:not([data-fc-ready]){display:none}`
  + '.fc-list{border-top:1px solid var(--line);margin-top:2.5rem;padding-top:1.5rem}'
  + '.fc-list h2{font:600 clamp(1.35rem,3vw,1.6rem)/1.3 var(--font);margin:0 0 .25rem}'
  + '.fc-list h3{color:var(--sun,var(--mint,var(--primary)));font:600 1rem/1.4 var(--font);margin:1.75rem 0 .6rem}'
  + '.fc-list-cards{list-style:none;margin:0;padding:0}'
  + '.fc-list-cards>li{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-md,8px);margin:0 0 .5rem}'
  + '.fc-list summary{cursor:pointer;font-size:1rem;font-weight:600;line-height:1.45;min-height:var(--tap,44px);overflow-wrap:anywhere;padding:.7rem 1rem}'
  + '.fc-list summary:focus-visible{border-radius:var(--radius-md,8px);outline:2px solid var(--focus,var(--primary));outline-offset:2px}'
  + '.fc-list-answer{border-top:1px solid var(--line);color:var(--text);font-size:1rem;line-height:1.7;overflow-wrap:anywhere;padding:.75rem 1rem 1rem}'
  + '.fc-list-answer p{margin:0 0 .75rem}.fc-list-answer ul{margin:0 0 1rem;padding-left:1.25rem}.fc-list-answer li{margin:0 0 .4rem}'
  + '.fc-list-answer em{color:var(--primary);font-style:normal}'
  + '.fc-list-answer .answer-build{background:var(--surface-2);border-left:2px solid var(--primary);border-radius:0 var(--radius-sm,4px) var(--radius-sm,4px) 0;margin:1rem 0 0;padding:.65rem .85rem}'
  + '.fc-list-answer .answer-build div{color:var(--primary);font:700 .75rem var(--font);letter-spacing:.08em;text-transform:uppercase}'
  + '.fc-list-answer .answer-build p{color:var(--text-2);font-size:.9rem;line-height:1.55;margin:.3rem 0 0}'
  + '.fc-list-source{border-top:1px solid var(--line);color:var(--text-2);font-size:.85rem;font-style:italic;margin-top:1rem!important;padding-top:.6rem}'
  + '</style>';

// Idempotent: does nothing when the list is already there.
export function injectFlashcardList(html, list, file) {
  if (html.includes('data-flashcard-list')) return html;
  const end = html.indexOf('</main>');
  if (end < 0) throw new Error(`${file}: no </main> for the static flashcard list`);
  html = html.slice(0, end) + list.section + html.slice(end);
  return html.replace(/<\/head>/i, `${list.style}</head>`);
}

// 3. BAPCH hub (ba-psychology/index.html): the hub links to the 18 course pages, and each course page with
//    unit notes lists its unit-notes pages. The build adds, just before <!-- registry:end --> inside <main>,
//    every BPCC core course, plus every BPCE elective whose unit-notes pages exist (at least one
//    ba-psychology/<code>/block-*-unit-*.html on disk: BPCE-141 to BPCE-143), with its course-page link and all
//    its unit-notes links, grouped by block, so the units are one link from the hub. Block headings and
//    unit titles/hrefs are read from each course page's own "Blocks and units" list (exactly as the
//    course page shows them); course code, title and semester come from
//    data/programmes/bapch-structure.json, which is also used to check that no unit is missing, for
//    electives as strictly as for core courses. BPCE electives with outlines only are not listed, nor is
//    BPCE-144 (no blocks; its Handbook on Dissertation notes are linked from ba-psychology/bpce-144.html).
//    The list is for readers and crawlers without JavaScript: the early head script marks <html> with
//    BAPCH_HUB_JS_CLASS before first paint on this page only, and the injected style hides the list
//    under that class (display:none, so it is also out of the accessibility tree), so with JS the hub
//    looks as before.
export const BAPCH_HUB_FILE = 'ba-psychology/index.html';
export const BAPCH_HUB_JS_CLASS = CRAWLABLE_JS_CLASS;
const REGISTRY_END = '<!-- registry:end -->';

// { code, title, semester, href, blocks: [{ heading, units: [{ href, no, title }] }] } per BPCC course and
// per BPCE elective with unit notes on disk.
// readPage(file) returns the source HTML of a repo file; exists(file) tells whether a repo file exists.
export function bapchUnitIndex(structure, readPage, exists) {
  const cores = structure.courses.filter(c => c.type === 'core');
  if (cores.length !== 14) throw new Error(`bapch-structure.json: expected 14 core courses, found ${cores.length}`);
  const unitFiles = c => (c.blocks || []).flatMap(b => (b.units || []).map(u => `ba-psychology/${c.code.toLowerCase()}/block-${b.block}-unit-${u.unit}.html`));
  const electives = structure.courses.filter(c => c.type !== 'core' && unitFiles(c).some(f => exists(f)));
  return [...cores, ...electives].map(c => {
    const slug = c.code.toLowerCase();
    const href = `${slug}.html`;
    const page = readPage(`ba-psychology/${href}`);
    const blocks = [...page.matchAll(/<section class="ct-block"[^>]*><h3 id="block-(\d+)-h">([^<]+)<\/h3>[\s\S]*?<ol class="ct-units">([\s\S]*?)<\/ol>/g)].map(m => ({
      block: Number(m[1]),
      heading: m[2].trim(),
      units: [...m[3].matchAll(/<li><a href="([^"]+)"><span class="ct-unit-no">(Unit \d+)<\/span> ([^<]+)<\/a><\/li>/g)].map(u => ({ href: u[1], no: u[2], title: u[3].trim() })),
    }));
    const expected = c.blocks.flatMap(b => b.units.map(u => `${slug}/block-${b.block}-unit-${u.unit}.html`));
    const found = blocks.flatMap(b => b.units.map(u => u.href));
    if (expected.join() !== found.join()) throw new Error(`ba-psychology/${href}: unit links differ from bapch-structure.json (${found.length} on the page, ${expected.length} in the data)`);
    for (const link of found) if (!exists(`ba-psychology/${link}`)) throw new Error(`BAPCH hub unit index: ba-psychology/${link} does not exist`);
    return { code: c.code, title: c.title, semester: c.semester, href, blocks };
  });
}

export function renderBapchUnitIndex(index) {
  const courses = index.map(c => {
    const id = `bapch-units-${c.code.toLowerCase()}`;
    const blocks = c.blocks.map(b => `<h4>${b.heading}</h4><ol class="bapch-units-list" role="list">${b.units.map(u => `<li><a href="${u.href}"><span class="bapch-unit-no">${u.no}</span> ${u.title}</a></li>`).join('')}</ol>`).join('');
    return `<li class="bapch-units-course"><section aria-labelledby="${id}"><small>Semester ${c.semester} · ${esc(c.code)}</small><h3 id="${id}"><a href="${c.href}">${esc(c.title)}</a></h3>${blocks}</section></li>`;
  }).join('');
  // Heading: "Unit notes", the hub's own wording ("Unit notes for all 17 block-based courses …").
  return `<section class="bapch-units" data-bapch-units aria-labelledby="bapch-units-h"><h2 class="label" id="bapch-units-h">Unit notes</h2><ol class="bapch-units-courses" role="list">${courses}</ol></section>`;
}

// Theme-aware through the design tokens (assets/css/tokens.css); no transitions or animation.
const BAPCH_UNITS_STYLE = '<style data-bapch-units-style>'
  + `.${BAPCH_HUB_JS_CLASS} .bapch-units{display:none}`
  + '.bapch-units{margin:var(--section-gap,3rem) 0 0;min-width:0}'
  + '.bapch-units-courses,.bapch-units-list{list-style:none;margin:0;padding:0}'
  + '.bapch-units-course{border-top:1px solid var(--line);padding:var(--space-4,1rem) 0}'
  + '.bapch-units-course small{color:var(--text-3);display:block;font-size:var(--text-sm,.875rem)}'
  + '.bapch-units h3{font-size:var(--text-md,1.05rem);line-height:1.35;margin:var(--space-1,.25rem) 0 var(--space-2,.5rem);overflow-wrap:anywhere}'
  + '.bapch-units h4{color:var(--text-2);font-size:var(--text-sm,.875rem);font-weight:600;line-height:1.4;margin:var(--space-3,.75rem) 0 var(--space-1,.25rem);overflow-wrap:anywhere}'
  + '.bapch-units a{color:var(--primary);overflow-wrap:anywhere}'
  + '.bapch-units h3 a{align-items:center;display:inline-flex;min-height:var(--tap,44px);max-width:100%}'
  + '.bapch-units-list a{box-sizing:border-box;display:block;line-height:1.4;min-height:var(--tap,44px);padding:.6rem 0}'
  + '.bapch-unit-no{color:var(--text-3);font-size:var(--text-sm,.875rem);font-weight:600;white-space:nowrap}'
  + '.bapch-units a:focus-visible{border-radius:var(--radius-sm,4px);outline:2px solid var(--focus,var(--primary));outline-offset:2px}'
  + '</style>';

// Idempotent: does nothing when the list is already there.
export function injectBapchUnitIndex(html, index) {
  if (html.includes('data-bapch-units')) return html;
  const at = html.indexOf(REGISTRY_END);
  if (at < 0 || at > html.indexOf('</main>')) throw new Error(`${BAPCH_HUB_FILE}: no ${REGISTRY_END} inside <main> for the unit-notes list`);
  html = html.slice(0, at) + renderBapchUnitIndex(index) + html.slice(at);
  return html.replace(/<\/head>/i, `${BAPCH_UNITS_STYLE}</head>`);
}
