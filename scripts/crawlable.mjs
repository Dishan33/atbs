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
//    grouped by topic, as a <details> list at the end of <main> (MPC-004, MPC-005, MPC-006) or of the older
//    decks' <div class="main"> (MPC-001, MPC-002, MPC-003). Object decks (OBJECT_FLASHCARD_PAGES) group by
//    their own theme labels and show each card's question and answer. flashcard-format.js reveals the list
//    for JS readers, keeps the deck's keyboard help above it and keeps the list's keys away from the deck
//    shortcuts; the build adds it to decks that do not load it.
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
    // Same first step as the catalogue tiles in coursework.js: Block 1, Unit 1 notes, when the course lists it.
    const first = c.units.find(u => u.block === 1 && u.unit === 1);
    if (first) links.unshift(`<a href="${esc(unitHref(c, first))}" aria-label="Start with Unit 1 of ${esc(c.code)}">Start with Unit 1 →</a>`);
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

// Decks whose cards are objects {theme, title, front, back, …} (MPC-006 builds them from sourceCards + cardMeta),
// with the theme names in getThemeLabel(). The legacy copies are canonical to the course-folder decks.
export const OBJECT_FLASHCARD_PAGES = new Set([
  'MPC 001 - Cognitive Psychology/Flashcards & Notes/MPC001_Flashcards.html',
  'MPC 002 - Life Span Psychology/Flashcards & Notes/MPC002_Flashcards.html',
  'MPC 003 - Personality/Flashcards & Notes/MPC003_Flashcards.html',
  'MPC 006 - Statistics in Psychology/Flashcards & Notes/MPC006_Flashcards.html',
  'MPC 001/Flashcards & Notes/MPC001_Flashcards.html',
  'Second Exam/Flashcards & Notes/Lifespan_Flashcards.html',
]);

// 1b. assignments.html: assignments.js fills #assignment-results with one card per booklet, each linking to its
//     planning guide. The build fills the marked region (<!-- assignment-guides-index --> … <!-- /assignment-guides-index -->)
//     with a plain list of links to every guide (coursework/assignment-guides/*.html), in assignments-data.js order;
//     the link text is each guide page's own <title> without the " | igknow" suffix. coursework.css hides the list
//     when JS runs (igk-js, set before first paint), where the booklet cards already link to the same guides.
export const ASSIGNMENTS_FILE = 'assignments.html';
export const ASSIGNMENT_GUIDES_RE = /<!-- assignment-guides-index -->[\s\S]*?<!-- \/assignment-guides-index -->/;

// guides: [{ href, title }].
export function renderAssignmentGuideIndex(guides) {
  if (!guides.length) throw new Error(`${ASSIGNMENTS_FILE}: no assignment guides to list`);
  // Heading from the guides' own titles ("… assignment planning guide").
  return '<section class="ag-index" aria-labelledby="ag-index-title"><h3 id="ag-index-title">Assignment planning guides</h3>'
    + `<ul class="ag-index-list" role="list">${guides.map(g => `<li><a href="${esc(g.href)}">${esc(g.title)}</a></li>`).join('')}</ul></section>`;
}

// Idempotent: the markers stay, so the output can be processed again.
export function injectAssignmentGuideIndex(html, guides) {
  if (!ASSIGNMENT_GUIDES_RE.test(html)) throw new Error(`${ASSIGNMENTS_FILE}: missing the <!-- assignment-guides-index --> … <!-- /assignment-guides-index --> markers inside <main>`);
  return html.replace(ASSIGNMENT_GUIDES_RE, () => `<!-- assignment-guides-index -->${renderAssignmentGuideIndex(guides)}<!-- /assignment-guides-index -->`);
}

// 1c. assignments.html: "Next step" panel inside the booklets section (<!-- assignment-next-steps --> … markers).
//     One entry per course that has booklets (assignments-data.js), from the same catalogue as the coursework map
//     (coursework-data.js): each links to the course's Unit 1 notes. The unit list (block, unit, title) ships as
//     JSON in the panel so assignments.js can follow the course filter and, read only, the progress store
//     (mapc-progress-local-v2, item keys unit-block-B-unit-U) to point at the first unit not yet marked done, and
//     link to that unit's "Mark unit done" control (#unit-progress, scripts/build-site.mjs ensureUnitProgress).
//     Progress keys follow the course code (MPC-001 → m001, MPCE-046 → mpce046); build-site.mjs checks every
//     link against the unit page's own progress key.
export const ASSIGNMENT_NEXT_RE = /<!-- assignment-next-steps -->[\s\S]*?<!-- \/assignment-next-steps -->/;
export const progressKey = code => {
  const m = String(code).match(/^(MPCE?)-(\d{3})$/);
  if (!m) throw new Error(`no progress key for course ${code}`);
  return `${m[1] === 'MPC' ? 'm' : 'mpce'}${m[2]}`;
};

// codes: course codes in assignments-data.js order. Returns [{ code, key, title, base, units: [[block, unit, title]] }].
export function assignmentNextCourses(catalogue, codes) {
  return [...new Set(codes)].map(code => {
    const c = catalogue.courses.find(x => x.code === code);
    if (!c) throw new Error(`${ASSIGNMENTS_FILE}: ${code} has booklets but no unit notes in coursework-data.js`);
    if (!c.units.length) throw new Error(`${ASSIGNMENTS_FILE}: ${code} lists no units`);
    return { code, key: progressKey(code), title: c.title, base: `${c.dashboard.slice(0, c.dashboard.lastIndexOf('/'))}/units/`, units: c.units.map(u => [u.block, u.unit, u.title]) };
  });
}
export const nextUnitHref = (course, [block, unit]) => `${course.base}block-${block}-unit-${unit}.html`;

export function renderAssignmentNextSteps(courses) {
  if (!courses.length) throw new Error(`${ASSIGNMENTS_FILE}: no courses for the next-step panel`);
  const json = JSON.stringify(courses).replace(/</g, '\\u003c');
  const items = courses.map(c => {
    const [block, unit, title] = c.units[0];
    return `<li data-asg-next-course="${esc(c.code)}"><a href="${esc(nextUnitHref(c, c.units[0]))}" aria-label="${esc(`${c.code} Block ${block} Unit ${unit} notes: ${title}`)}"><span class="asg-next-code">${esc(c.code)}</span> <span class="asg-next-unit">Block ${block} Unit ${unit} notes</span></a></li>`;
  }).join('');
  return '<section class="asg-next" id="next-step" aria-labelledby="asg-next-title" data-asg-next>'
    + '<h3 id="asg-next-title">Next step: your course’s unit notes</h3>'
    + '<p class="asg-next-free">Each booklet below links to its course’s next unit notes. Every unit page has a “Mark unit done” button: saving progress is free and works on this device without an account.</p>'
    + '<div class="asg-next-focus" data-asg-next-focus hidden></div>'
    + `<details class="asg-next-all" data-asg-next-all><summary>Unit notes for all ${courses.length} courses</summary><ul class="asg-next-list" role="list">${items}</ul></details>`
    + `<script type="application/json" data-asg-next-data>${json}</script></section>`;
}

export function injectAssignmentNextSteps(html, courses) {
  if (!ASSIGNMENT_NEXT_RE.test(html)) throw new Error(`${ASSIGNMENTS_FILE}: missing the <!-- assignment-next-steps --> … <!-- /assignment-next-steps --> markers`);
  return html.replace(ASSIGNMENT_NEXT_RE, () => `<!-- assignment-next-steps -->${renderAssignmentNextSteps(courses)}<!-- /assignment-next-steps -->`);
}

export const FLASHCARD_LIST_PAGES = new Set([
  'MPC 004 - Social Psychology/Flashcards & Notes/MPC004_Flashcards.html',
  'MPC 005 - Research Methods/Flashcards & Notes/MPC005_Flashcards.html',
  ...OBJECT_FLASHCARD_PAGES,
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

// The `{…}` literal starting at text[start] (string- and comment-aware brace matching), or null.
function braceLiteral(text, start) {
  if (text[start] !== '{') return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      for (i++; i < text.length && text[i] !== ch; i++) if (text[i] === '\\') i++;
    } else if (ch === '/' && text[i + 1] === '/') {
      i = text.indexOf('\n', i); if (i < 0) return null;
    } else if (ch === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i + 2) + 1; if (i <= 0) return null;
    } else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

// Object decks (OBJECT_FLASHCARD_PAGES): the inline script that declares `const cards=[…]` (or MPC-006's
// `const sourceCards=[…]`, `const cardMeta=[…]` and `const cards=sourceCards.map(…)`), evaluated up to its
// first app statement (`let currentIndex…`), plus the theme-label object literal inside getThemeLabel().
// Anything unexpected throws, so the build fails rather than shipping a partial list.
export function objectFlashcardData(html, file) {
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m => !/\bsrc\s*=/i.test(m[1])).map(m => m[2]);
  const decks = inline.filter(text => /\bconst (?:cards|sourceCards)\s*=\s*\[/.test(text));
  if (decks.length !== 1) throw new Error(`${file}: expected one inline script with "const cards=[…]" for the static flashcard list, found ${decks.length}`);
  const deck = decks[0];
  const end = deck.search(/^let currentIndex\b/m);
  if (end < 0) throw new Error(`${file}: the card data is not followed by "let currentIndex…"; update scripts/crawlable.mjs`);
  const labelFn = deck.match(/function getThemeLabel\s*\(\s*\w+\s*\)\s*\{\s*const\s+\w+\s*=\s*(?=\{)/);
  if (!labelFn) throw new Error(`${file}: no theme label object in getThemeLabel(); update scripts/crawlable.mjs`);
  const labelsCode = braceLiteral(deck, labelFn.index + labelFn[0].length);
  if (!labelsCode) throw new Error(`${file}: unreadable theme label object in getThemeLabel()`);
  const code = `${deck.slice(0, end)}\n;({ cards: Array.from(cards, c => ({ ...c })), labels: (${labelsCode}) });`;
  const data = vm.runInNewContext(code, {}, { filename: file, timeout: 2000 });
  const cards = Array.from(data.cards, c => ({ theme: c.theme, title: c.title, front: c.front, back: c.back }));
  if (!cards.length || cards.some(c => ['theme', 'title', 'front', 'back'].some(k => typeof c[k] !== 'string' || !c[k].trim()))) throw new Error(`${file}: unexpected card data (every card needs theme, title, front and back text)`);
  const labels = { ...data.labels };
  if (Object.values(labels).some(v => typeof v !== 'string')) throw new Error(`${file}: unexpected theme label data`);
  return { cards, labels };
}

// Card titles and questions are plain text in the decks but are put into the card with innerHTML: keep any
// markup they carry, and escape bare &, < and > otherwise, so the list shows the same text the card does.
const plainOrHtml = s => /<\/?[a-z][^>]*>/i.test(s) ? s : s.replace(/&(?!(?:[a-z]+|#\d+|#x[\da-f]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderObjectFlashcardList(html, file) {
  const { cards, labels } = objectFlashcardData(html, file);
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1].trim();
  if (!title) throw new Error(`${file}: no <title> for the flashcard list heading`);
  const label = theme => (Object.hasOwn(labels, theme) ? labels[theme] : theme);
  const themes = [...new Set(cards.map(c => c.theme))];
  const groups = themes.map((theme, n) => {
    const id = `fc-list-topic-${n + 1}`;
    // The question and the answer as the deck's card shows them (<p>front</p>, then the answer HTML), styled by
    // the deck's own .card-body rules.
    const items = cards.filter(c => c.theme === theme).map(c => `<li><details><summary>${plainOrHtml(c.title)}</summary><div class="fc-list-answer"><div class="card-body fc-list-question"><p>${plainOrHtml(c.front)}</p></div><div class="card-body">${c.back}</div></div></details></li>`).join('');
    return `<section class="fc-list-group" aria-labelledby="${id}"><h3 id="${id}">${esc(label(theme))}</h3><ol class="fc-list-cards" role="list">${items}</ol></section>`;
  }).join('');
  const section = `<section class="fc-list" data-flashcard-list aria-labelledby="fc-list-title"><h2 id="fc-list-title">${title}</h2>${groups}</section>`;
  return { section, style: FLASHCARD_LIST_STYLE + OBJECT_FLASHCARD_LIST_STYLE, script: 'flashcard-format.js' };
}

// Returns { section, style } for injectFlashcardList, built from the source page (before the build edits it).
export function renderFlashcardList(html, file) {
  if (OBJECT_FLASHCARD_PAGES.has(file)) return renderObjectFlashcardList(html, file);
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

// Object decks: the question above the answer, set off like the card's front face; the deck's .card-body
// rules style both. No transitions or animation.
const OBJECT_FLASHCARD_LIST_STYLE = '<style data-flashcard-list-object-style>'
  + '.fc-list-answer .card-body{font-size:1rem}'
  + '.fc-list-answer .fc-list-question{border-bottom:1px solid var(--line);color:var(--text-2);margin:0 0 .75rem}'
  + '.fc-list-answer .fc-list-question p{margin:0 0 .75rem}'
  + '.fc-list-answer ol{margin:0 0 1rem;padding-left:1.25rem}'
  + '</style>';

// End of the deck's main content: </main>, or the close of the older decks' <div class="main"> wrapper.
function mainContentEnd(html) {
  const end = html.indexOf('</main>');
  if (end >= 0) return end;
  const open = html.match(/<div\b[^>]*\bclass\s*=\s*"main"[^>]*>/i);
  if (!open) return -1;
  const tags = /<div\b[^>]*>|<\/div\s*>/gi;
  tags.lastIndex = open.index + open[0].length;
  let depth = 1;
  for (let m; (m = tags.exec(html));) {
    if (m[0][1] === '/') { if (--depth === 0) return m.index; } else depth++;
  }
  return -1;
}

// Idempotent: does nothing when the list is already there. When the list needs flashcard-format.js (to be
// revealed for JS readers) and the page does not load it, it is added as a deferred script.
export function injectFlashcardList(html, list, file) {
  if (html.includes('data-flashcard-list')) return html;
  const end = mainContentEnd(html);
  if (end < 0) throw new Error(`${file}: no </main> (or <div class="main"> wrapper) for the static flashcard list`);
  html = html.slice(0, end) + list.section + html.slice(end);
  if (list.script && !html.includes(list.script)) {
    const prefix = '../'.repeat(file.split('/').length - 1);
    html = html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `<script defer src="${prefix}${list.script}"></script></body>`);
  }
  return html.replace(/<\/head>/i, `${list.style}</head>`);
}

// 2b. MA English course pages (ma-english/meg-NN.html, generated by scripts/programme-pages.mjs) link only to
//     the hub. The build adds, at the end of <main>, a list of every MEG course page with the registry's code
//     and title, in registry order; the current course is marked with aria-current="page".
//     pages: courseIndex(registry).pages (file -> { programme, course }).
export const isMegCoursePage = (file, pages) => {
  const page = pages?.get(file);
  return !!(page?.course && page.programme.slug === 'meg' && !page.pyq);
};

export function renderMegCourseNav(file, pages) {
  const { programme, course: current } = pages.get(file);
  const dir = file.slice(0, file.lastIndexOf('/') + 1);
  const items = programme.courses.filter(c => c.structureOnly && c.href).map(c => {
    if (!c.href.startsWith(dir)) throw new Error(`${file}: MEG course page ${c.href} is not in ${dir}`);
    const here = c.code === current.code;
    return `<li><a href="${esc(encodeURI(c.href.slice(dir.length)))}"${here ? ' aria-current="page"' : ''}><span class="ct-unit-no">${esc(c.code)}</span> ${esc(c.title)}</a></li>`;
  });
  if (items.length < 2) throw new Error(`${file}: fewer than two MEG course pages for the course list`);
  return `<nav class="ct-section ct-course-nav" data-course-nav aria-labelledby="course-nav-h"><h2 id="course-nav-h">Other ${esc(programme.shortName)} courses</h2><ol class="ct-units ct-course-list" role="list">${items.join('')}</ol></nav>`;
}

// Theme-aware through the design tokens; 44px tap targets; no transitions or animation.
const MEG_COURSE_NAV_STYLE = '<style data-course-nav-style>'
  + '.ct-course-list li{padding:0}'
  + '.ct-course-list a{box-sizing:border-box;display:flex;align-items:baseline;gap:.5em;min-height:var(--tap,44px);padding:.6rem 0;line-height:1.4;overflow-wrap:anywhere}'
  + '.ct-course-list .ct-unit-no{flex:none}'
  + '.ct-course-list a[aria-current="page"]{color:var(--text);font-weight:600;text-decoration:none}'
  + '.ct-course-list a:focus-visible{border-radius:var(--radius-sm,4px);outline:2px solid var(--focus,var(--primary));outline-offset:2px}'
  + '</style>';

// Idempotent: does nothing when the list is already there.
export function injectMegCourseNav(html, file, pages) {
  if (html.includes('data-course-nav')) return html;
  const end = html.lastIndexOf('</main>');
  if (end < 0) throw new Error(`${file}: no </main> for the MEG course list`);
  html = html.slice(0, end) + renderMegCourseNav(file, pages) + html.slice(end);
  return html.replace(/<\/head>/i, `${MEG_COURSE_NAV_STYLE}</head>`);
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
