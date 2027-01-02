// Discovery blocks shared by the landing page (scripts/build-landing.mjs), the programme hubs
// (scripts/build-registry.mjs) and the release build (scripts/build-site.mjs):
//
//  - "Previous year question papers by course": one link per course that has a PYQ page, plus its
//    PYQ answer bank where one exists. The list is derived from the registry (MAPC `resources.analysis`
//    / `resources.answers`, structure-only courses' verified `pyq`), never hard-coded.
//  - "Upcoming Dec 2026 TEE exams": dates from data/upcoming-tee.json. The generated sources carry only
//    a placeholder comment; scripts/build-site.mjs renders the strip at build time and drops entries
//    whose date is before the build date (Asia/Calcutta), so committed files never go stale.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expandStructure } from './programme-pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// Root-relative URL of a repository path ("&" and spaces encoded).
export const rootHref = file => `/${encodeURI(file).replaceAll('&', '%26')}`;
const NEW_TAB = '<span class="visually-hidden"> (opens in a new tab)</span>';

// Registry with structure-only programmes expanded (synchronous; loadRegistry in build-registry.mjs is async).
export function loadRegistrySync() {
  const registry = JSON.parse(readFileSync(path.join(root, 'data/programmes.json'), 'utf8'));
  return { ...registry, programmes: registry.programmes.map(p => expandStructure(p, root)) };
}

// Every course with a PYQ page, in registry order: { programme, code, title, pyq, answers }.
export function pyqCourses(registry) {
  const out = [];
  for (const programme of registry.programmes) {
    for (const course of programme.courses) {
      const pyq = course.resources?.analysis ?? course.pyq?.href ?? null;
      if (!pyq || !existsSync(path.join(root, pyq))) continue;
      const answers = course.resources?.answers && existsSync(path.join(root, course.resources.answers)) ? course.resources.answers : null;
      out.push({ programme: { code: programme.code, shortName: programme.shortName ?? programme.code, title: programme.title }, code: course.code, title: course.title, pyq, answers });
    }
  }
  return out;
}

const pyqRow = c => `<li><a class="pyq-link" href="${esc(rootHref(c.pyq))}"><span class="pyq-name">${esc(c.code)} previous year question papers</span><span class="pyq-course">${esc(c.title)}</span></a>`
  + (c.answers ? `<a class="pyq-answers" href="${esc(rootHref(c.answers))}">${esc(c.code)} PYQ answer bank</a>` : '') + '</li>';

// One programme's list (hubs) or every programme in collapsed groups (landing page).
export function renderPyqLinks(items, { id = 'pyq-by-course', grouped = false } = {}) {
  if (!items.length) return '';
  let inner;
  if (grouped) {
    const programmes = [...new Map(items.map(i => [i.programme.code, i.programme])).values()];
    inner = programmes.map(p => {
      const rows = items.filter(i => i.programme.code === p.code);
      return `<details class="pyq-group"><summary><span>${esc(p.shortName)}</span> <span class="pyq-count">${rows.length} course${rows.length === 1 ? '' : 's'}</span></summary><ul class="pyq-list">${rows.map(pyqRow).join('')}</ul></details>`;
    }).join('');
  } else {
    inner = `<ul class="pyq-list">${items.map(pyqRow).join('')}</ul>`;
  }
  return `<section class="pyq-by-course" aria-labelledby="${id}-h"><h2 id="${id}-h">Previous year question papers by course</h2><p class="pyq-intro">Analysis of official IGNOU term-end question papers, one page per course.</p>${inner}</section>`;
}

// ---------- Upcoming TEE strip ----------

export const TEE_PATH = 'data/upcoming-tee.json';
// Placeholder written by the generators; `scope` is a programme code, or "all".
export const teePlaceholder = scope => `<!-- upcoming-tee:${scope} -->`;
export const TEE_PLACEHOLDER_RE = /<!-- upcoming-tee:([A-Za-z]+) -->/g;

// Build date (YYYY-MM-DD) in India. IGK_BUILD_DATE overrides it, for testing the date filter.
export function buildDateIndia(now = new Date()) {
  const override = String(process.env.IGK_BUILD_DATE || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(override)) return override;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Calcutta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = iso => { const [, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };

// Entries of data/upcoming-tee.json for courses in the registry: { code, date, title, programme, href }.
// `omitted` lists codes the registry does not cover (reported, never linked).
export function teeEntries(registry, data = JSON.parse(readFileSync(path.join(root, TEE_PATH), 'utf8'))) {
  const pyq = new Map(pyqCourses(registry).map(c => [c.code, c.pyq]));
  const entries = [], omitted = [];
  for (const exam of data.exams) {
    const programme = registry.programmes.find(p => p.courses.some(c => c.code === exam.code));
    const course = programme?.courses.find(c => c.code === exam.code);
    const target = pyq.get(exam.code) ?? course?.dashboard ?? course?.href;
    if (!course || !target) { omitted.push(exam.code); continue; }
    entries.push({ code: exam.code, date: exam.date, title: course.title, programme: programme.code, href: rootHref(target), pyq: pyq.has(exam.code) });
  }
  return { data, entries: entries.sort((a, b) => a.date.localeCompare(b.date)), omitted };
}

// The strip for one scope ("all" or a programme code), or '' when no exam on or after `today` remains.
export function renderTeeStrip(registry, scope, today = buildDateIndia(), id = 'upcoming-tee') {
  const { data, entries } = teeEntries(registry);
  const shown = entries.filter(e => e.date >= today && (scope === 'all' || e.programme === scope));
  if (!shown.length) return '';
  const items = shown.map(e => `<li><a href="${esc(e.href)}"><time datetime="${e.date}">${shortDate(e.date)}</time><b>${esc(e.code)}</b><span class="visually-hidden"> ${esc(e.title)}${e.pyq ? ', previous year question papers' : ''}</span></a></li>`).join('');
  return `<section class="tee-strip" aria-labelledby="${id}-h"><h2 id="${id}-h">${esc(data.title)}</h2><ul class="tee-list">${items}</ul>`
    + `<p class="tee-note">Dates as per IGNOU’s revised date sheet dated ${shortDate(data.source.dated)} ${data.source.dated.slice(0, 4)}. Check <a href="${esc(data.source.url)}" target="_blank" rel="noopener">IGNOU’s official site${NEW_TAB}</a> for changes.</p></section>`;
}

// ---------- Post-exam block (from postExamFrom when the scope's exam strip is empty) ----------

export const POST_EXAM_PATH = 'data/post-exam.json';

function postExamLinks(scope) {
  if (scope === 'MAPC') {
    return [
      { href: '/assignments.html', label: 'MAPC assignment guides and booklets', target: 'mapc_assignments' },
      { href: '/coursework.html', label: 'MAPC coursework map', target: 'mapc_coursework' },
      { href: '#pyq-by-course-h', label: 'MAPC past-paper analysis', target: 'mapc_pyq' },
      { href: '/ba-psychology/', label: 'BA Psychology (BAPCH) courses', target: 'june2027_bapch' },
    ];
  }
  if (scope === 'BAPCH') {
    return [
      { href: '#pyq-by-course-h', label: 'BAPCH past-paper analysis (14 courses)', target: 'bapch_pyq' },
      { href: '/mapc/', label: 'MA Psychology (MAPC) courses', target: 'june2027_mapc' },
    ];
  }
  if (scope === 'all') {
    return [
      { href: '/mapc/', label: 'Start revising MAPC', target: 'june2027_mapc' },
      { href: '/ba-psychology/', label: 'Start revising BAPCH', target: 'june2027_bapch' },
      { href: '/assignments.html', label: 'MAPC assignment guides and booklets', target: 'mapc_assignments' },
      { href: '/coursework.html', label: 'MAPC coursework map', target: 'mapc_coursework' },
      { href: '/ba-psychology/#pyq-by-course-h', label: 'BAPCH past-paper analysis', target: 'bapch_pyq' },
    ];
  }
  return [];
}

// Replaces the exam strip for a scope only when (a) today >= postExamFrom and (b) renderTeeStrip is empty.
export function renderPostExamBlock(registry, scope, today = buildDateIndia(), id = 'post-exam') {
  const data = JSON.parse(readFileSync(path.join(root, POST_EXAM_PATH), 'utf8'));
  if (!data.postExamFrom || today < data.postExamFrom) return '';
  if (renderTeeStrip(registry, scope, today)) return '';
  const links = postExamLinks(scope);
  if (!links.length) return '';
  const items = links
    .map(l => `<li><a href="${esc(l.href)}" data-post-exam-target="${esc(l.target)}">${esc(l.label)}</a></li>`)
    .join('');
  return `<section class="post-exam-block" aria-labelledby="${id}-h">`
    + `<h2 id="${id}-h">${esc(data.heading)}</h2>`
    + `<p class="post-exam-next">${esc(data.nextCycle)}</p>`
    + `<div class="post-exam-actions"><button type="button" class="post-exam-cta" data-feedback-trigger="post_exam">${esc(data.ctaLabel)}</button></div>`
    + `<ul class="post-exam-links">${items}</ul>`
    + (scope === 'all'
      ? `<p class="post-exam-bapch">BA Psychology student? <button type="button" class="post-exam-bapch-ask" data-feedback-trigger="post_exam">Tell us which course notes you want next.</button></p>`
      : '')
    + `</section>`;
}

// ---------- Share with your batch ----------
// Progressive enhancement: plain wa.me anchor works without JS; share.js upgrades it to a real
// "Share with your batch" button (Web Share API with WhatsApp + Copy link fallback).
const SHARE_ICON = '<svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';
export const shareUrl = (url, medium) => `${String(url).split(/[?#]/)[0]}?ref=share&utm_source=share&utm_medium=${encodeURIComponent(medium)}`;
export const whatsappHref = (text, url) => `https://wa.me/?text=${encodeURIComponent(`${text}: ${shareUrl(url, 'whatsapp')}`)}`;
// page: a short page-type tag (unit, flashcards, mind_map, …) that share.js sends with share_click; never personal.
export function shareLink({ code, text, title, url, page }, extraClass = '') {
  const baseUrl = String(url).split(/[?#]/)[0];
  return `<div class="igk-share${extraClass ? ` ${extraClass}` : ''}" data-share-url="${esc(baseUrl)}" data-share-text="${esc(text)}" data-share-title="${esc(title || text)}"${page ? ` data-share-page="${esc(page)}"` : ''}><a class="igk-share-link" href="${esc(whatsappHref(text, baseUrl))}" target="_blank" rel="noopener noreferrer">${SHARE_ICON}<span>Share with your batch<span class="visually-hidden">${code ? ` (${esc(code)})` : ''} on WhatsApp</span></span>${NEW_TAB}</a></div>`;
}

// Where the share link goes: course pages at the end of the course header; revision sheets under the
// heading; PYQ pages, unit notes and the other revision pages (flashcards, mind maps, themes, answer banks;
// share.place 'end') at the end of the content, so the first screen and the flashcard bar are unchanged.
// One share control per page: a page that already has one is left alone.
export function injectShare(html, meta) {
  if (!meta.share || html.includes('class="igk-share')) return html;
  const share = { ...meta.share, url: meta.canonical };
  if (meta.pageType === 'dashboard') {
    const head = html.search(/<header\b[^>]*\bclass="ct-head"/);
    const end = head < 0 ? -1 : html.indexOf('</header>', head);
    if (end > 0) return html.slice(0, end) + shareLink(share) + html.slice(end);
  } else if (meta.pageType === 'revision' && meta.share.place !== 'end') {
    const end = html.indexOf('</h1>');
    if (end > 0) return html.slice(0, end + 5) + shareLink(share) + html.slice(end + 5);
  } else if (meta.pageType === 'pyq' || meta.share.place === 'end') {
    const main = html.lastIndexOf('</main>');
    if (main > 0) return html.slice(0, main) + shareLink(share, 'igk-share-end') + html.slice(main);
    const footer = html.search(/<footer\b[^>]*\bdata-site-footer/);
    if (footer > 0) return html.slice(0, footer) + `<div class="igk-share-wrap">${shareLink(share, 'igk-share-end')}</div>` + html.slice(footer);
  }
  throw new Error(`share link: no insertion point on ${meta.canonical}`);
}
