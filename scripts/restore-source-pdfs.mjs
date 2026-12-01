// Retired from the cloud/site build: the six large official books now live on
// Vercel Blob (see data/pdf-blob-map.json). This script remains for local recovery.
// Published PDFs remain byte-for-byte originals.
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { createHash, X509Certificate } from 'node:crypto';
import { rootCertificates } from 'node:tls';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const io = JSON.parse(await readFile(path.join(root, 'coursework/io-source-review.json')));
const positive = JSON.parse(await readFile(path.join(root, 'coursework/positive-sources.json')));
const documents = [io, ...positive.documents];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const megabytes = bytes => `${(bytes / 1e6).toFixed(1)} MB`;

// Download policy. eGyanKosh can be slow and drops connections, so be patient
// and retry, but never relax the size, checksum, host or certificate checks.
const MAX_ATTEMPTS = 5;
const BACKOFF_MS = [5_000, 15_000, 30_000, 60_000];
// Files at or above this size are fetched one at a time; smaller ones in pairs.
const LARGE_FILE_BYTES = 25e6;
const SMALL_FILE_CONCURRENCY = 2;
// Overall deadline: 3 minutes plus 10 s per MB (assumes a ~100 KB/s worst case).
// A 96 MB scan therefore gets about 19 minutes; the minimum is 5 minutes.
const deadlineFor = bytes => Math.max(5 * 60_000, 3 * 60_000 + Math.ceil(bytes / 1e6) * 10_000);
// Abort early (and retry) if no bytes arrive for this long.
const IDLE_TIMEOUT_MS = 120_000;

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

// Turn any error (including AggregateError from dual-stack connects, whose
// message is empty) into a readable one-line description.
function describe(error) {
  if (!error) return 'unknown error';
  if (typeof error !== 'object') return String(error);
  const parts = [];
  if (error.name && error.name !== 'Error') parts.push(error.name);
  if (error.code) parts.push(error.code);
  if (error.message) parts.push(error.message);
  if (Array.isArray(error.errors) && error.errors.length) parts.push(`[${error.errors.map(describe).join('; ')}]`);
  if (error.cause) parts.push(`(cause: ${describe(error.cause)})`);
  return parts.join(': ') || String(error) || 'unknown error';
}

function download(document) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const deadline = deadlineFor(document.bytes);
    let settled = false;
    let total = 0;
    let idleTimer;
    let request;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadlineTimer);
      clearTimeout(idleTimer);
      if (error) {
        request?.destroy();
        reject(error);
      } else resolve(value);
    };
    const progress = () => `${megabytes(total)} of ${megabytes(document.bytes)} after ${Math.round((Date.now() - started) / 1000)} s`;
    const deadlineTimer = setTimeout(() => finish(new Error(`timed out after ${Math.round(deadline / 1000)} s (${progress()})`)), deadline);
    const resetIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => finish(new Error(`no data for ${IDLE_TIMEOUT_MS / 1000} s (${progress()})`)), IDLE_TIMEOUT_MS);
    };
    resetIdle();
    request = https.get(document.download, { ca: [...rootCertificates, issuerPem] }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        finish(new Error(`HTTP ${response.statusCode} ${response.statusMessage || ''}`.trim()));
        return;
      }
      const chunks = [];
      response.on('data', chunk => {
        resetIdle();
        total += chunk.length;
        if (total > document.bytes) finish(new Error(`source exceeds reviewed size (${progress()})`));
        else chunks.push(chunk);
      });
      response.on('error', error => finish(new Error(`response failed: ${describe(error)} (${progress()})`)));
      response.on('aborted', () => finish(new Error(`connection closed by server (${progress()})`)));
      response.on('end', () => {
        if (!response.complete) finish(new Error(`incomplete response (${progress()})`));
        else finish(null, Buffer.concat(chunks));
      });
    });
    request.on('error', error => finish(new Error(`request failed: ${describe(error)} (${progress()})`)));
  });
}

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
  if (new URL(document.download).hostname !== 'egyankosh.ac.in') throw new Error(`Unexpected source host for ${document.path}: ${document.download}`);
  let bytes;
  for (let attempt = 1; ; attempt++) {
    try {
      console.log(`Downloading ${document.path} (${megabytes(document.bytes)}, attempt ${attempt}/${MAX_ATTEMPTS}, deadline ${Math.round(deadlineFor(document.bytes) / 60_000)} min)`);
      bytes = await download(document);
      if (bytes.length !== document.bytes) throw new Error(`size mismatch: got ${bytes.length} bytes, reviewed copy is ${document.bytes}`);
      const actual = digest(bytes);
      if (actual !== document.sha256) throw new Error(`checksum mismatch: got sha256 ${actual}, reviewed copy is ${document.sha256}`);
      break;
    } catch (error) {
      const reason = describe(error);
      if (attempt >= MAX_ATTEMPTS) throw new Error(`Cannot restore ${document.path} after ${MAX_ATTEMPTS} attempts. Last error: ${reason}`);
      const wait = BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)];
      console.warn(`Retrying ${document.path} in ${wait / 1000} s (attempt ${attempt}/${MAX_ATTEMPTS} failed: ${reason})`);
      bytes = undefined;
      await sleep(wait);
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

// Small files run in pairs; large scans run alone so they get the full
// connection and memory stays bounded. Every document is attempted before the
// build fails, so one log shows all missing books.
const failures = [];
const record = (document, result) => {
  if (result.status === 'rejected') failures.push({ document, reason: describe(result.reason) });
};
const small = documents.filter(document => document.bytes < LARGE_FILE_BYTES);
const large = documents.filter(document => document.bytes >= LARGE_FILE_BYTES).sort((a, b) => a.bytes - b.bytes);
for (let index = 0; index < small.length; index += SMALL_FILE_CONCURRENCY) {
  const batch = small.slice(index, index + SMALL_FILE_CONCURRENCY);
  const results = await Promise.allSettled(batch.map(restore));
  results.forEach((result, i) => record(batch[i], result));
}
for (const document of large) record(document, (await Promise.allSettled([restore(document)]))[0]);

if (failures.length) {
  console.error(`\nERROR: ${failures.length} official source PDF(s) could not be restored and verified. The build is stopped so the site is not published without them:`);
  for (const { document, reason } of failures) console.error(`  - ${document.path}\n    from ${document.download}\n    ${reason}`);
  console.error('Retry the deployment later; eGyanKosh may be temporarily slow or unavailable.');
  process.exit(1);
}
console.log(`All ${documents.length} official source PDFs verified.`);
