// SEO post-processing for every HTML page in the release (used by build-site.mjs).
// Titles and descriptions are derived only from the registry, the file path and
// the page's own <h1>; hand-made top-level pages use the explicit overrides below.
import { readFileSync } from 'node:fs';
import { programmePages, programmePageMeta, pageUrl, SITE_NAME } from './programme-pages.mjs';

// Canonical origin and site settings live in data/programmes.json ("site").
const SITE_CONFIG = JSON.parse(readFileSync(new URL('../data/programmes.json', import.meta.url), 'utf8')).site || {};
export const ORIGIN = String(SITE_CONFIG.canonicalOrigin || 'https://igknow.com').replace(/\/+$/, '');
// Google Search Console HTML-tag verification token, emitted on the home page only and only when set:
// GOOGLE_SITE_VERIFICATION in the build environment wins over site.googleSiteVerification.
export const GOOGLE_SITE_VERIFICATION = String(process.env.GOOGLE_SITE_VERIFICATION || SITE_CONFIG.googleSiteVerification || '').trim();
export const SITE = 'IGNOU MAPC Study Library';
export const DISCLAIMER = 'Independent study aid. Not affiliated with IGNOU.';
// Footer on every page (common-chrome.js keeps a matching fallback). Root-relative links work at any depth.
export const LEGAL_LINKS = [['/privacy.html', 'Privacy'], ['/terms.html', 'Terms'], ['/refunds.html', 'Refunds']];
// Programme links in the footer (common-chrome.js keeps the same list in its fallback footer).
export const PROGRAMME_LINKS = [['/index.html', 'MA Psychology (MAPC)'], ['/ba-psychology/', 'BA Psychology Honours (BAPCH)'], ['/ma-english/', 'MA English (MEG)']];
export const SITE_FOOTER = `<footer class="site-footer" data-site-footer><p>IGNOU Study Library · ${DISCLAIMER}</p><nav class="site-programmes" aria-label="Programmes">${PROGRAMME_LINKS.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}</nav><nav class="site-legal" aria-label="Legal">${LEGAL_LINKS.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}</nav></footer>`;
const PROVIDER = { '@type': 'CollegeOrUniversity', name: 'Indira Gandhi National Open University (IGNOU)', sameAs: 'https://www.ignou.ac.in' };

const OVERRIDES = {
  'index.html': ['IGNOU MAPC Study Library: course materials and revision tools', 'Independent study library for the IGNOU MA Psychology (MAPC) programme: course pages, unit PDFs, flashcards, revision sheets and past-question tools.'],
  '404.html': ['Page not found', 'The page you were looking for is not in the IGNOU MAPC Study Library. Return to the course list to find your course.'],
  'coursework.html': ['Coursework map: every MAPC block and unit', 'Map of the IGNOU MAPC coursework: every course, block and unit in the library, with links to the study material and the gaps that remain.'],
  'assignments.html': ['Assignment preparation and official booklets', 'Find the official IGNOU MAPC assignment booklets for your course and session, and prepare answers from the prescribed reading.'],
  'practical-work.html': ['Practical, internship and project preparation', 'Preparation pages for MAPC practicals, the organisational behaviour practicum, internship and project, with blank planning sheets.'],
  'statistics-evidence.html': ['MPC-006 Statistics: past-paper question evidence', 'Which MPC-006 Statistics in Psychology topics appear in past question papers, grouped by topic with the questions behind each count.'],
  'statistics-worked.html': ['MPC-006 Statistics: worked calculations', 'Step-by-step worked calculations for MPC-006 Statistics in Psychology: descriptive statistics, standard scores, correlation and regression.'],
  'positive-psychology.html': ['MPCE-046 Applied Positive Psychology: link to the study desk', 'Older address for the MPCE-046 Applied Positive Psychology study desk in the IGNOU MAPC Study Library; it forwards to the course page.'],
  'privacy.html': ['Privacy policy', 'What the IGNOU MAPC Study Library collects, why, how long it is kept, and how to access, correct or erase your data under India\'s DPDP Act.'],
  'terms.html': ['Terms of use', 'Terms of use for the IGNOU MAPC Study Library, an independent study aid not affiliated with IGNOU. No solved assignments; check official sources.'],
  'refunds.html': ['Refunds policy', 'Refunds policy for the IGNOU MAPC Study Library. The site is free and sells no paid products at present, so there is nothing to refund.'],
  'coursework/templates/assignment-plan.html': ['Assignment answer plan (printable template)', 'Printable assignment answer plan template for IGNOU MAPC learners: outline each question before writing the full answer.'],
  'coursework/templates/internship-log.html': ['Internship activity log (printable template)', 'Printable internship activity log template for IGNOU MAPC learners to record dates, activities and reflections.'],
  'coursework/templates/practical-record.html': ['Practical planning and reflection (printable template)', 'Printable template for planning and reflecting on MAPC practical work: aim, method, observations and reflection notes.'],
  'coursework/templates/project-plan.html': ['Project discussion sheet (printable template)', 'Printable project discussion sheet for IGNOU MAPC learners to prepare topic, questions and notes for supervisor meetings.'],
};

// Older copies kept at their legacy URLs; the canonical copy lives in the course folder.
const LEGACY_COPIES = {
  // positive-psychology.html is a script redirect stub to the course page.
  'positive-psychology.html': 'MPCE 046 - Applied Positive Psychology/MPCE046_Dashboard.html',
  'MPC 001/Flashcards & Notes/MPC001_Flashcards.html':'MPC 001 - Cognitive Psychology/Flashcards & Notes/MPC001_Flashcards.html',
  'MPC 001/Flashcards & Notes/MPC001_Themes_and_Timeline.html': 'MPC 001 - Cognitive Psychology/Flashcards & Notes/MPC001_Themes_and_Timeline.html',
  'Second Exam/Flashcards & Notes/Lifespan_Flashcards.html': 'MPC 002 - Life Span Psychology/Flashcards & Notes/MPC002_Flashcards.html',
  'Second Exam/Flashcards & Notes/Lifespan_Themes_and_Timeline.html': 'MPC 002 - Life Span Psychology/Flashcards & Notes/MPC002_Themes_and_Timeline.html',
};

// Folder index pages (ba-psychology/index.html) are canonical at the folder URL (/ba-psychology/).
export const urlFor = file => `${ORIGIN}/${file === 'index.html' ? '' : pageUrl(file).split('/').map(encodeURIComponent).join('/')}`;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', middot: '·', rsquo: '’', lsquo: '‘', hellip: '…' };
const decode = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
export const text = html => decode(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/\s+/g, ' ').trim();
const fit = (s, max) => s.length <= max ? s : s.slice(0, max - 1).replace(/[\s,;:·—–-]+\S*$/, '') + '…';

export function courseIndex(registry) {
  const byFolder = new Map(), byCode = new Map();
  for (const programme of registry.programmes) for (const c of programme.courses) {
    byCode.set(c.code, c);
    for (const f of [c.folder, ...(c.legacyFolders || [])]) if (f) byFolder.set(f, c);
  }
  // Hub and course pages of structure-only programmes (scripts/programme-pages.mjs).
  const pages = new Map(programmePages(registry).map(([file, programme, course]) => [file, { programme, course }]));
  return { byFolder, byCode, pages };
}

function describeProgrammePage(file, { programme, course }) {
  const { title, description } = programmePageMeta(programme, course);
  const canonical = urlFor(file);
  const hub = { name: programme.shortName, item: urlFor(programme.homePage) };
  const items = [{ name: 'Home', item: `${ORIGIN}/` }, hub];
  if (course) items.push({ name: `${course.code}: ${course.title}`, item: canonical });
  const jsonld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, ...it })) }];
  if (course) jsonld.push({ '@context': 'https://schema.org', '@type': 'Course', name: `${course.code}: ${course.title}`, courseCode: course.code, numberOfCredits: course.credits, description: `Independent study aid for the IGNOU ${programme.code} course ${course.code} ${course.title}: official block structure, sources and a study planner. Not affiliated with IGNOU.`, url: canonical, provider: PROVIDER });
  return { title, description, canonical, noindex: false, legacy: false, jsonld, siteName: SITE_NAME, isCourse: !!course, courseCode: course?.code ?? programme.code };
}

function existingDescription(html) {
  const tag = html.match(/<meta\b(?=[^>]*\bname\s*=\s*["']description["'])[^>]*>/i);
  return tag ? decode(tag[0].match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i)?.[2] || '') : '';
}

// Returns { title, description, canonical, noindex, jsonld, course }.
export function describe(file, html, courses) {
  const h1 = text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
  const own = existingDescription(html);
  const base = file.split('/').pop();
  const canonicalFile = LEGACY_COPIES[file] || file;
  const redirectStub = file === 'positive-psychology.html';
  const programmePage = courses.pages?.get(file);
  if (programmePage) return describeProgrammePage(file, programmePage);
  const result = { canonical: urlFor(canonicalFile), noindex: file === '404.html' || redirectStub, jsonld: [], legacy: !!LEGACY_COPIES[file] };
  if (OVERRIDES[file]) {
    [result.title, result.description] = OVERRIDES[file];
    if (file !== 'index.html') result.title += ` | ${SITE}`;
    if (file === 'index.html' && GOOGLE_SITE_VERIFICATION) result.googleSiteVerification = GOOGLE_SITE_VERIFICATION;
    if (file === 'index.html') result.jsonld.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, url: `${ORIGIN}/`, description: result.description });
    return result;
  }
  let course = courses.byFolder.get(file.split('/')[0]);
  const guide = file.match(/^coursework\/assignment-guides\/([A-Z]+-\d+)-(\d{4}-\d{2})\.html$/);
  if (guide) course = courses.byCode.get(guide[1]);
  if (!course) throw new Error(`SEO: no registry course or override for ${file}`);
  const { code, title: name } = course;
  const label = `IGNOU ${code} ${name}`;
  let tool, desc, crumb;
  const unit = base.match(/^block-(\d+)-unit-(\d+)\.html$/);
  const block = base.match(/Block(\d+)/i);
  if (course.dashboard === file) {
    result.title = `${code}: ${name}`;
    desc = own || `Course page for ${label}: blocks, units and revision tools. ${DISCLAIMER}`;
    result.isCourse = true;
  } else if (unit) {
    tool = `Block ${unit[1]} Unit ${unit[2]}`;
    result.title = `${code} ${tool}: ${h1}`;
    desc = own || `${label}, Block ${unit[1]} Unit ${unit[2]}: ${h1}. Unit study page with links to the course material.`;
    crumb = `${tool}: ${h1}`;
  } else if (/Flashcards/i.test(base)) {
    tool = 'Flashcards';
    desc = `Revision flashcards for ${label}: test yourself on the key concepts, theories and terms of the course.`;
  } else if (/Themes_and_Timeline/i.test(base)) {
    const t = (html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '');
    tool = /atlas/i.test(t) ? 'Methods Atlas' : /theor/i.test(t) ? 'Themes and Theories' : 'Themes and Timeline';
    desc = `${tool} for ${label}: the course's main themes and theories in one connected revision view.`;
  } else if (/Mind_Map/i.test(base)) {
    tool = 'Mind Map';
    desc = own || `Mind map of ${label}, connecting the course's blocks, units and key ideas for revision.`;
  } else if (/PYQ_Analysis/i.test(base)) {
    tool = 'PYQ Analysis';
    const years = h1.match(/\((\d{4})\s*[–-]\s*(\d{4})\)/);
    desc = `Past exam question analysis for ${label}${years ? ` (${years[1]}–${years[2]} papers)` : ''}, grouped by topic.`;
  } else if (/PYQ_Answer/i.test(base)) {
    tool = 'PYQ Answer Bank';
    desc = `Answer bank for past exam questions in ${label}, for practising how to structure exam answers.`;
  } else if (/Block_Library|_Blocks\.html$/i.test(base)) {
    tool = 'Block Library';
    desc = `Prescribed block PDFs for ${label}, listed block by block with their units.`;
  } else if (/Unit_Index/i.test(base)) {
    tool = 'Unit PDFs';
    desc = `Unit-by-unit index of the study material PDFs for ${label}.`;
  } else if (/Statistical_Tests_Comparison/i.test(base)) {
    tool = 'Statistical Tests Compared';
    desc = `Side-by-side comparison of the statistical tests covered in ${label}.`;
  } else if (guide) {
    tool = `Assignment Planning Guide ${guide[2]}`;
    desc = `Planning guide for the ${guide[2]} assignments of ${label}. Check the official assignment booklet before submitting.`;
  } else if (/Cheat Sheets\//.test(file) && block) {
    let topic = h1.replace(/^Block\s*\d+\s*[—–:-]?\s*/i, '').replace(/^Life Span:\s*/i, '');
    if (!topic || topic.toLowerCase().includes(name.toLowerCase()) || /^(Foundations|Revision)$/i.test(topic)) topic = '';
    tool = `Block ${block[1]} Revision Sheet`;
    result.title = `${code} ${tool}${topic ? `: ${fit(topic, 70)}` : `: ${name}`}`;
    desc = `One-page revision sheet for ${label}, Block ${block[1]}${topic ? `: ${topic}` : ''}.`;
  } else {
    throw new Error(`SEO: unrecognised page type ${file}`);
  }
  if (!result.title) result.title = `${code} ${tool}: ${name}`;
  if (result.legacy) { result.title += ' (older copy)'; desc = `Older copy. ${desc}`; }
  result.title += ` | ${SITE}`;
  if (desc.length < 70) desc = `${desc} ${DISCLAIMER}`;
  result.description = fit(desc, 160);
  const home = { name: 'Home', item: `${ORIGIN}/` };
  const items = [home];
  if (course.dashboard) items.push({ name: `${code}: ${name}`, item: urlFor(course.dashboard) });
  if (!result.isCourse) items.push({ name: crumb || tool, item: result.canonical });
  result.jsonld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, ...it })) });
  if (result.isCourse) result.jsonld.push({ '@context': 'https://schema.org', '@type': 'Course', name: `${code}: ${name}`, courseCode: code, description: `Independent study aid for the IGNOU course ${code} ${name}: course outline, unit pages and revision tools. Not affiliated with IGNOU.`, url: result.canonical, provider: PROVIDER });
  return result;
}

const REMOVE = [
  /<title\b[^>]*>[\s\S]*?<\/title>\s*/gi,
  /<meta\b(?=[^>]*\bname\s*=\s*["'](?:description|robots|google-site-verification|twitter:[\w:]+)["'])[^>]*>\s*/gi,
  /<meta\b(?=[^>]*\bproperty\s*=\s*["']og:[\w:]+["'])[^>]*>\s*/gi,
  /<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*>\s*/gi,
];

export function applySeo(html, meta) {
  for (const pattern of REMOVE) html = html.replace(pattern, '');
  const image = `${ORIGIN}/assets/og-default.png`;
  const tags = [
    `<title>${esc(meta.title)}</title>`,
    `<meta name="description" content="${esc(meta.description)}">`,
    meta.noindex ? '<meta name="robots" content="noindex">' : '',
    meta.googleSiteVerification ? `<meta name="google-site-verification" content="${esc(meta.googleSiteVerification)}">` : '',
    `<link rel="canonical" href="${meta.canonical}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(meta.siteName || SITE)}">`,
    `<meta property="og:title" content="${esc(meta.title)}">`,
    `<meta property="og:description" content="${esc(meta.description)}">`,
    `<meta property="og:url" content="${meta.canonical}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(meta.title)}">`,
    `<meta name="twitter:description" content="${esc(meta.description)}">`,
    `<meta name="twitter:image" content="${image}">`,
    ...meta.jsonld.map(data => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`),
  ].filter(Boolean).join('\n');
  // Right after the charset/viewport metas so the title stays near the top of <head>.
  const anchor = html.match(/<meta\b[^>]*\bname\s*=\s*["']viewport["'][^>]*>/i) || html.match(/<meta\b[^>]*\bcharset\b[^>]*>/i);
  if (anchor) html = html.slice(0, anchor.index + anchor[0].length) + '\n' + tags + html.slice(anchor.index + anchor[0].length);
  else html = html.replace(/<head\b[^>]*>/i, m => `${m}\n${tags}`);
  if (!/<html\b[^>]*\blang\s*=/i.test(html)) html = html.replace(/<html\b/i, '<html lang="en"');
  // Images: decorative unless the page labels them; never leave alt missing.
  html = html.replace(/<img\b(?![^>]*\balt\s*=)[^>]*>/gi, tag => tag.replace(/^<img\b/i, '<img alt=""'));
  // Static disclaimer so crawlers see it; common-chrome.js adopts this footer instead of adding its own.
  if (!/data-site-footer/.test(html)) html = html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${SITE_FOOTER}</body>`);
  return html;
}

export function sitemap(entries, date) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.map(url => `  <url><loc>${esc(url)}</loc><lastmod>${date}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}
