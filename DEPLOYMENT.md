# Build and publishing

## Hosting target

On 17 October 2026 the user asked to resume Vercel deployment, superseding the earlier Convex-only hosting instruction. The existing target is `dishan33/ignou` (`prj_SyvQljk3EMMuQAhbk2WR8SARC0b3`), team `team_tOzaZ10ANtzsN8wSKIsI0F1M`, linked to `Dishan33/atbs`. Its production alias is https://ignou-seven.vercel.app/.

The connector could list projects but returned an access error on project inspection. The authenticated Vercel CLI successfully inspected the intended project. Current source is the local `coursework-completion` working tree based on `0a4b0b6`, including uncommitted coursework changes; do not describe this release as that unchanged commit.

## Local build and checks

```sh
python3 scripts/build_assignment_guides.py
python3 scripts/check_coursework.py
npm run release
python3 -m http.server 8766 --bind 127.0.0.1 --directory dist
```

The source checker needs Python with `pypdf`. The ordinary Node build packages already-generated content and checks local links against its public allowlist. `npm run release` produces `release/ignou-coursework.zip` and its SHA-256 checksum. Public output contains 116 HTML pages, 150 PDFs, 20 assignment guides and 161 prescribed-unit links. Account saving is unavailable.

## Vercel publishing

Vercel Hobby limits CLI source uploads to 100 MB. The complete output is about 216 MB, largely unchanged official books. `scripts/prepare-vercel.mjs` copies only public release files and the two cloud build scripts into a release-specific temporary folder outside cloud-synced Documents, omitting six large PDFs. The cloud build downloads those six originals from their recorded eGyanKosh URLs and verifies exact size and SHA-256 before packaging. A failed or changed source stops the build. The university server currently omits an intermediate TLS certificate. The download script supplies the public GlobalSign RSA OV SSL CA 2018 certificate after verifying its signature against Node’s existing trusted roots and its validity dates; hostname and certificate checks remain enabled. Published pages retain their local PDF URLs and page anchors; readers do not depend on the university server after a successful build.

```sh
npm run deploy
```

The deploy script builds locally, prepares an allowlisted temporary upload, verifies the linked project, stages a production build without changing public aliases, downloads its `release.json` through the authenticated CLI, and checks its content fingerprint and counts. Only a match is promoted to the existing public address. Errors stop promotion. `release/vercel-staging.json` records the temporary path and `release/deployment.json` records the verified deployment after promotion.

Do not publish from an unidentified CLI default or upload the entire workspace. The staging folder contains no `.env` file, private memory, inactive integrations, extraction files or Git history. It is outside cloud-synced Documents because that folder restored duplicate generated files during an earlier preparation attempt. Use `npm run deploy` again to rebuild and recheck a future release; it does not commit or push source code.

The Git connection still targets `main`; a future push there may deploy through Vercel. This turn's CLI release does not itself commit or push the coursework changes. Keep Git and deployed-source status explicit.

## Verification and limits

Browser checks cover course/session filtering, correct guide selection, unusual question numbering, unit navigation and a 390-pixel layout. Static checks cover booklet hashes, all 360 question entries, section marks and source-page bounds, and packaged links. In-app PDF rendering has previously been blank despite valid HTTP responses and separately rendered source PDFs; do not claim that viewer was verified. Clinical/Counselling content and full historical answer review remain outside the completed coverage; see `coursework/COURSEWORK_AUDIT.md`.

Deployment outcome is recorded in the latest dated entry in `memory.md` after verification.
