// Stage the exact checked release, verify the remote fingerprint, then promote it.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stage = JSON.parse(await readFile(path.join(root, 'release/vercel-staging.json')));
const expected = JSON.parse(await readFile(path.join(root, 'dist/release.json')));
if (stage.release !== expected.id) throw new Error('Rebuild and prepare the deployment first');
const link = JSON.parse(await readFile(path.join(stage.directory, '.vercel/project.json')));
if (link.projectId !== 'prj_SyvQljk3EMMuQAhbk2WR8SARC0b3' || link.orgId !== 'team_tOzaZ10ANtzsN8wSKIsI0F1M') throw new Error('Wrong deployment project');
function vercel(args, capture = false) {
  return execFileSync('npx', ['--yes', 'vercel@64.5.0', '--cwd', stage.directory, '--scope', link.orgId, ...args], {
    cwd: root, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit', maxBuffer: 4 * 1024 * 1024,
  });
}
vercel(['project', 'inspect', '--non-interactive']);
const output = vercel(['deploy', '--prod', '--skip-domain', '--yes'], true);
const url = output.split(/\r?\n/).map(line => line.trim()).find(line => /^https:\/\/ignou-[a-z0-9-]+\.vercel\.app$/.test(line));
if (!url) throw new Error('Could not identify the staged deployment URL; no promotion performed');
console.log(`Checking staged production build: ${url}`);
const remoteFile = path.join(stage.directory, 'remote-release.json');
vercel(['curl', '/release.json', '--deployment', url, '--', '--fail', '--silent', '--show-error', '--output', remoteFile]);
const actual = JSON.parse(await readFile(remoteFile));
for (const key of ['id', 'files', 'htmlPages', 'pdfFiles', 'bytes']) {
  if (actual[key] !== expected[key]) throw new Error(`Remote release mismatch (${key}); no promotion performed`);
}
console.log(`Verified release ${actual.id}: ${actual.htmlPages} pages and ${actual.pdfFiles} PDFs.`);
vercel(['promote', url, '--yes']);
await writeFile(path.join(root, 'release/deployment.json'), JSON.stringify({
  release: actual.id, deployment: url, production: 'https://ignou-seven.vercel.app', project: link.projectId,
  verifiedAt: new Date().toISOString(), source: 'Local working tree; not a new Git commit',
}, null, 2) + '\n');
console.log('Promoted checked release to https://ignou-seven.vercel.app');
