// Committed sitemap <lastmod> manifest (data/sitemap-lastmod.json), generated from full git history.
//
//   node scripts/sitemap-lastmod.mjs          rewrite data/sitemap-lastmod.json from full git history
//   node scripts/sitemap-lastmod.mjs --check  fail if data/sitemap-lastmod.json is stale vs full git history
//
// Vercel deploys from a shallow clone where git log only sees the shallow-boundary commit.
// scripts/build-site.mjs uses git history only when the clone is NOT shallow; otherwise (shallow
// clone or no .git) it uses this manifest, falling back to the manifest's newest date before
// falling back to the build date. In a full clone, a newer git commit date wins over the manifest.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LASTMOD_PATH = 'data/sitemap-lastmod.json';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function runGit(args, cwd = root) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

// Last commit date (YYYY-MM-DD) of every file in HEAD, only when the repository has full history
// (not a shallow clone). Never throws: missing git, non-repo or shallow clone returns { full: false }.
export function gitLastCommitDates(cwd = root) {
  const dates = new Map();
  try {
    if (runGit(['rev-parse', '--is-inside-work-tree'], cwd).trim() !== 'true') return { full: false, dates };
    if (runGit(['rev-parse', '--is-shallow-repository'], cwd).trim() === 'true') return { full: false, dates };
    const commits = runGit(['-c', 'core.quotePath=false', 'log', '--format=%x01%cs', '--name-only', '--no-renames', 'HEAD'], cwd)
      .split('\x01')
      .filter(Boolean);
    for (const commit of commits) {
      const [date, ...names] = commit.split('\n').map(line => line.trim()).filter(Boolean);
      if (!ISO_DATE.test(date || '')) continue;
      for (const name of names) if (!dates.has(name)) dates.set(name, date);
    }
    return { full: dates.size > 0, dates };
  } catch {
    return { full: false, dates };
  }
}

// Reads data/sitemap-lastmod.json. Never throws so the site build cannot fail on a missing/corrupt manifest.
export function loadLastmodManifest(cwd = root) {
  const dates = new Map();
  let newest = null;
  try {
    const raw = JSON.parse(readFileSync(path.join(cwd, LASTMOD_PATH), 'utf8'));
    const entries = raw?.dates && typeof raw.dates === 'object' ? raw.dates : (raw?.files && typeof raw.files === 'object' ? raw.files : {});
    for (const [file, date] of Object.entries(entries)) {
      if (typeof date === 'string' && ISO_DATE.test(date)) {
        dates.set(file, date);
        if (!newest || date > newest) newest = date;
      }
    }
  } catch {
    // Missing or unreadable manifest: caller falls back to git or build date.
  }
  return { newest, dates };
}

// Resolves per-file <lastmod> dates for scripts/build-site.mjs. Never throws.
// - Full git clone: prefers the newer of git commit date and manifest date (so local commits win).
// - Shallow clone or no git: uses the committed manifest only (ignores shallow git history).
// - Missing file: falls back to the manifest's newest date before falling back to fallbackDate.
export function resolveLastmodDates(files, cwd = root, fallbackDate = '') {
  const manifest = loadLastmodManifest(cwd);
  const git = gitLastCommitDates(cwd);
  const fallback = manifest.newest || fallbackDate;
  const dates = new Map();
  let fromGit = 0;
  let fromManifest = 0;
  let fromFallback = 0;
  for (const file of files) {
    const mDate = manifest.dates.get(file);
    const gDate = git.full ? git.dates.get(file) : undefined;
    if (gDate && mDate) {
      if (gDate >= mDate) { dates.set(file, gDate); fromGit++; }
      else { dates.set(file, mDate); fromManifest++; }
    } else if (gDate) {
      dates.set(file, gDate);
      fromGit++;
    } else if (mDate) {
      dates.set(file, mDate);
      fromManifest++;
    } else {
      dates.set(file, fallback);
      fromFallback++;
    }
  }
  const mode = git.full ? 'full git' : (manifest.dates.size ? 'manifest' : 'build-date');
  return { dates, fallback, mode, fromGit, fromManifest, fromFallback };
}

// Computes the canonical manifest object from full git history for all currently tracked HTML files.
export function computeManifest(cwd = root) {
  const git = gitLastCommitDates(cwd);
  if (!git.full) {
    throw new Error('Full git history is required to generate or check data/sitemap-lastmod.json (repository is missing or shallow).');
  }
  const tracked = runGit(['-c', 'core.quotePath=false', 'ls-files', '*.html'], cwd)
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .sort();
  const dates = {};
  for (const file of tracked) {
    const date = git.dates.get(file);
    if (date) dates[file] = date;
  }
  return {
    note: 'Last git commit date (YYYY-MM-DD) per HTML source file for sitemap.xml <lastmod> on shallow/no-git builds. Regenerate locally with: node scripts/sitemap-lastmod.mjs',
    dates,
  };
}

export const renderManifest = (cwd = root) => JSON.stringify(computeManifest(cwd), null, 2) + '\n';

function summariseDates(dates) {
  const dist = new Map();
  for (const date of Object.values(dates)) dist.set(date, (dist.get(date) || 0) + 1);
  return [...dist.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, n]) => `${d} x${n}`).join(', ');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = path.join(root, LASTMOD_PATH);
  let current = '';
  try { current = await readFile(target, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const next = renderManifest();
  const data = JSON.parse(next);
  const newest = Object.values(data.dates).sort().at(-1) || '';
  if (process.argv.includes('--check')) {
    if (next !== current) {
      let oldDates = {};
      try { oldDates = JSON.parse(current)?.dates || {}; } catch {}
      const diffs = [];
      for (const [f, d] of Object.entries(data.dates)) {
        if (oldDates[f] !== d) diffs.push(`  ${f}: manifest=${oldDates[f] ?? '(missing)'} git=${d}`);
      }
      for (const f of Object.keys(oldDates)) {
        if (!(f in data.dates)) diffs.push(`  ${f}: manifest=${oldDates[f]} git=(removed)`);
      }
      console.error(`${LASTMOD_PATH} is out of date with full git history (${diffs.length} difference(s)). Run: node scripts/sitemap-lastmod.mjs`);
      if (diffs.length) console.error(diffs.slice(0, 15).join('\n') + (diffs.length > 15 ? `\n  … and ${diffs.length - 15} more` : ''));
      process.exit(1);
    }
    console.log(`${LASTMOD_PATH} is up to date (${Object.keys(data.dates).length} HTML files, newest ${newest}).`);
  } else {
    if (next !== current) await writeFile(target, next);
    console.log(`${next === current ? 'Unchanged' : 'Updated'} ${LASTMOD_PATH}: ${Object.keys(data.dates).length} HTML files (${summariseDates(data.dates)}).`);
  }
}
