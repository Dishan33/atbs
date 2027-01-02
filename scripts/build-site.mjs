// Dependency-free static release builder. Content regeneration is a separate task.
import { readdir, readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { loadRegistry, staleOutputs, courseFolders, REGISTRY_PATH } from './build-registry.mjs';
import { courseIndex, describe, applySeo, sitemap, urlFor, inSitemap, ORIGIN } from './seo.mjs';
import { isSearchable, searchEntry } from './search-index.mjs';
import { statsUpToDate, STATS_PATH } from './site-stats.mjs';
import { renderLanding, siteHeaderHtml, LANDING_PATH } from './build-landing.mjs';
import { normaliseScripts, SUPABASE_LIBRARY, VERCEL_ANALYTICS } from './page-scripts.mjs';
import { renderTeeStrip, renderPostExamBlock, TEE_PLACEHOLDER_RE, buildDateIndia, injectShare } from './discovery.mjs';
import { resolveLastmodDates } from './sitemap-lastmod.mjs';
import { parseCatalogue, injectCourseworkIndex, FLASHCARD_LIST_PAGES, renderFlashcardList, injectFlashcardList, BAPCH_HUB_FILE, CRAWLABLE_JS_CLASS, bapchUnitIndex, injectBapchUnitIndex, ASSIGNMENTS_FILE, injectAssignmentGuideIndex, assignmentNextCourses, nextUnitHref, injectAssignmentNextSteps, isMegCoursePage, injectMegCourseNav } from './crawlable.mjs';
import { injectBapchContinue } from './resume-inline.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
const assets = [
  'assignments.html', 'assignments.js', 'assignments-data.js', 'assignment-guide.css', 'coursework/assignment-sources.json', 'coursework/assignment-plans.json', 'positive-psychology.html', 'statistics-worked.html', 'index.html', 'mapc/index.html', 'coursework.html', 'practical-work.html', 'statistics-evidence.html', '404.html', 'privacy.html', 'terms.html', 'refunds.html', 'my-progress.html',
  'common-chrome.js',
  'course-registry.js',
  // IndexNow key file, served at /<key>.txt so search engines can verify URL submissions from this host.
  '19fb6eae9bc2e8d3866cdd05b2788296.txt',
  'favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'site.webmanifest',
  'supabase-client.js', 'usage.js', 'share.js', 'feedback.js', 'account-sync.js', 'app-auth.js', 'study-progress.js', 'unit-progress.js', 'save-prompt.js',
  'positive-psychology.js', 'flashcard-format.js','course-dashboard.css', 'course-dashboard.js', 'course-panel.css', 'course-nav.js', 'coursework.js', 'coursework-data.js', 'coursework-print.js', 'coursework.css',
  'coursework/COURSEWORK_AUDIT.md', 'coursework/io-source-review.json', 'coursework/handbook-sources.json', 'coursework/positive-sources.json', 'coursework/statistics-corpus.json',
  'coursework/statistics-question-map.json',
];
const extensions = new Set(['.html', '.css', '.js', '.pdf', '.svg', '.png', '.jpg', '.webp', '.woff2', '.txt']);
// iCloud conflict copies ("name 2.html", "Block4_Unit-3 2.pdf") are never release files.
const ICLOUD_DUPE = / \d+(\.[a-z0-9]+)$/i;
const sourceDupes = [];

async function collect(directory) {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true });
  const names = new Set(entries.map(e => e.name));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const relative = `${directory}/${entry.name}`;
    if (ICLOUD_DUPE.test(entry.name) && names.has(entry.name.replace(ICLOUD_DUPE, '$1'))) { sourceDupes.push(relative); continue; }
    if (entry.isDirectory()) await collect(relative);
    else if (entry.isFile() && extensions.has(path.extname(entry.name))) assets.push(relative);
    else if (entry.isSymbolicLink()) throw new Error(`Release assets must be regular files: ${relative}`);
  }
}

// Course folders (canonical + legacy aliases) come from the programme registry.
const registry = await loadRegistry();
const stale = await staleOutputs(registry);
if (stale.length) throw new Error(`Out of date with ${REGISTRY_PATH}: ${stale.join(', ')}. Run node scripts/build-registry.mjs`);
// The landing page's numbers are counted from the repository (scripts/site-stats.mjs).
if (!(await statsUpToDate())) throw new Error(`${STATS_PATH} is out of date. Run node scripts/site-stats.mjs && node scripts/build-landing.mjs`);
if (renderLanding() !== await readFile(path.join(root, LANDING_PATH), 'utf8')) throw new Error(`${LANDING_PATH} (landing page) is out of date. Run node scripts/build-landing.mjs`);
// The header wordmark is inlined in common-chrome.js and in the landing page; keep both in step with the brand file.
{
  const paths = (await readFile(path.join(root, 'assets/igknow-wordmark-inline.svg'), 'utf8')).match(/\sd="[^"]+"/g);
  for (const file of ['common-chrome.js', LANDING_PATH]) {
    const text = await readFile(path.join(root, file), 'utf8');
    if (!paths.every(d => text.includes(d))) throw new Error(`${file}: the inline igknow wordmark differs from assets/igknow-wordmark-inline.svg`);
  }
}
const registeredFolders = courseFolders(registry);
const topLevel = new Set((await readdir(root, { withFileTypes: true })).filter(e => e.isDirectory()).map(e => e.name));
for (const folder of registeredFolders) {
  if (!topLevel.has(folder)) throw new Error(`Registered course folder is missing: ${folder}`);
  await collect(folder);
}
// Guard against course material silently dropping out of the release.
for (const name of topLevel) {
  if (/^[A-Z]{2,5}\d? ?\d{3}\b/.test(name) && !registeredFolders.includes(name)) throw new Error(`Course-like folder is not in ${REGISTRY_PATH}: ${name}`);
}
await collect('coursework/templates');
await collect('coursework/handbooks');
await collect('coursework/assignments');
await collect('coursework/assignment-guides');
await collect('assets');

// Shared scripts every page needs, in dependency order. Pages that already load
// some of them keep their own tags; the rest are appended. Every external script
// is made `defer` (keeps relative order, never blocks first paint), the supabase-js
// CDN tag is removed (supabase-client.js loads it on demand), and inline
// study-progress init calls are queued to run after study-progress.js.
const addSharedScripts = (html, prefix) => normaliseScripts(html, prefix);

// The one brand font file (assets/css/tokens.css), preloaded with the same URL the CSS resolves to.
// Older pages and generators may still carry preloads of the retired Inter files; those are removed.
const FONT_FILES = ['bricolage-grotesque-var-latin.woff2'];
const fontPreload = (prefix, name) => `<link rel="preload" href="${prefix}assets/fonts/${name}" as="font" type="font/woff2" crossorigin>`;
const OLD_FONT_PRELOAD = /<link\b[^>]*\brel=["']preload["'][^>]*inter-latin-\d+\.woff2[^>]*>\s*/gi;
function ensureFontPreloads(html, prefix) {
  const hadPreload = /inter-latin-\d+\.woff2/i.test(html) || FONT_FILES.some(name => html.includes(name));
  html = html.replace(OLD_FONT_PRELOAD, '');
  if (!hadPreload) return html;
  const missing = FONT_FILES.filter(name => !new RegExp(`rel=["']preload["'][^>]*${name.replaceAll('.', '\\.')}`).test(html));
  return missing.length ? html.replace(/<link\b[^>]*\brel=["']stylesheet["'][^>]*>|<\/head>/i, m => missing.map(name => fontPreload(prefix, name)).join('') + m) : html;
}

// Favicons, manifest and theme colour on every page (brand/icons). Root-relative so they work at
// any depth on every host. Any existing icon/manifest/theme-color tags are replaced by this set.
const ICON_TAGS = '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest"><meta name="theme-color" content="#FAF6EE" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0B1514" media="(prefers-color-scheme: dark)">';
const OLD_ICON_TAGS = /<link\b[^>]*\brel=["'](?:shortcut icon|icon|apple-touch-icon|manifest)["'][^>]*>\s*|<meta\b[^>]*\bname=["']theme-color["'][^>]*>\s*/gi;
const ensureFavicon = html => html.replace(OLD_ICON_TAGS, '').replace(/<\/head>/i, `${ICON_TAGS}</head>`);

const ensureAnalytics = html => (html.includes('/_vercel/insights/script.js') ? html : html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${VERCEL_ANALYTICS}</body>`));

const idOf = tag => tag.match(/\sid\s*=\s*(["'])(.*?)\1/i)?.[2];
const withId = (tag, id) => tag.replace(/^<([a-z][\w-]*)/i, `<$1 id="${id}"`);

// Every page gets a "Skip to content" link as the first element in <body>,
// pointing at <main> (or, on older pages without one, the first content element).
function ensureSkipLink(html) {
  const body = html.match(/<body\b[^>]*>/i);
  if (!body) return html;
  const bodyEnd = body.index + body[0].length;
  const existing = html.slice(bodyEnd, bodyEnd + 4000).match(/<a\b[^>]*\bclass\s*=\s*"[^"]*\b(?:skip-link|dashboard-skip|site-skip)\b[^"]*"[^>]*>[\s\S]*?<\/a>/i);
  let link;
  if (existing) {
    const start = bodyEnd + existing.index;
    html = html.slice(0, start) + html.slice(start + existing[0].length);
    link = /\bskip-link\b/.test(existing[0]) ? existing[0] : existing[0].replace(/\bclass\s*=\s*"/i, 'class="skip-link ');
  } else {
    let targetId;
    const main = html.slice(bodyEnd).match(/<main\b[^>]*>/i);
    const freeId = html.match(/\sid\s*=\s*["']main["']/i) ? 'main-content' : 'main';
    let tag = main ? { text: main[0], index: bodyEnd + main.index } : null;
    if (!tag) {
      // First element after <body> that is not a script, style or comment.
      const lead = /^(?:\s+|<!--[\s\S]*?-->|<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>)*/i.exec(html.slice(bodyEnd))[0];
      const first = html.slice(bodyEnd + lead.length).match(/^<[a-z][\w-]*\b[^>]*>/i);
      if (first) tag = { text: first[0], index: bodyEnd + lead.length };
    }
    if (!tag) return html;
    targetId = idOf(tag.text);
    if (!targetId) {
      targetId = freeId;
      html = html.slice(0, tag.index) + withId(tag.text, targetId) + html.slice(tag.index + tag.text.length);
    }
    link = `<a class="skip-link" href="#${targetId}">Skip to content</a>`;
  }
  return html.slice(0, bodyEnd) + link + html.slice(bodyEnd);
}

// Layout stability (Doherty): what common-chrome.js and study-progress.js add after `defer` is
// already in the HTML at its final size, so first paint is the final layout.
// 1. A tiny inline script before the stylesheets applies the saved theme (ignou-theme) and marks
//    dashboard-embedded views (?embedded=1, no header) before anything paints. On pages with build-time
//    crawlable HTML lists (BAPCH hub, coursework.html, flashcard decks) it also marks <html>
//    as JS-enabled so static lists do not flash before deferred scripts take over (scripts/crawlable.mjs).
const earlyHead = (extra = '') => `<script data-igk-early>(function(d){try{var t=localStorage.getItem("ignou-theme");if(t==="light"||t==="dark")d.dataset.theme=t}catch(e){}if(/[?&]embedded=1(?:&|$)/.test(location.search))d.classList.add("igk-embedded")${extra}})(document.documentElement)</script>`;
const EARLY_HEAD = earlyHead();
const EARLY_HEAD_JS = earlyHead(`;d.classList.add("${CRAWLABLE_JS_CLASS}")`);
const needsEarlyJsClass = file => file === BAPCH_HUB_FILE || file === 'coursework.html' || file === ASSIGNMENTS_FILE || FLASHCARD_LIST_PAGES.has(file);
function ensureEarlyHead(html, file) {
  if (html.includes('data-igk-early')) return html;
  const early = needsEarlyJsClass(file) ? EARLY_HEAD_JS : EARLY_HEAD;
  return html.replace(/<link\b[^>]*\brel=["']stylesheet["'][^>]*>|<\/head>/i, m => early + m);
}
// 2. The static header (scripts/build-landing.mjs siteHeaderHtml, the landing page ships its own) right
//    after the skip link, where common-chrome.js puts the live one; and on pages with a revision panel
//    (window.initStudyProgress) an empty slot of the panel's height that study-progress.js fills.
const programmeFolders = registry.programmes.filter(p => p.folder).map(p => p.folder);
function ensureStaticHeader(html, file) {
  if (/\bdata-site-header\b/.test(html)) return html;
  const skip = html.match(/<body\b[^>]*>\s*<a\b[^>]*\bclass\s*=\s*"[^"]*\bskip-link\b[^"]*"[^>]*>[\s\S]*?<\/a>/i);
  if (!skip) return html;
  const folder = programmeFolders.find(f => file.startsWith(`${f}/`));
  let chrome = siteHeaderHtml({ coursesHref: `/${folder || 'mapc'}/`, programme: !!folder, current: `/${file}` });
  if (/\binitStudyProgress\b/.test(html) && !html.includes('data-study-slot')) chrome += '<div class="study-profile-slot" data-study-slot></div>';
  const at = skip.index + skip[0].length;
  return ensureReaderPlaceholder(html.slice(0, at) + chrome + html.slice(at), file);
}
// 3. Reading pages get the reading controls (Aa, bookmark) from common-chrome.js: on the breadcrumb
//    line of course/unit templates, else as the first row of <main>. Same conditions as common-chrome.js
//    (not dashboards, hubs, the landing page, flashcard pages or folder index pages); an invisible
//    placeholder of the same size holds the spot and the script swaps the real controls in.
const READER_PH = '<div class="site-reader-tools site-reader-ph" aria-hidden="true"><span class="site-tool"></span><span class="site-tool"></span></div>';
function ensureReaderPlaceholder(html, file) {
  if (html.includes('site-reader-ph')) return html;
  const bodyClass = html.match(/<body\b[^>]*\bclass\s*=\s*"([^"]*)"/i)?.[1] || '';
  const flash = /flashcard/i.test(file) || /\bid\s*=\s*["'](?:flashcard|cardFront|practice-card)["']|\bclass\s*=\s*["'][^"']*\bcard-container\b/i.test(html);
  if (/\b(?:course-dashboard|home-page|landing-page)\b/.test(bodyClass) || flash || file.endsWith('index.html')) return html;
  const crumbs = html.match(/(<main\b[^>]*>\s*)(<nav\b[^>]*\bclass\s*=\s*"ct-crumbs"[^>]*>[\s\S]*?<\/nav>)/i);
  if (crumbs) return html.replace(crumbs[0], `${crumbs[1]}<div class="site-crumb-bar">${crumbs[2]}${READER_PH}</div>`);
  return html.replace(/<main\b[^>]*>/i, m => m + READER_PH);
}

// 4. Unit-notes pages (…/block-N-unit-M.html with the course template) get the "Mark unit done"
//    control right after the unit header, filled in by unit-progress.js. The markup ships at its
//    final size, and a tiny inline script right after it applies the saved state (done, and whether
//    a Google session is saved on this device) before first paint, so nothing moves when the
//    deferred script takes over. Course keys match the progress store (study-progress.js and
//    account-sync.js): m001…m006, mpce031…, bpcc101…; item keys are unit-block-N-unit-M. id="unit-progress" is the
//    deep-link target used by assignments.html's next-step panel (…/block-N-unit-M.html#unit-progress).
function unitProgressTarget(file, html) {
  const unit = file.match(/(?:^|\/)block-(\d+)-unit-(\d+)\.html$/);
  if (!unit || !/<body\b[^>]*\bclass\s*=\s*"[^"]*\bcourse-template\b/i.test(html)) return null;
  const [top, sub] = file.split('/');
  let course = null;
  let m;
  if ((m = top.match(/^MPC (\d{3})\b/))) course = `m${m[1]}`;
  else if ((m = top.match(/^MPCE (\d{3})\b/))) course = `mpce${m[1]}`;
  else if ((m = String(sub || '').match(/^([a-z]{3,5})-(\d{3})$/i))) course = `${m[1]}${m[2]}`.toLowerCase();
  return course ? { course, item: `unit-block-${unit[1]}-unit-${unit[2]}` } : null;
}
const UNIT_PROGRESS_INIT = '<script data-unit-progress-init>(function(s){try{var d=JSON.parse(localStorage.getItem("mapc-progress-local-v2")||"{}"),r=(d[s.dataset.course]||{})[s.dataset.item],b=s.querySelector(".unit-progress-toggle");if(r&&r.status==="done"){s.dataset.done="1";b.setAttribute("aria-pressed","true");b.querySelector(".unit-progress-label").textContent="Done \\u2014 marked as done"}for(var i=0;i<localStorage.length;i++)if(/^sb-[a-z0-9]+-auth-token$/.test(localStorage.key(i)||"")){s.dataset.session="1";break}}catch(e){}})(document.currentScript.previousElementSibling)</script>';
// A small text link to /my-progress.html (every unit marked done, bookmarks and the last page, in one place).
const UNIT_MY_PROGRESS = '<p class="igk-mp-entry"><a href="/my-progress.html">My progress <span aria-hidden="true">→</span></a> See your units done, bookmarks and where you left off.</p>';
function ensureUnitProgress(html, file, prefix) {
  if (html.includes('data-unit-progress')) return html;
  const target = unitProgressTarget(file, html);
  if (!target) return html;
  const head = html.match(/<header\b[^>]*\bclass\s*=\s*"[^"]*\bct-head\b[^"]*"[^>]*>[\s\S]*?<\/header>/i);
  if (!head) throw new Error(`${file}: unit-notes page without <header class="ct-head"> for the unit progress control`);
  const block = `<section class="unit-progress" id="unit-progress" data-unit-progress data-course="${target.course}" data-item="${target.item}" aria-label="Your progress on this unit">`
    + '<div class="unit-progress-row"><button type="button" class="unit-progress-toggle" aria-pressed="false"><span class="unit-progress-check" aria-hidden="true">✓</span><span class="unit-progress-label">Mark unit done</span></button>'
    + '<p class="unit-progress-status" role="status" aria-live="polite">Saved on this device</p></div>'
    + '<div class="unit-progress-signin"><p>Sign in with Google to keep your progress on all your devices</p><button type="button" class="unit-progress-google">Sign in with Google</button></div>'
    + UNIT_MY_PROGRESS
    + `</section>${UNIT_PROGRESS_INIT}`;
  const at = head.index + head[0].length;
  html = html.slice(0, at) + block + html.slice(at);
  if (!html.includes('unit-progress.js')) html = html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `<script defer src="${prefix}unit-progress.js"></script></body>`);
  return html;
}

// 4b. A light inline "Sign in with Google" entry near the top of the landing page (under the hero CTA
//    row) and the programme hubs (after their intro). Not a banner or pop-up: one button plus a short,
//    honest line. It ships hidden; the inline script right after it shows it before first paint unless
//    a Google session is saved on this device or the page is the return from Google, so signed-in
//    visitors never see it flash. feedback.js (setupSignInEntries) wires the button to
//    MapcAuth.signIn({ source: 'entry' }) and hides it when signed in or when sign-in is unavailable.
//    coursework.html renders its <main> from script, so the entry goes before <main> and names the spot
//    feedback.js moves it to (data-signin-entry-after).
const G_MARK = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const SIGNIN_ENTRY_INIT = '<script data-signin-entry-init>(function(s){try{if(window.self!==window.top||/[?&]code=/.test(location.search))return;for(var i=0;i<localStorage.length;i++)if(/^sb-[a-z0-9]+-auth-token$/.test(localStorage.key(i)||""))return;s.hidden=false}catch(e){}})(document.currentScript.previousElementSibling)</script>';
const signInEntry = (after = '') => `<div class="igk-signin-entry" data-signin-entry${after ? ` data-signin-entry-after="${after}"` : ''} hidden>`
  + `<button type="button" class="igk-signin-entry-btn" aria-describedby="igk-signin-entry-note">${G_MARK}<span>Sign in with Google</span></button>`
  + '<p class="igk-signin-entry-note" id="igk-signin-entry-note">to sync your progress across devices. Everything stays free without an account.</p>'
  + '<p class="igk-signin-entry-status" role="status" aria-live="polite"></p>'
  + `</div>${SIGNIN_ENTRY_INIT}`;
// file -> [pattern, where]: the entry goes right after (or, for 'before', right before) the first match.
// The landing page has none: its first-step entry (ensureSavePrompt, below) carries the same optional Google
// sign-in in that spot, so a second button is not stacked under it.
const SIGNIN_ENTRY_TARGETS = {
  'mapc/index.html': [/<p class="hero-links">[\s\S]*?<\/p>/, 'after'],
  // Long intro on this hub: right under the <h1> so it sits in the first phone screen.
  'ba-psychology/index.html': [/<h1>BA \(Honours\) Psychology<\/h1>/, 'after'],
  'ma-english/index.html': [/<p class="hero-links">[\s\S]*?<\/p>/, 'after'],
  'assignments.html': [/<h1>[\s\S]*?<\/h1>(?:<p class="intro">[\s\S]*?<\/p>)+/, 'after'],
  // coursework.html has none: its first-step entry (ensureSavePrompt) carries the same optional sign-in right
  // under the page heading, so a second Google button is not stacked below it.
};
function ensureSignInEntry(html, file) {
  const target = SIGNIN_ENTRY_TARGETS[file];
  if (!target || html.includes('data-signin-entry')) return html;
  const [pattern, where, after] = target;
  const m = html.match(pattern);
  if (!m) throw new Error(`${file}: no spot for the "Sign in with Google" entry (${pattern})`);
  const at = where === 'before' ? m.index : m.index + m[0].length;
  return html.slice(0, at) + signInEntry(after) + html.slice(at);
}

// 4c. First step into a unit's notes, with "Mark unit done" right beside it (the former "Save your progress"
//    section, now one compact entry). Pages: the landing page, coursework.html, assignments.html, and the
//    single-course pages listed below (course dashboards, BAPCH course pages, past papers). save-prompt.js wires
//    it. A direct link to a real unit's notes page comes first (MPC-001 Block 1 Unit 1 on the general pages, the
//    course's own first unit on a single-course page); for a returning
//    student the script switches it to the first unit not marked done yet in the course they were last studying.
//    The "Mark unit done" control saves that same unit on this device without an account; nothing is ever marked
//    without a click. "Choose another unit" (a native <details>) holds the course and unit lists. The unit list is
//    the same as /my-progress.html's (myProgressUnits): only unit-notes pages in this release that carry "Mark unit
//    done", with the same course and item keys, so a save here is the save on the unit page. Like the sign-in entry
//    it ships hidden and an inline script shows it before first paint (scripts and storage available), marking a
//    Google session saved on this device so the optional sign-in row never flashes for signed-in visitors.
//    Placement keeps both actions in the first 390x844 screen: on the landing page right after the three programme
//    choices (.programme-pills); on dashboards inside the course header, right after "Year 1 · 4 blocks · 16 units";
//    on coursework.html (whose <main> is rendered by coursework.js) before <main>, moved by save-prompt.js to right
//    after the page heading (data-save-after) and only then shown; on assignments.html after the intro.
//    follow: a course <select> on the page whose value is a course code (MPC-004); the entry starts on, and moves
//    to, the course chosen there. signin: false where the page already has the standalone sign-in entry.
//    Course names come from the registry (as in course-registry.js).
//    Single-course pages (savePromptCoursePage): every MAPC course dashboard, every BAPCH course page and every
//    past-paper analysis page (MAPC <folder>/<CODE>_PYQ_Analysis.html, BAPCH ba-psychology/<code>-pyq.html) whose
//    course has unit-notes pages. The course key is looked up by course code in savePromptData (the same keys as
//    the unit pages' "Mark unit done"), never derived from the page, so a card can only save what a unit page
//    saves. A course without unit-notes pages (BPCE-144, whose notes are one handbook page, and MEG) gets no card.
//    Dashboards and course pages: inside the course header, after the facts line. Past papers: after the short
//    lead paragraph, before the paper counts and tables (in the flow, never over them).
const DASHBOARD_FACTS = /<header\b[^>]*\bclass="ct-head"[^>]*>[\s\S]*?<p class="ct-facts">[\s\S]*?<\/p>/;
const PYQ_LEAD = /<p class="lead pq-lead-phone">[\s\S]*?<\/p>/;
const isMapcKey = key => !/^(?:bp|meg)/.test(key);
const SAVE_PROMPT_PAGES = {
  'index.html': { surface: 'home', defaultCourse: 'm001', pattern: /<div class="programme-pills"[^>]*>[\s\S]*?<\/div>/ },
  'coursework.html': { surface: 'coursework', defaultCourse: 'm001', only: isMapcKey, follow: '#course-picker', after: '#content > h1', pattern: /<main\b/, where: 'before' },
  'assignments.html': { surface: 'assignments', defaultCourse: 'm001', only: isMapcKey, follow: '#assignment-course', signin: false, pattern: /<h1>[\s\S]*?<\/h1>(?:<p class="intro">[\s\S]*?<\/p>)+/ },
};
const savePromptSkipped = [];
function savePromptCoursePage(file, meta) {
  const code = meta.courseCode || courses.byFolder.get(file.split('/')[0])?.code;
  const programmePage = courses.pages?.get(file);
  let page = null;
  if (meta.pageType === 'dashboard' && !meta.legacy) page = { surface: 'dashboard', pattern: DASHBOARD_FACTS };
  else if (programmePage?.course && !programmePage.pyq && meta.isCourse) page = { surface: 'course_page', pattern: DASHBOARD_FACTS };
  else if (meta.pageType === 'pyq' && !meta.legacy) page = { surface: 'past_papers', pattern: PYQ_LEAD };
  if (!page || !code) return null;
  const course = savePromptData().find(c => c.c === code);
  if (!course) { savePromptSkipped.push({ file, code }); return null; }
  return { ...page, course: course.k };
}
// Shows the section before first paint; a section that is moved into place by save-prompt.js (data-save-after)
// stays hidden until then so it never paints in the wrong spot.
const SAVE_PROMPT_INIT = '<script data-save-prompt-init>(function(s){try{if(window.self!==window.top)return;localStorage.getItem("mapc-progress-local-v2");if(/[?&]code=/.test(location.search))s.dataset.session="1";for(var i=0;i<localStorage.length;i++)if(/^sb-[a-z0-9]+-auth-token$/.test(localStorage.key(i)||"")){s.dataset.session="1";break}if(!s.hasAttribute("data-save-after"))s.hidden=false}catch(e){}})(document.currentScript.previousElementSibling)</script>';
let savePromptCourses = null;
function savePromptData() {
  if (savePromptCourses) return savePromptCourses;
  const units = myProgressUnits();
  const list = [];
  for (const programme of registry.programmes) {
    for (const c of programme.courses) {
      const keys = [c.home?.progressKey, c.slug, String(c.code).toLowerCase().replace(/[^a-z0-9]/g, '')].filter(Boolean);
      const key = keys.find(k => units[k]);
      if (!key || list.some(x => x.k === key)) continue;
      const order = ([bu]) => bu.split('-').map(Number);
      const u = Object.entries(units[key].u).sort((a, b) => { const [ab, au] = order(a), [bb, bu] = order(b); return ab - bb || au - bu; });
      list.push({ k: key, c: c.code, n: c.shortTitle ?? c.title, p: programme.shortName ?? programme.code, b: units[key].b, u });
    }
  }
  const unregistered = Object.keys(units).filter(k => !list.some(x => x.k === k));
  if (unregistered.length) throw new Error(`Save your progress: unit notes for courses not in ${REGISTRY_PATH}: ${unregistered.join(', ')}`);
  return (savePromptCourses = list);
}
// Same wording as save-prompt.js (unitOption, unitTitle), so the pre-paint HTML and the live entry match.
const unitOptionText = ([bu, title]) => `Block ${bu.split('-')[0]} · ${title || `Unit ${bu.split('-')[1]}`}`;
const unitItemKey = ([bu]) => `unit-block-${bu.split('-')[0]}-unit-${bu.split('-')[1]}`;
const unitPageHref = (c, [bu]) => `${c.b}block-${bu.split('-')[0]}-unit-${bu.split('-')[1]}.html`;
function savePromptHtml(page, list) {
  const one = page.course ? list.find(c => c.k === page.course) : null;
  if (page.course && !one) throw new Error(`Save your progress: no unit-notes pages for ${page.course}`);
  const start = one || list.find(c => c.k === page.defaultCourse);
  if (!start) throw new Error(`Save your progress: no unit-notes pages for the default course ${page.defaultCourse}`);
  const first = start.u[0];
  const title = `${one ? '' : `${start.c} · `}${unitOptionText(first)}`;
  const groups = [...new Set(list.map(c => c.p))];
  const courseField = one ? '' : '<label class="igk-save-field"><span class="igk-save-field-label">Course</span><select data-save-course>'
    + groups.map(g => `<optgroup label="${escAttr(g)}">${list.filter(c => c.p === g).map(c => `<option value="${escAttr(c.k)}"${c === start ? ' selected' : ''}>${escAttr(`${c.c} · ${c.n}`)}</option>`).join('')}</optgroup>`).join('')
    + '</select></label>';
  const unitOptions = start.u.map(u => `<option value="${unitItemKey(u)}">${escAttr(unitOptionText(u))}</option>`).join('');
  const attrs = [
    page.defaultCourse && !one ? ` data-save-default="${escAttr(page.defaultCourse)}"` : '',
    page.follow ? ` data-save-follow="${escAttr(page.follow)}"` : '',
    page.after ? ` data-save-after="${escAttr(page.after)}"` : '',
  ].join('');
  const signin = page.signin === false ? ''
    : `<div class="igk-save-signin"><button type="button" class="igk-save-google">${G_MARK}<span>Sign in with Google</span></button><p>Optional: keeps your progress on all your devices.</p></div>`;
  return `<section class="igk-save igk-save--${page.surface}" id="save-progress" data-save-prompt data-surface="${page.surface}"${attrs} aria-labelledby="igk-save-h" hidden>`
    + '<h2 class="igk-save-h" id="igk-save-h">Your first unit</h2>'
    + '<div class="igk-save-row">'
    + `<a class="igk-save-open" data-save-open href="${escAttr(unitPageHref(start, first))}"><span class="igk-save-open-k">Open unit notes <span aria-hidden="true">→</span></span><span class="igk-save-open-t" id="igk-save-t">${escAttr(title)}</span></a>`
    + '<div class="igk-save-done"><button type="button" class="igk-save-toggle" aria-pressed="false" aria-describedby="igk-save-t"><span class="igk-save-check" aria-hidden="true">✓</span><span class="igk-save-label">Mark unit done</span></button>'
    + '<button type="button" class="igk-save-undo" hidden>Undo</button></div>'
    + '</div>'
    + '<div class="igk-save-meta"><p class="igk-save-status" role="status" aria-live="polite"></p><p class="igk-save-count">Saves on this device. Free, no account needed.</p></div>'
    + '<div class="igk-save-foot"><details class="igk-save-more"><summary>Choose another unit</summary>'
    + `<div class="igk-save-fields">${courseField}<label class="igk-save-field"><span class="igk-save-field-label">Unit</span><select data-save-unit>${unitOptions}</select></label></div></details>`
    + '<a class="igk-save-mp" href="/my-progress.html">My progress <span aria-hidden="true">→</span></a></div>'
    + signin
    + `</section>${SAVE_PROMPT_INIT}`;
}
const savePromptPages = [];
function ensureSavePrompt(html, file, prefix, meta) {
  const page = SAVE_PROMPT_PAGES[file] || savePromptCoursePage(file, meta);
  if (!page || html.includes('data-save-prompt')) return html;
  const m = html.match(page.pattern);
  if (!m) throw new Error(`${file}: no spot for the "Save your progress" section (${page.pattern})`);
  const all = savePromptData();
  const list = page.course ? all.filter(c => c.k === page.course) : page.only ? all.filter(c => page.only(c.k)) : all;
  const at = page.where === 'before' ? m.index : m.index + m[0].length;
  html = html.slice(0, at) + savePromptHtml(page, list) + html.slice(at);
  savePromptPages.push({ file, surface: page.surface, course: page.course || null });
  const json = JSON.stringify({ courses: list }).replace(/</g, '\\u003c');
  return html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `<script type="application/json" id="igk-save-data">${json}</script><script defer src="${prefix}save-prompt.js"></script></body>`);
}

// 5. Unit-notes pages (unitProgressTarget) and coursework pages (coursework.html, coursework/**.html)
//    get a passive "Send feedback" control in the static site footer. It never opens anything by
//    itself: feedback.js opens the feedback card (explicit) only when it is clicked, and records the
//    trigger name from data-feedback-trigger. common-chrome.js reuses this footer element, so the
//    control survives; embedded views drop the footer and with it the control.
const FEEDBACK_LINK = '<p class="site-feedback"><button type="button" class="site-feedback-link" data-feedback-trigger="footer_link">Send feedback</button></p>';
const feedbackLinkTarget = (file, html) => file === 'coursework.html' || /^coursework\/.+\.html$/.test(file) || !!unitProgressTarget(file, html);
function ensureFeedbackLink(html, file) {
  if (html.includes('data-feedback-trigger="footer_link"') || !feedbackLinkTarget(file, html)) return html;
  const footer = html.match(/<footer\b[^>]*\bdata-site-footer\b[^>]*>[\s\S]*?<\/footer>/i);
  if (!footer) throw new Error(`${file}: no <footer data-site-footer> for the "Send feedback" link`);
  // Right after the disclaimer line, above the programme and legal links.
  const inner = footer[0].replace(/<\/p>/i, m => m + FEEDBACK_LINK);
  const withLink = inner === footer[0] ? footer[0].replace(/<\/footer>$/i, `${FEEDBACK_LINK}</footer>`) : inner;
  return html.slice(0, footer.index) + withLink + html.slice(footer.index + footer[0].length);
}

// 6. Revision sheets (<course folder>/Cheat Sheets/…Block{N}….html) link to the unit-notes pages of
//    their block, where "Mark unit done" lives, right after the heading and share row. The block number
//    comes from the sheet's filename and the units from the unit files on disk (MPCE-046 numbers its
//    units continuously across blocks: block-2-unit-6.html …), so only existing pages are linked.
//    Link text is the unit page's own <title> ("MPC-002 · Unit 1: … · igknow" → "Unit 1: …").
//    Without unit pages the block links to the course page instead. Hidden in print (components.css).
const REVISION_SHEET = /^[^/]+\/Cheat Sheets\/[^/]+\.html$/;
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rootHref = file => `/${file.split('/').map(encodeURIComponent).join('/')}`;
function revisionUnitLinks(file) {
  const block = path.posix.basename(file).match(/Block(\d+)/i)?.[1];
  const course = courses.byFolder.get(file.split('/')[0]);
  if (!block || !course) throw new Error(`${file}: revision sheet without a block number or a registered course`);
  const unitPrefix = `${course.folder}/units/block-${block}-unit-`;
  const units = files
    .filter(f => f.startsWith(unitPrefix) && /^\d+\.html$/.test(f.slice(unitPrefix.length)))
    .map(f => ({ file: f, n: parseInt(f.slice(unitPrefix.length), 10) }))
    .sort((a, b) => a.n - b.n)
    .map(({ file: unit }) => {
      const title = readFileSync(path.join(root, unit), 'utf8').match(/<title>[^<]*?·\s*(Unit \d+:[^<]*?)\s*·\s*igknow\s*<\/title>/)?.[1];
      if (!title) throw new Error(`${unit}: unit-notes page without a "… · Unit N: title · igknow" <title> for the revision-sheet links`);
      return { href: rootHref(unit), label: title };
    });
  const dashboard = course.dashboard && included.has(course.dashboard) ? course.dashboard : null;
  const coursePage = dashboard || [course.folder, ...(course.legacyFolders || [])].map(f => `${f}/index.html`).find(f => included.has(f));
  if (!units.length && !coursePage) throw new Error(`${file}: no unit-notes pages or course page to link from the revision sheet`);
  return { code: course.code, block, units, coursePage: coursePage ? rootHref(coursePage) : null };
}
function ensureRevisionUnitLinks(html, file) {
  if (!REVISION_SHEET.test(file) || html.includes('data-rev-units')) return html;
  const { code, block, units, coursePage } = revisionUnitLinks(file);
  const items = units.length
    ? units.map(u => `<li><a href="${escAttr(u.href)}">${u.label}</a></li>`).join('')
    : `<li><a href="${escAttr(coursePage)}">${escAttr(code)} course page</a></li>`;
  const nav = `<nav class="igk-rev-units" data-rev-units aria-labelledby="igk-rev-units-h">`
    + `<h2 class="igk-rev-units-h" id="igk-rev-units-h">${units.length ? 'Unit notes for this block' : `${escAttr(code)} course page`}</h2>`
    + (units.length ? `<p class="igk-rev-units-note">Full notes for each unit of ${escAttr(code)} Block ${block}. Mark a unit done when you finish it.</p>` : '')
    + `<ul class="igk-rev-units-list">${items}</ul>`
    + (units.length && coursePage ? `<p class="igk-rev-units-course"><a href="${escAttr(coursePage)}">All of ${escAttr(code)}: course dashboard</a></p>` : '')
    + '</nav>';
  // After the <h1> and the share row that injectShare puts right after it.
  const h1End = html.indexOf('</h1>');
  if (h1End < 0) throw new Error(`${file}: revision sheet without an <h1> for the unit-notes links`);
  let at = h1End + 5;
  if (html.startsWith('<div class="igk-share', at)) at = html.indexOf('</div>', at) + 6;
  return html.slice(0, at) + nav + html.slice(at);
}

// 6b. "Share with your batch" (scripts/discovery.mjs injectShare, share.js) on unit-notes pages (MAPC and BAPCH,
//    and the BPCE-144 handbook notes) and on the revision pages besides the block sheets, which already have one:
//    flashcards, themes/timeline (or methods atlas), mind maps, the statistical-tests comparison and PYQ answer
//    banks. These go at the end of the content (place 'end'): the first screen, the "Mark unit done" control and
//    the fixed flashcard bar are untouched, and the body padding that clears that bar also clears the button.
//    Share text is built from facts on the page (course code, block/unit numbers, the unit's own heading).
//    Pages that already carry a share control (dashboards, course pages, sheets, past papers) keep theirs and
//    only gain the page tag. Older copies share their canonical URL (meta.canonical), as every share does.
const SHARE_TOOLS = [
  [/Flashcards/i, 'flashcards', code => `IGNOU ${code} revision flashcards – free`],
  [/Themes_and_Timeline/i, 'themes', (code, title) => `IGNOU ${code} ${title.match(/Themes and Timeline|Themes and Theories|Methods Atlas/)?.[0] ?? 'themes'} – free revision notes`],
  [/Mind_Map/i, 'mind_map', code => `IGNOU ${code} mind map – free revision notes`],
  [/Statistical_Tests_Comparison/i, 'revision', code => `IGNOU ${code} statistical tests compared – free revision sheet`],
  [/PYQ_Answer/i, 'answers', code => `IGNOU ${code} previous year question answer bank – free`],
];
const SHARE_PAGE_TAGS = { dashboard: 'dashboard', revision: 'revision', pyq: 'past_papers' };
function shareMeta(file, meta) {
  if (meta.share) return { ...meta, share: { page: SHARE_PAGE_TAGS[meta.pageType], ...meta.share } };
  const code = meta.courseCode || courses.byFolder.get(file.split('/')[0])?.code;
  if (!code) return meta;
  if (meta.pageType === 'unit' && meta.unit) {
    const { block, unit, title } = meta.unit;
    return { ...meta, share: { code, page: 'unit', place: 'end', text: `IGNOU ${code} Block ${block} Unit ${unit} notes${title ? `: ${title}` : ''} – free` } };
  }
  if (meta.pageType === 'handbook') return { ...meta, share: { code, page: 'unit', place: 'end', text: `IGNOU ${code} handbook notes – free` } };
  const base = path.posix.basename(file);
  const tool = SHARE_TOOLS.find(([re]) => re.test(base));
  if (!tool) return meta;
  return { ...meta, share: { code, page: tool[1], place: 'end', text: tool[2](code, meta.title) } };
}

// 7. /my-progress.html lists the units marked done as links to their notes. Only unit-notes pages that are in
//    this release and carry "Mark unit done" (unitProgressTarget: same course and item keys as the progress
//    store) are linked, so every link exists. Shape: { [course]: { b: '/<encoded folder>/', u: { 'B-U': 'Unit U: title' } } }.
//    The title is the page's own <title> ("MPC-001 · Unit 1: Cognitive psychology · igknow" → "Unit 1: Cognitive psychology").
const MY_PROGRESS_FILE = 'my-progress.html';
const decodeEntities = s => s.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" }[e]));
function myProgressUnits() {
  const out = {};
  for (const file of files) {
    const m = file.match(/^(.*\/)block-(\d+)-unit-(\d+)\.html$/);
    if (!m) continue;
    const html = readFileSync(path.join(root, file), 'utf8');
    const target = unitProgressTarget(file, html);
    if (!target || target.item !== `unit-block-${m[2]}-unit-${m[3]}`) continue;
    const base = rootHref(m[1].slice(0, -1)) + '/';
    const entry = (out[target.course] ||= { b: base, u: {} });
    if (entry.b !== base) throw new Error(`${file}: unit notes for ${target.course} in two folders (${entry.b}, ${base})`);
    const title = html.match(/<title>[^<]*?·\s*(Unit \d+:[^<]*?)\s*·\s*igknow\s*<\/title>/)?.[1];
    entry.u[`${m[2]}-${m[3]}`] = title ? decodeEntities(title.trim()).slice(0, 160) : '';
  }
  return out;
}
function ensureMyProgressUnits(html, file) {
  if (file !== MY_PROGRESS_FILE) return html;
  const placeholder = '<script type="application/json" id="mp-units-data">{}</script>';
  if (!html.includes(placeholder)) return html;
  const data = myProgressUnits();
  if (!Object.keys(data).length) throw new Error(`${file}: no unit-notes pages found for the units list`);
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return html.replace(placeholder, `<script type="application/json" id="mp-units-data">${json}</script>`);
}

// Build date in India (YYYY-MM-DD): the TEE strip's cut-off and last-resort sitemap fallback.
const BUILD_DATE = buildDateIndia();

const blobMap = JSON.parse(await readFile(path.join(root, 'data/pdf-blob-map.json')));
const blobByPath = new Map(blobMap.files.map(file => [file.path, file.url]));

// Resolve a local PDF href (relative or root-relative, plain or encoded) to its
// Blob URL, keeping any #page= fragment. Absolute http(s) links are left alone.
function blobUrlFor(from, link) {
  if (!link || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(link)) return null;
  try {
    const url = new URL(link.replaceAll('&amp;', '&'), `https://release.invalid/${from}`);
    const target = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const dest = blobByPath.get(target);
    return dest ? dest + url.hash : null;
  } catch {
    return null;
  }
}

function rewriteBlobLinks(text, from) {
  return text.replace(/(["'])([^"']+\.pdf(?:#[^"']*)?)\1/gi, (all, quote, link) => {
    const next = blobUrlFor(from, link);
    return next ? `${quote}${next}${quote}` : all;
  });
}

// Plain-HTML content readable without JavaScript (scripts/crawlable.mjs): the coursework map's course
// and unit links, from the same catalogue coursework.js renders.
const courseworkCatalogue = parseCatalogue(await readFile(path.join(root, 'coursework-data.js'), 'utf8'));
// The BAPCH hub's unit-notes list, from the BPCC course pages' own unit lists.
const bapchStructure = JSON.parse(await readFile(path.join(root, 'data/programmes/bapch-structure.json'), 'utf8'));
const bapchUnits = bapchUnitIndex(bapchStructure, file => readFileSync(path.join(root, file), 'utf8'), file => existsSync(path.join(root, file)));

const files = [...new Set(assets)].filter(file => !blobByPath.has(file)).sort();
const included = new Set(files);
const contents = new Map();
const courses = courseIndex(registry);
// assignments.html's plain list of every assignment planning guide (scripts/crawlable.mjs), in assignments-data.js
// order; link text = the guide's served <title> (set by describe() below) without the " | igknow" suffix.
const assignmentGuides = (() => {
  const data = JSON.parse(readFileSync(path.join(root, 'assignments-data.js'), 'utf8').split('window.ASSIGNMENTS = ')[1].trim().replace(/;$/, ''));
  const hrefs = [...new Set(data.items.map(item => item.guide).filter(Boolean))];
  const onDisk = files.filter(file => /^coursework\/assignment-guides\/[^/]+\.html$/.test(file));
  const missing = onDisk.filter(file => !hrefs.includes(file));
  if (missing.length) throw new Error(`${ASSIGNMENTS_FILE}: assignment guides not in assignments-data.js: ${missing.join(', ')}`);
  return hrefs.map(href => {
    if (!included.has(href)) throw new Error(`${ASSIGNMENTS_FILE}: assignment guide ${href} is not in the release`);
    const title = describe(href, readFileSync(path.join(root, href), 'utf8'), courses).title.replace(/ \| igknow$/, '');
    return { href, title };
  });
})();
// assignments.html's "Next step" panel (scripts/crawlable.mjs): every course with booklets, linked to its unit notes.
// Each unit link must be a unit-notes page in the release whose "Mark unit done" control uses the same progress key.
const assignmentNext = (() => {
  const data = JSON.parse(readFileSync(path.join(root, 'assignments-data.js'), 'utf8').split('window.ASSIGNMENTS = ')[1].trim().replace(/;$/, ''));
  const list = assignmentNextCourses(courseworkCatalogue, data.items.map(item => item.code));
  for (const course of list) for (const unit of course.units) {
    const file = decodeURIComponent(nextUnitHref(course, unit));
    if (!included.has(file)) throw new Error(`${ASSIGNMENTS_FILE}: next-step unit page ${file} is not in the release`);
    const target = unitProgressTarget(file, readFileSync(path.join(root, file), 'utf8'));
    if (!target || target.course !== course.key || target.item !== `unit-block-${unit[0]}-unit-${unit[1]}`) throw new Error(`${ASSIGNMENTS_FILE}: ${file} does not save progress as ${course.key}`);
  }
  return list;
})();
const seen = new Map();
const indexable = [];
const searchIndex = [];
for (const file of files) {
  let bytes = await readFile(path.join(root, file));
  if (file.endsWith('.html')) {
    let html = bytes.toString();
    // Read from the source page, before the build edits its scripts and <title>.
    const flashcardList = FLASHCARD_LIST_PAGES.has(file) ? renderFlashcardList(html, file) : null;
    const depth = file.split('/').length - 1;
    // 404.html is served for missing URLs at any depth, so its assets must be root-relative.
    const prefix = file === '404.html' ? '/' : '../'.repeat(depth);
    const headAssets = `${FONT_FILES.map(name => fontPreload(prefix, name)).join('')}<link rel="stylesheet" href="${prefix}assets/css/tokens.css"><link rel="stylesheet" href="${prefix}assets/css/components.css">`;
    if (!html.includes('assets/css/tokens.css')) html = html.replace(/<\/head>/i, `${headAssets}</head>`);
    if (!html.includes('assets/css/feedback.css')) html = html.replace(/<\/head>/i, `<link rel="stylesheet" href="${prefix}assets/css/feedback.css"></head>`);
    html = ensureFontPreloads(html, prefix);
    html = ensureFavicon(html);
    html = addSharedScripts(html, prefix);
    html = ensureSkipLink(html);
    // SEO: unique title/description, canonical, social cards, JSON-LD, footer disclaimer.
    const meta = describe(file, html, courses);
    for (const key of ['title', 'description']) {
      const id = `${key}:${meta[key]}`;
      if (seen.has(id)) throw new Error(`SEO: duplicate ${key} "${meta[key]}" on ${file} and ${seen.get(id)}`);
      seen.set(id, file);
    }
    if (meta.description.length < 70 || meta.description.length > 160) throw new Error(`SEO: description length ${meta.description.length} on ${file}`);
    // sitemap.xml: indexable study pages only (not noindex, thin, legacy copies or the legal pages; scripts/seo.mjs inSitemap).
    if (inSitemap(file, meta)) indexable.push({ url: urlFor(file), file });
    html = applySeo(html, meta);
    html = ensureAnalytics(html);
    if (isSearchable(file, meta)) searchIndex.push(searchEntry(file, html, meta, courses));
    // After the SEO and search extraction, so header text never reaches descriptions or the index.
    html = ensureEarlyHead(html, file);
    html = ensureStaticHeader(html, file);
    html = ensureUnitProgress(html, file, prefix);
    html = ensureSignInEntry(html, file);
    html = ensureSavePrompt(html, file, prefix, meta);
    html = ensureFeedbackLink(html, file);
    html = ensureMyProgressUnits(html, file);
    // Also after the SEO and search extraction: descriptions and the search index stay as they were.
    if (file === 'coursework.html') html = injectCourseworkIndex(html, courseworkCatalogue);
    if (file === ASSIGNMENTS_FILE) html = injectAssignmentGuideIndex(html, assignmentGuides);
    if (file === ASSIGNMENTS_FILE) html = injectAssignmentNextSteps(html, assignmentNext);
    if (isMegCoursePage(file, courses.pages)) html = injectMegCourseNav(html, file, courses.pages);
    if (flashcardList) html = injectFlashcardList(html, flashcardList, file);
    if (file === BAPCH_HUB_FILE) html = injectBapchUnitIndex(html, bapchUnits);
    // "Continue where you left off" for returning students, created by an inline script only (no-JS HTML unchanged).
    if (file === BAPCH_HUB_FILE) html = injectBapchContinue(html, bapchStructure.courses.filter(c => bapchUnits.some(u => u.code === c.code)), file);
    // Build-date dependent and share blocks (scripts/discovery.mjs): the upcoming TEE strip replaces its
    // placeholder, or from postExamFrom (when no exams remain for the scope) the post-exam block replaces it.
    html = html.replace(TEE_PLACEHOLDER_RE, (_, scope) => renderTeeStrip(registry, scope, BUILD_DATE) || renderPostExamBlock(registry, scope, BUILD_DATE));
    html = injectShare(html, shareMeta(file, meta));
    // Structure-only programme pages carry their share control in the generated source: tag it here too.
    if (courses.pages?.has(file)) html = html.replace(/<div class="igk-share"(?![^>]*\bdata-share-page=)/, `$& data-share-page="${courses.pages.get(file).course ? 'course_page' : 'hub'}"`);
    html = ensureRevisionUnitLinks(html, file);
    if (html.includes('class="igk-share') && !html.includes('share.js')) {
      html = html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `<script defer src="${prefix}share.js"></script></body>`);
    }
    bytes = Buffer.from(html);
  }
  if (/\.(html|js|json|md|txt|css)$/.test(file)) bytes = Buffer.from(rewriteBlobLinks(bytes.toString(), file));
  contents.set(file, bytes);
}

// Content-hashed URLs for first-party JS and CSS. vercel.json serves *.js and *.css
// as immutable, which is safe only because every reference carries ?v=<hash of the
// built file>: HTML <script src>/<link href>, and quoted paths inside shipped JS
// (for example course-dashboard.js loading course-panel.css). Any existing ?v= is
// replaced, so re-running the build on its own output gives the same result.
const VERSIONED = /\.(?:js|css)$/;
const versionedTarget = (from, ref) => {
  if (!ref || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(ref)) return null;
  try {
    const url = new URL(ref.replaceAll('&amp;', '&'), `https://release.invalid/${from}`);
    const target = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    return VERSIONED.test(target) && included.has(target) ? target : null;
  } catch {
    return null;
  }
};
const JS_PATH_LITERAL = /(["'`])([^"'`\s?#]+\.(?:js|css))(\?v=[^"'`]*)?\1/g;
const ASSET_ATTR = /(\s(?:src|href)\s*=\s*)(["'])([^"']*)\2/gi;
const versions = new Map();
const inProgress = new Set();
function versionOf(file) {
  if (versions.has(file)) return versions.get(file);
  if (inProgress.has(file)) throw new Error(`Circular JS/CSS reference involving ${file}`);
  inProgress.add(file);
  let bytes = contents.get(file);
  if (file.endsWith('.js')) {
    bytes = Buffer.from(bytes.toString().replace(JS_PATH_LITERAL, (all, quote, ref) => {
      const target = versionedTarget(file, ref);
      return target ? `${quote}${ref}?v=${versionOf(target)}${quote}` : all;
    }));
    contents.set(file, bytes);
  } else if (/@import\b/.test(bytes.toString())) {
    throw new Error(`${file}: @import is not versioned; link the stylesheet from HTML instead`);
  }
  const version = createHash('sha1').update(bytes).digest('hex').slice(0, 10);
  inProgress.delete(file);
  versions.set(file, version);
  return version;
}
for (const file of files) if (VERSIONED.test(file)) versionOf(file);
for (const [file, bytes] of contents) {
  if (!file.endsWith('.html')) continue;
  const html = bytes.toString().replace(/<(?:script|link)\b[^>]*>/gi, tag => tag.replace(ASSET_ATTR, (all, attr, quote, ref) => {
    const target = versionedTarget(file, ref);
    return target ? `${attr}${quote}${ref.replace(/[?#].*$/, '')}?v=${versions.get(target)}${quote}` : all;
  }));
  contents.set(file, Buffer.from(html));
}

// Release checks for the performance rules above; any failure stops the build.
const perfProblems = [];
for (const [file, bytes] of contents) {
  const text = bytes.toString();
  if (file.endsWith('.js')) {
    for (const [, , ref, query] of text.matchAll(JS_PATH_LITERAL)) {
      const target = versionedTarget(file, ref);
      if (target && query !== `?v=${versions.get(target)}`) perfProblems.push(`${file}: unversioned reference to ${ref}`);
    }
  }
  if (!file.endsWith('.html')) continue;
  if (text.includes(SUPABASE_LIBRARY)) perfProblems.push(`${file}: includes the supabase-js library tag`);
  for (const tag of text.match(/<(?:script|link)\b[^>]*>/gi) || []) {
    for (const [, , , ref] of tag.matchAll(ASSET_ATTR)) {
      const target = versionedTarget(file, ref);
      if (target && !ref.endsWith(`?v=${versions.get(target)}`)) perfProblems.push(`${file}: unversioned ${ref}`);
    }
    if (/^<script\b/i.test(tag) && /\ssrc\s*=/i.test(tag) && !/\b(?:defer|async)\b/i.test(tag) && !/\btype\s*=\s*["']module["']/i.test(tag)) perfProblems.push(`${file}: render-blocking ${tag}`);
  }
  if ((text.match(/\/_vercel\/insights\/script\.js/g) || []).length !== 1) perfProblems.push(`${file}: Vercel Web Analytics snippet missing or repeated`);
  if (!/<link\b[^>]*\brel=["'](?:shortcut )?icon["']/i.test(text)) perfProblems.push(`${file}: no favicon link`);
}
if (perfProblems.length) throw new Error(`Performance checks failed:\n${perfProblems.slice(0, 20).join('\n')}${perfProblems.length > 20 ? `\n… and ${perfProblems.length - 20} more` : ''}`);

// Check links against the release allowlist, not the development checkout.
// Only public study files belong in the portable output.
function checkLink(value, from = 'index.html') {
  const link = value.replaceAll('&amp;', '&');
  if (!link || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(link)) return;
  const url = new URL(link, `https://release.invalid/${from}`);
  let target = decodeURIComponent(url.pathname).slice(1) || 'index.html';
  if (target.endsWith('/')) target += 'index.html'; // folder URLs (/mapc/, /ba-psychology/) serve their index.html
  if (target.startsWith('_vercel/')) return; // Platform routes (Web Analytics), served by Vercel.
  if (!included.has(target)) throw new Error(`Release link missing: ${from} → ${target}`);
}

let htmlCount = 0;
for (const [file, bytes] of contents) {
  if (!file.endsWith('.html')) continue;
  htmlCount++;
  const html = bytes.toString().replace(/(<(script|style)\b[^>]*>)[\s\S]*?<\/\2>/gi, '$1');
  for (const match of html.matchAll(/\b(?:href|src|data-sheet|data-src)\s*=\s*(["'])(.*?)\1/gi)) checkLink(match[2], file);
}
const raw = contents.get('coursework-data.js').toString().split('window.COURSEWORK = ')[1];
const catalogue = JSON.parse(raw.trim().replace(/;$/, ''));
for (const course of catalogue.courses) {
  for (const key of ['dashboard', 'existingFlashcards', 'existingThemes', 'existingAnalysis', 'existingAnswers']) if (course[key]) checkLink(course[key]);
  for (const unit of course.units) checkLink(unit.source);
  for (const block of course.blocks) checkLink(block.source);
  for (const sheet of course.sheets) checkLink(sheet.path);
}

const assignments = JSON.parse(contents.get('assignments-data.js').toString().split('window.ASSIGNMENTS = ')[1].trim().replace(/;$/, ''));
for (const item of assignments.items) {
  checkLink(item.path);
  checkLink(item.dashboard);
  checkLink(item.guide);
}

// Only the generated output directory is replaced. Source material stays intact.
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const hash = createHash('sha256');
let totalBytes = 0;
for (const file of files) {
  const bytes = contents.get(file);
  hash.update(file).update('\0').update(bytes).update('\0');
  totalBytes += bytes.length;
  const destination = path.join(output, file);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
}
// A cloud-synced filesystem can restore deleted copies into dist/; drop any duplicate not in the release.
async function sweepDupes(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) await sweepDupes(full);
    else if (ICLOUD_DUPE.test(entry.name) && !included.has(path.relative(output, full).split(path.sep).join('/'))) await rm(full, { force: true });
  }
}
await sweepDupes(output);
// <lastmod>: full git history when available (non-shallow), otherwise data/sitemap-lastmod.json
// (generated locally by `node scripts/sitemap-lastmod.mjs`), falling back to the manifest's newest date.
const lastmod = resolveLastmodDates(indexable.map(i => i.file), root, BUILD_DATE);
const sitemapEntries = indexable.map(({ url, file }) => ({ url, lastmod: lastmod.dates.get(file) ?? lastmod.fallback }));
await writeFile(path.join(output, 'sitemap.xml'), sitemap(sitemapEntries));
console.log(`Sitemap: ${sitemapEntries.length} URLs (${lastmod.mode}: ${lastmod.fromGit} git, ${lastmod.fromManifest} manifest, ${lastmod.fromFallback} fallback ${lastmod.fallback}).`);
const searchJson = JSON.stringify(searchIndex);
if (searchJson.length > 300_000) throw new Error(`search-index.json is ${searchJson.length} bytes (limit 300000)`);
await writeFile(path.join(output, 'search-index.json'), searchJson);
console.log(`Search index: ${searchIndex.length} pages, ${(searchJson.length / 1024).toFixed(1)} KB raw.`);
{
  const bySurface = {};
  for (const p of savePromptPages) bySurface[p.surface] = (bySurface[p.surface] || 0) + 1;
  console.log(`First-step card: ${savePromptPages.length} pages (${Object.entries(bySurface).map(([k, n]) => `${n} ${k}`).join(', ')}).${savePromptSkipped.length ? ` Skipped, no unit-notes pages: ${Object.entries(Object.groupBy(savePromptSkipped, s => s.code.replace(/-\d+$/, '')))
    .map(([group, list]) => (list.length > 2 ? `${list.length} ${group} pages` : list.map(s => s.file).join(', '))).join('; ')}.` : ''}`);
}
if (sourceDupes.length) console.warn(`Skipped ${sourceDupes.length} iCloud duplicate source file(s): ${sourceDupes.join(', ')}`);
await writeFile(path.join(output, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);
const release = {
  id: hash.digest('hex').slice(0, 16),
  files: files.length,
  htmlPages: htmlCount,
  pdfFiles: files.filter(f => f.endsWith('.pdf')).length,
  bytes: totalBytes,
  note: 'Counts and content fingerprint exclude this manifest. Static study library; account saving is unavailable.',
};
await writeFile(path.join(output, 'release.json'), JSON.stringify(release, null, 2) + '\n');
// Deployment staging follows this exact list; ignore unrelated files that a
// cloud-synced filesystem may restore into the generated directory.
await mkdir(path.join(root, 'release'), { recursive: true });
await writeFile(path.join(root, 'release/public-files.json'), JSON.stringify(files, null, 2) + '\n');
console.log(`Release ${release.id}: ${release.files} assets, ${release.htmlPages} pages, ${release.pdfFiles} PDFs, ${(release.bytes / 1e6).toFixed(1)} MB. All checked local links are included.`);
console.log(`Hosted ${blobByPath.size} official PDFs on Vercel Blob and omitted them from dist.`);
