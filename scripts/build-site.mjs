// Dependency-free static release builder. Content regeneration is a separate task.
import { readdir, readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { loadRegistry, staleOutputs, courseFolders, REGISTRY_PATH } from './build-registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
const assets = [
  'assignments.html', 'assignments.js', 'assignments-data.js', 'assignment-guide.css', 'coursework/assignment-sources.json', 'coursework/assignment-plans.json', 'positive-psychology.html', 'statistics-worked.html', 'index.html', 'coursework.html', 'practical-work.html', 'statistics-evidence.html', '404.html',
  'common-chrome.js',
  'course-registry.js',
  'favicon.svg',
  'supabase-client.js', 'app-auth.js', 'study-progress.js',
  'positive-psychology.js', 'flashcard-format.js', 'course-reference.js', 'course-dashboard.css', 'course-dashboard.js', 'course-panel.css', 'course-nav.js', 'coursework.js', 'coursework-data.js', 'coursework-print.js', 'coursework.css',
  'coursework/COURSEWORK_AUDIT.md', 'coursework/io-source-review.json', 'coursework/handbook-sources.json', 'coursework/positive-sources.json', 'coursework/statistics-corpus.json',
  'coursework/statistics-question-map.json',
];
const extensions = new Set(['.html', '.css', '.js', '.pdf', '.svg', '.png', '.woff2', '.txt']);

async function collect(directory) {
  for (const entry of await readdir(path.join(root, directory), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const relative = `${directory}/${entry.name}`;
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

const files = [...new Set(assets)].sort();
const included = new Set(files);
const contents = new Map();
for (const file of files) {
  let bytes = await readFile(path.join(root, file));
  if (file.endsWith('.html')) {
    let html = bytes.toString();
    const depth = file.split('/').length - 1;
    const prefix = '../'.repeat(depth);
    const headAssets = `<link rel="preload" href="${prefix}assets/fonts/inter-latin-400.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${prefix}assets/css/tokens.css"><link rel="stylesheet" href="${prefix}assets/css/components.css">`;
    if (!html.includes('assets/css/tokens.css')) html = html.replace(/<\/head>/i, `${headAssets}</head>`);
    const sharedScripts = `${html.includes('supabase-client.js') ? '' : `<script src="${prefix}supabase-client.js"></script>`}${html.includes('app-auth.js') ? '' : `<script src="${prefix}app-auth.js"></script>`}${html.includes('course-registry.js') ? '' : `<script src="${prefix}course-registry.js"></script>`}${html.includes('common-chrome.js') ? '' : `<script src="${prefix}common-chrome.js"></script>`}`;
    if (sharedScripts) html = html.replace(/<\/body>/i, `${sharedScripts}</body>`);
    bytes = Buffer.from(html);
  }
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
