// Large official books are fetched during the cloud build to keep CLI uploads
// within the Hobby source-upload limit. Published PDFs remain byte-for-byte originals.
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { createHash, X509Certificate } from 'node:crypto';
import { rootCertificates } from 'node:tls';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const io = JSON.parse(await readFile(path.join(root, 'coursework/io-source-review.json')));
const positive = JSON.parse(await readFile(path.join(root, 'coursework/positive-sources.json')));
const documents = [io, ...positive.documents];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
// eGyanKosh currently omits this intermediate from its TLS chain. The public
// issuer was downloaded from https://secure.globalsign.com/cacert/gsrsaovsslca2018.crt.
// Validate its signature against an existing trusted root before supplying it
// to this host's request. Certificate/hostname verification remains enabled.
const issuerPem = await readFile(path.join(root, 'scripts/certificates/globalsign-rsa-ov-2018.pem'), 'utf8');
const issuer = new X509Certificate(issuerPem);
if (!rootCertificates.some(pem => {
  const trusted = new X509Certificate(pem);
  return issuer.issuer === trusted.subject && issuer.verify(trusted.publicKey);
}) || Date.now() < Date.parse(issuer.validFrom) || Date.now() > Date.parse(issuer.validTo)) throw new Error('Source certificate chain is not trusted or has expired');
function download(document) {
  return new Promise((resolve, reject) => {
    const request = https.get(document.download, { ca: [...rootCertificates, issuerPem], signal: AbortSignal.timeout(240_000) }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`HTTP ${response.statusCode}`));
        return;
      }
      const chunks = [];
      let total = 0;
      response.on('data', chunk => {
        total += chunk.length;
        if (total > document.bytes) response.destroy(new Error('Source exceeds reviewed size'));
        else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => resolve(Buffer.concat(chunks)));
    });
    request.on('error', reject);
  });
}
// Two concurrent downloads keep memory/network use bounded for the 101 MB scan.
async function restore(document) {
  const destination = path.join(root, document.path);
  try {
    const existing = await readFile(destination);
    if (digest(existing) !== document.sha256) throw new Error(`Source checksum mismatch: ${document.path}`);
    console.log(`Verified ${document.path}`);
    return;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (new URL(document.download).hostname !== 'egyankosh.ac.in') throw new Error('Unexpected source host');
  let bytes;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      bytes = await download(document);
      if (bytes.length !== document.bytes || digest(bytes) !== document.sha256) throw new Error('Downloaded source does not match reviewed copy');
      break;
    } catch (error) {
      if (attempt === 2) throw new Error(`Cannot restore ${document.path}: ${error.message}`);
      console.warn(`Retrying ${document.path}: ${error.message}`);
    }
  }
  await mkdir(path.dirname(destination), { recursive: true });
  const temporary = `${destination}.download`;
  try {
    await writeFile(temporary, bytes);
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log(`Restored and verified ${document.path}`);
}
for (let index = 0; index < documents.length; index += 2) {
  const results = await Promise.allSettled(documents.slice(index, index + 2).map(restore));
  for (const result of results) if (result.status === 'rejected') throw result.reason;
}
