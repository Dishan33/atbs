// Dependency-free static release builder. Content regeneration is a separate task.
import { readdir, readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { loadRegistry, staleOutputs, courseFolders, REGISTRY_PATH } from './build-registry.mjs';
import { courseIndex, describe, applySeo, sitemap, urlFor, ORIGIN } from './seo.mjs';
import { isSearchable, searchEntry } from './search-index.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
const assets = [
  'assignments.html', 'assignments.js', 'assignments-data.js', 'assignment-guide.css', 'coursework/assignment-sources.json', 'coursework/assignment-plans.json', 'positive-psychology.html', 'statistics-worked.html', 'index.html', 'coursework.html', 'practical-work.html', 'statistics-evidence.html', '404.html',
  'common-chrome.js',
  'course-registry.js',
  'favicon.svg',
  'supabase-client.js', 'app-auth.js', 'study-progress.js',
  'positive-psychology.js', 'flashcard-format.js','course-dashboard.css', 'course-dashboard.js', 'course-panel.css', 'course-nav.js', 'coursework.js', 'coursework-data.js', 'coursework-print.js', 'coursework.css',
  'coursework/COURSEWORK_AUDIT.md', 'coursework/io-source-review.json', 'coursework/handbook-sources.json', 'coursework/positive-sources.json', 'coursework/statistics-corpus.json',
  'coursework/statistics-question-map.json',
];
const extensions = new Set(['.html', '.css', '.js', '.pdf', '.svg', '.png', '.woff2', '.txt']);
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

const SUPABASE_LIBRARY = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';

// Shared scripts every page needs, in dependency order. Pages that already load
// some of them keep their own tags; the rest are appended with `defer`, which
// keeps their relative order and runs them after the page's own scripts.
function addSharedScripts(html, prefix) {
  const hasLibrary = html.includes(SUPABASE_LIBRARY);
  const ownClient = html.match(/<script\b[^>]*\bsrc="[^"]*supabase-client\.js"[^>]*><\/script>/i);
  // Match the page's own client tag: if it is deferred (coursework.html, all scripts external),
  // defer the library too so execution order is unchanged and parsing is not blocked.
  if (ownClient && !hasLibrary) html = html.replace(ownClient[0], `<script${/\bdefer\b/i.test(ownClient[0]) ? ' defer' : ''} src="${SUPABASE_LIBRARY}"></script>${ownClient[0]}`);
  const wanted = [];
  if (!ownClient && !hasLibrary) wanted.push(SUPABASE_LIBRARY);
  for (const name of ['supabase-client.js', 'app-auth.js', 'course-registry.js', 'common-chrome.js']) if (!html.includes(name)) wanted.push(`${prefix}${name}`);
  if (!wanted.length) return html;
  return html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${wanted.map(src => `<script defer src="${src}"></script>`).join('')}</body>`);
}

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

const files = [...new Set(assets)].filter(file => !blobByPath.has(file)).sort();
const included = new Set(files);
const contents = new Map();
const courses = courseIndex(registry);
const seen = new Map();
const indexable = [];
const searchIndex = [];
for (const file of files) {
  let bytes = await readFile(path.join(root, file));
  if (file.endsWith('.html')) {
    let html = bytes.toString();
    const depth = file.split('/').length - 1;
    const prefix = '../'.repeat(depth);
    const headAssets = `<link rel="preload" href="${prefix}assets/fonts/inter-latin-400.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${prefix}assets/css/tokens.css"><link rel="stylesheet" href="${prefix}assets/css/components.css">`;
    if (!html.includes('assets/css/tokens.css')) html = html.replace(/<\/head>/i, `${headAssets}</head>`);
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
    if (!meta.noindex && !meta.legacy) indexable.push(urlFor(file));
    html = applySeo(html, meta);
    if (isSearchable(file, meta)) searchIndex.push(searchEntry(file, html, meta, courses));
    bytes = Buffer.from(html);
  }
  if (/\.(html|js|json|md|txt|css)$/.test(file)) bytes = Buffer.from(rewriteBlobLinks(bytes.toString(), file));
  contents.set(file, bytes);
}

// Check links against the release allowlist, not the development checkout.
// Only public study files belong in the portable output.
function checkLink(value, from = 'index.html') {
  const link = value.replaceAll('&amp;', '&');
  if (!link || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(link)) return;
  const url = new URL(link, `https://release.invalid/${from}`);
  const target = decodeURIComponent(url.pathname).slice(1) || 'index.html';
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
const buildDate = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local build date
await writeFile(path.join(output, 'sitemap.xml'), sitemap(indexable, buildDate));
const searchJson = JSON.stringify(searchIndex);
if (searchJson.length > 300_000) throw new Error(`search-index.json is ${searchJson.length} bytes (limit 300000)`);
await writeFile(path.join(output, 'search-index.json'), searchJson);
console.log(`Search index: ${searchIndex.length} pages, ${(searchJson.length / 1024).toFixed(1)} KB raw.`);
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
