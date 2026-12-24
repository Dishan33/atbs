// Internal link checker over built dist/.
// Checks every href, src, srcset, poster, data-sheet, data-src in HTML (quoted or unquoted),
// CSS url(...), same-origin https://igknow.com URLs, sitemap.xml, site.webmanifest and search-index.json.
// Usage: node scripts/check-links.mjs [distDir]
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.resolve(root, process.argv[2] || 'dist');

const files = new Set();
async function walk(dir, rel = '') {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, nextRel);
    else if (entry.isFile()) files.add(nextRel);
  }
}

await walk(distDir);

const SAME_ORIGINS = new Set(['https://igknow.com', 'https://www.igknow.com']);
const SKIP_SCHEME = /^(?:mailto:|tel:|javascript:|data:|blob:|#)/i;

function resolveTarget(from, raw) {
  const cleaned = raw.trim().replaceAll('&amp;', '&');
  if (!cleaned || SKIP_SCHEME.test(cleaned)) return { external: true };
  if (/^\/\//.test(cleaned)) return { external: true };
  let url;
  try {
    url = new URL(cleaned, `https://igknow.com/${from}`);
  } catch {
    return { broken: true, reason: 'invalid URL', target: cleaned };
  }
  if (!SAME_ORIGINS.has(url.origin)) return { external: true };
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  } catch {
    return { broken: true, reason: 'bad percent-encoding', target: url.pathname };
  }
  if (pathname.startsWith('_vercel/')) return { external: true };
  if (!pathname) pathname = 'index.html';
  else if (pathname.endsWith('/')) pathname += 'index.html';
  else if (!files.has(pathname) && files.has(`${pathname}/index.html`)) pathname += '/index.html';

  if (!files.has(pathname)) {
    return { broken: true, reason: 'missing file', target: pathname };
  }
  return { broken: false, target: pathname };
}

let htmlPages = 0;
let cssFiles = 0;
let totalLinks = 0;
let internalLinks = 0;
const broken = [];

const check = (file, tag, attr, raw) => {
  totalLinks++;
  const res = resolveTarget(file, raw);
  if (res.external) return;
  internalLinks++;
  if (res.broken) broken.push({ file, tag, attr, raw, target: res.target, reason: res.reason });
};

for (const file of [...files].sort()) {
  if (file.endsWith('.html')) {
    htmlPages++;
    const html = await readFile(path.join(distDir, file), 'utf8');
    // Remove HTML comments and script/style inner bodies, keeping opening <script ...> and <style ...> tags.
    const stripped = html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/(<(script|style)\b[^>]*>)[\s\S]*?<\/\2>/gi, '$1');
    for (const tagMatch of stripped.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
      const tag = tagMatch[1].toLowerCase();
      const attrs = tagMatch[2];
      for (const attrMatch of attrs.matchAll(/\b(href|src|poster|data-sheet|data-src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)) {
        const attr = attrMatch[1].toLowerCase();
        const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
        check(file, tag, attr, val);
      }
      for (const ssMatch of attrs.matchAll(/\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
        for (const item of (ssMatch[1] ?? ssMatch[2] ?? '').split(',')) {
          const val = item.trim().split(/\s+/)[0];
          if (val) check(file, tag, 'srcset', val);
        }
      }
    }
  } else if (file.endsWith('.css')) {
    cssFiles++;
    const css = (await readFile(path.join(distDir, file), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)/gi)) {
      const val = (m[1] ?? m[2] ?? m[3] ?? '').trim();
      check(file, 'css', 'url()', val);
    }
  }
}

if (files.has('sitemap.xml')) {
  const sm = await readFile(path.join(distDir, 'sitemap.xml'), 'utf8');
  for (const m of sm.matchAll(/<loc>([^<]+)<\/loc>/g)) check('sitemap.xml', 'url', 'loc', m[1]);
}
if (files.has('site.webmanifest')) {
  const mf = JSON.parse(await readFile(path.join(distDir, 'site.webmanifest'), 'utf8'));
  for (const ic of mf.icons || []) if (ic.src) check('site.webmanifest', 'icon', 'src', ic.src);
}
if (files.has('search-index.json')) {
  const si = JSON.parse(await readFile(path.join(distDir, 'search-index.json'), 'utf8'));
  for (const entry of si) if (entry.url || entry.path) check('search-index.json', 'entry', 'url', entry.url || entry.path);
}

console.log(`Checked ${htmlPages} HTML pages, ${cssFiles} CSS files, sitemap/manifest/search-index (${totalLinks} total links, ${internalLinks} internal): ${broken.length} broken.`);
if (broken.length) {
  for (const b of broken) {
    console.log(`  BROKEN [${b.reason}] ${b.file} <${b.tag} ${b.attr}="${b.raw}"> -> ${b.target}`);
  }
  process.exit(1);
}
