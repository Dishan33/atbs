# IGNOU MAPC Study Library

**Live site:** [igknow.com](https://igknow.com) — free IGNOU psychology study notes, flashcards, revision sheets and past-paper analysis (MAPC and BA Psychology / BAPCH). Independent study aid, not affiliated with IGNOU.

A browser-based study library for MPC-001 through MPC-006, the MPCE-031/032/033 Industrial and Organisational Psychology theory courses, and the MPCE-046 Applied Positive Psychology elective. Ten course dashboards follow the MPC-003 layout. The source catalogue contains 41 prescribed blocks and 161 unit links.

Start with `coursework.html`. See [the content audit](coursework/COURSEWORK_AUDIT.md) for coverage and remaining academic checks. This is a study aid, not evidence that degree requirements have been completed.

## Available study material

- Shared study desk, mind map, flashcards, themes, printable sheets, paper analysis and answer routes.
- All 48 Industrial & Organisational theory units, including the restored MPCE-031 Block 4, with 96 explain/apply flashcards.
- Thirty-six original June 2025 question-specific answer plans across MPCE-031/032/033. These are revision plans rather than full-length model answers.
- Source-linked unit frameworks and selected December 2023 / June 2025 paper maps for MPC-001/002 and MPCE-031/032/033.
- Statistics question evidence (`statistics-evidence.html`) and ten original worked exercises (`statistics-worked.html`).
- Assignment preparation (`assignments.html`): 20 course/session guides with 360 original planning prompts, suggested prescribed reading and a blank printable plan. These are outlines, not full assignment answers.
- Practical, internship and project preparation (`practical-work.html`).
- MPCE-046: all five official 2022 block PDFs (17 units), 17 original unit frameworks, 34 explanation/application flashcards, five revision sheets, June/December 2025 paper maps and 12 December 2025 answer plans. Its three-hour, 100-mark paper pattern is recorded separately from the 50-mark theory papers. The old `positive-psychology.html` address opens its full dashboard.

## Build and preview

With Node.js and Python 3 available:

```sh
npm run build
python3 -m http.server 8766 --bind 127.0.0.1 --directory dist
```

Open [the local coursework map](http://127.0.0.1:8766/coursework.html). The build checks local release links and writes the public files to `dist/`. `npm run release` additionally produces a checked ZIP in `release/`.

## Accounts and publishing

Canonical site address: https://igknow.com/. The older Vercel addresses are hosting aliases and are not the canonical URLs. The site includes optional Google sign-in (Supabase Auth, Google provider only) for syncing study progress across devices; see [the privacy policy](privacy.html).

To verify the site in Google Search Console, set `googleSiteVerification` in the `site` object in `data/programmes.json`, or set the `GOOGLE_SITE_VERIFICATION` environment variable while building. The build emits the verification meta tag on the home page only when the value is non-empty. Leave it empty when no verification token is available.

`vercel.json` builds only the public release. Six large official books are fetched from eGyanKosh during the cloud build and checked against the reviewed SHA-256 hashes. `scripts/prepare-vercel.mjs` prepares a smaller upload from the public file allowlist, excluding private notes and credentials. `npm run deploy` stages the build, verifies its remote fingerprint, then promotes the exact matching release. See [DEPLOYMENT.md](DEPLOYMENT.md) for details and the current outcome.

## Editing

- `data/programmes.json` is the programme/course registry. It drives the home page course list, the dashboard course switcher, the build's course-folder allowlist and the course metadata used by the generators. After editing it, run `node scripts/build-registry.mjs`. See [docs/ADDING_A_PROGRAMME.md](docs/ADDING_A_PROGRAMME.md).
- `scripts/build_course_pages.py` generates nine course pages (at the existing dashboard URLs), unit pages for all ten courses (`<course folder>/units/block-<b>-unit-<n>.html`) and `docs/COURSE_GAPS.md`. MPC-003 keeps its hand-authored dashboard. `scripts/build_dashboards.py` (legacy tabbed shells) is superseded.
- `data/upcoming-tee.json` lists upcoming term-end exam dates (with their source) for courses the site covers. The landing page and hubs carry a placeholder; `scripts/build-site.mjs` renders the "Upcoming TEE exams" strip at build time, hides dates before the build date (Asia/Calcutta; override with `IGK_BUILD_DATE=YYYY-MM-DD` to test) and drops the strip when none remain. After changing which courses are listed, run `node scripts/build-registry.mjs`.
- Page titles, descriptions and JSON-LD are set at build time by `scripts/seo.mjs` (`TITLES`); the hub "Previous year question papers by course" lists and the WhatsApp share links come from `scripts/discovery.mjs`. `sitemap.xml` `<lastmod>` uses each page's last git commit date in full clones and `data/sitemap-lastmod.json` on shallow/no-git builds (such as Vercel); update the manifest locally with `node scripts/sitemap-lastmod.mjs` (verify with `--check`).
- `course-dashboard.css`, `course-dashboard.js`, `course-panel.css` and `flashcard-format.js` provide the shared presentation and controls.
- `coursework/*.json` contains authored notes, paper mappings and revision-sheet content.
- `scripts/build_coursework.py` regenerates the catalogue and new sheets; `scripts/check_coursework.py` checks source PDF pages and local links. These require Python with `pypdf`.
- `scripts/build_assignment_guides.py` renders 20 guides from `coursework/assignment-prompts.txt`; it preserves unusual printed numbering and binds each guide to the reviewed booklet hash.
- `scripts/build_statistics_audit.py` generates the Statistics question evidence from the reviewed ledger.
- `scripts/build_worked_statistics.py` checks arithmetic and regenerates the worked exercises using Python's standard library.

Filters and card positions reset when a page reloads; selected paper sessions stay in the URL. No page marks coursework complete or submits an assignment. Clinical and Counselling specialisation materials are not included in this ten-course catalogue.

The practical guide includes the official MPCL-007 and MPCE-034 July 2022 handbooks and MPCE-035 November 2018 internship handbook, with links to the relevant PDF pages. Confirm which editions and requirements apply to your registration.

This is a shared MAPC library, not a personal registration tracker. The assignment browser contains 20 checked English booklets across 2025–26 and 2026–27 for the ten covered courses. Course and session filters can be shared through the page URL; they do not choose a learner’s registration. Project and elective preparation remain separate options.
