// Upload only the reviewed public release and its build scripts + course registry.
import { readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const release = JSON.parse(await readFile(path.join(root, 'dist/release.json')));
// Keep staging outside Documents/iCloud to prevent restored conflict copies
// appearing while Vercel scans the upload directory.
const stage = path.join(tmpdir(), `ignou-vercel-${release.id}`);
const io = JSON.parse(await readFile(path.join(root, 'coursework/io-source-review.json')));
const positive = JSON.parse(await readFile(path.join(root, 'coursework/positive-sources.json')));
const restored = new Set([io.path, ...positive.documents.map(d => d.path)]);
await rm(stage, { recursive: true, force: true });
let bytes = 0;
async function copy(relative, sourceRoot) {
  const source = path.join(sourceRoot, relative);
  const destination = path.join(stage, relative);
  await mkdir(path.dirname(destination), { recursive: true });
  const content = await readFile(source);
  await writeFile(destination, content);
  bytes += content.length;
}
const publicFiles = JSON.parse(await readFile(path.join(root, 'release/public-files.json')));
for (const relative of publicFiles) if (!restored.has(relative)) await copy(relative, path.join(root, 'dist'));
// build-site.mjs reads the course registry to find course folders.
for (const file of ['scripts/build-site.mjs', 'scripts/build-registry.mjs', 'scripts/programme-pages.mjs', 'scripts/page-scripts.mjs', 'scripts/site-stats.mjs', 'scripts/build-landing.mjs', 'scripts/sitemap-lastmod.mjs', 'data/site-stats.json', 'data/programmes.json', 'data/programmes/bapch-structure.json', 'data/programmes/meg-structure.json', 'data/pdf-blob-map.json', 'data/sitemap-lastmod.json', 'vercel.json']) await copy(file, root);
if (bytes >= 100_000_000) throw new Error(`Upload exceeds 100 MB: ${bytes}`);
const project = JSON.parse(await readFile(path.join(root, '.vercel/project.json')));
if (project.projectId !== 'prj_SyvQljk3EMMuQAhbk2WR8SARC0b3' || project.orgId !== 'team_tOzaZ10ANtzsN8wSKIsI0F1M') throw new Error('Unexpected Vercel target');
await mkdir(path.join(stage, '.vercel'), { recursive: true });
await writeFile(path.join(stage, '.vercel/project.json'), JSON.stringify({projectId: project.projectId, orgId: project.orgId, projectName:'ignou'}));
await writeFile(path.join(stage, 'package.json'), JSON.stringify({private:true, scripts:{build:'node scripts/build-site.mjs'}}));
await writeFile(path.join(root, 'release/vercel-staging.json'), JSON.stringify({directory:stage, release:release.id}, null, 2));
console.log(`Prepared ${(bytes / 1e6).toFixed(1)} MB for dishan33/ignou. Official source PDFs are served from Vercel Blob.`);
console.log(`Staging directory: ${stage}`);
