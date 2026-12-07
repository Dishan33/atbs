// Build-time site search index (dist/search-index.json), read by common-chrome.js.
// Entries come from the final HTML of indexable pages only; short keys keep it small:
// t title, c course code, u block/unit label, h headings, k key terms, s summary, url.
import { SITE, text, urlFor, ORIGIN } from './seo.mjs';

// Top-level tool pages worth finding; everything else at the root is skipped.
const TOP_LEVEL = { 'coursework.html': '', 'assignments.html': '', 'practical-work.html': '', 'statistics-evidence.html': 'MPC-006', 'statistics-worked.html': 'MPC-006', 'privacy.html': '', 'terms.html': '', 'refunds.html': '' };
// Section headings every unit page shares add nothing to search.
const GENERIC = new Set(['summary', 'key terms', 'worked example', 'common mistake', 'revision sheet', 'practice questions', 'self-test', 'contents', 'on this page', 'sources', 'study tools', 'past paper questions mapped to this unit']);
const MAX_HEADINGS = 12;

const cap = (s, max) => s.length <= max ? s : s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
const strip = html => html.replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<header class="site-header"[\s\S]*?<\/header>/i, '').replace(/<footer\b[\s\S]*?<\/footer>/gi, '');

export function isSearchable(file, meta) {
  if (meta.noindex || meta.legacy || !file.endsWith('.html')) return false;
  if (!file.includes('/')) return file in TOP_LEVEL;
  if (file.startsWith('coursework/templates/')) return false;
  return true;
}

export function searchEntry(file, html, meta, courses) {
  const body = strip(html);
  const unit = file.match(/block-(\d+)-unit-(\d+)\.html$/);
  const block = !unit && file.match(/Block_?(\d+)/i);
  const guide = file.match(/^coursework\/assignment-guides\/([A-Z]+-\d+)-/);
  const course = courses.byFolder.get(file.split('/')[0]) || (guide && courses.byCode.get(guide[1]));
  const h1 = text(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  const short = meta.title.replace(` | ${meta.siteName || SITE}`, '');
  const entry = { t: unit && h1 ? h1 : short, c: meta.courseCode || course?.code || TOP_LEVEL[file] || '' };
  if (unit) entry.u = `Block ${unit[1]} Unit ${unit[2]}`;
  else if (block && /Cheat Sheets\//.test(file)) entry.u = `Block ${block[1]}`;
  const seen = new Set([entry.t.toLowerCase()]);
  const headings = [];
  for (const m of body.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)) {
    const h = cap(text(m[1]), 70);
    const key = h.toLowerCase();
    if (!h || h.length < 3 || GENERIC.has(key) || seen.has(key)) continue;
    seen.add(key); headings.push(h);
    if (headings.length >= MAX_HEADINGS) break;
  }
  if (headings.length) entry.h = headings;
  const terms = [...body.matchAll(/<ul\b[^>]*class="[^"]*\b(?:ct-terms|key-terms)\b[^"]*"[^>]*>([\s\S]*?)<\/ul>/gi)]
    .flatMap(m => [...m[1].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(li => text(li[1])))
    .filter(Boolean);
  if (terms.length) entry.k = [...new Set(terms)].slice(0, 20);
  // Unit pages: the opening summary paragraph says more than the templated description.
  const lead = unit && text(body.match(/<section\b[^>]*id="summary"[^>]*>[\s\S]*?<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '');
  entry.s = cap(lead || meta.description, 200);
  entry.url = file === 'index.html' ? '/index.html' : urlFor(file).slice(ORIGIN.length);
  return entry;
}
