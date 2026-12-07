# Adding a programme or course

`data/programmes.json` is the single source of truth for programmes (MAPC, BAPCH, MAEG) and their courses. Structure-only programmes (BAPCH, MAEG) keep their course list in a separate structure file that the registry points to (see [Structure-only programmes](#structure-only-programmes-bapch-maeg)). These all read it:

| Consumer | What it takes from the registry |
| --- | --- |
| `scripts/build-registry.mjs` | Writes the generated block in `index.html` (page title, eyebrow, heading, intro, links, course groups and cards) and the course list in `course-nav.js` (the dashboard course switcher). `--check` fails if either is stale. |
| `scripts/build-site.mjs` | Gets the release allowlist of course folders (canonical + legacy aliases). Refuses to build if the generated regions are stale, a registered folder is missing, or a course-like top-level folder (`ABC 123…`) is not registered. |
| `scripts/build_coursework.py` | Gets courses with prescribed blocks: code, title, year, folder, dashboard, block PDF location/pattern, unit numbers per block, revision-sheet source and existing resource pages. It writes `coursework-data.js`. |
| `scripts/build_course_pages.py` | Reads the registry plus `coursework-data.js` and `coursework/assignment-*.json`. Writes the **course page** at each `dashboard` path (when `dashboardGenerated`), **unit pages** at `<folder>/units/block-<b>-unit-<n>.html`, and the gap report `docs/COURSE_GAPS.md`. Uses `dashboardCopy.intro`, `dashboardExtras` (linked as study tools) and `resources`. Old `?view=` dashboard deep links are forwarded to the matching tool. Quality bar: `docs/CONTENT_CHECKLIST.md`. |
| `scripts/build_dashboards.py` | **Superseded** by `build_course_pages.py`. Running it restores the legacy tabbed dashboard shells at the same paths. Don't run both: whichever runs last wins. |
| `scripts/check_coursework.py` | Checks that registry order matches the catalogue, unit counts match `blocks.units`, every registered path/folder exists, and each stated credit value appears on its cited PDF page. |
| `scripts/programme-pages.mjs` | Expands structure-only programmes from their structure file and renders their hub page and one course page per course. Imported by `build-registry.mjs` (the pages are part of its generated outputs and of `--check`) and by `seo.mjs` (titles, descriptions, JSON-LD). |
| `scripts/check-programmes.mjs` | Checks the generated BAPCH/MAEG pages against the structure files: course, block and unit counts and order, titles, checklist rows, and that every egyankosh.ac.in / ignou.ac.in URL comes from the structure file or `docs/programmes/*.md`. Run `node scripts/check-programmes.mjs dist` to check the build too. |
| `scripts/prepare-vercel.mjs` | Copies the registry and its renderer (including `programme-pages.mjs` and the structure files) into the Vercel upload so the cloud build can run. |

## Content rules

- Do not make up credits, dates, titles, PYQs or sources. `credits` is only allowed with a `creditsSource` (`path` to an official PDF in this repo + `page`). The checker looks for "`N` credits" on that page. If a value isn't stated in an official source in the repo, **leave the field out**.
- Programme `keyDates` are not modelled yet because no verified dates are in the repo. Add them only with a source.
- `page.headingHtml`, `page.introHtml`, `page.linksHtml[]` and `dashboardCopy.headingHtml` are trusted HTML, inserted as written. Every other string is escaped.

## Schema (v1)

Programme: `code`, `slug`, `title` (+ `titleSource`), `school`, `officialUrl`, `homePage`, `navLabel`, `page{title, eyebrow, headingHtml, introHtml, linksHtml[]}`, `groups[{id, label, ariaLabel}]`, `courses[]`.

Course:

| Field | Notes |
| --- | --- |
| `code`, `slug`, `title` | Required. `title` is the catalogue/dashboard title. Codes and slugs must be unique across all programmes. |
| `shortTitle`, `cardTitle`, `badge` | Course switcher label, home card heading, and an optional suffix after the code on the card (`Elective`, `Project route`). |
| `landingTitle` | Short course name in the landing page's "Pick your course" list (MAPC study desks; falls back to `shortTitle`). |
| `year`, `group`, `type` | `group` must be a programme group id. `type` is one of `core`, `specialisation`, `elective`, `practical`, `internship` or `project`. |
| `specialisation` | Optional label. |
| `dashboard` **or** `href` | Exactly one. A `dashboard` must sit inside `folder`. `href` is for courses without a dashboard (e.g. `practical-work.html#mpcl007`). |
| `folder`, `legacyFolders[]` | Top-level folders published with the site. |
| `dashboardGenerated`, `dashboardCopy{headingHtml,intro}`, `dashboardExtras[{mode,label,src}]` | Inputs for `build_dashboards.py`. |
| `blocks{dir, pattern, units[[first,last],…]}` | Prescribed block PDFs, sorted by glob. Each block must contain exactly those unit numbers. Only courses with `blocks` enter the coursework catalogue. |
| `revisionSheets.kind` | `legacy` (existing pages: `dir` + `filename` with `{}` = block number), `authored` (from `coursework/sheets.json`) or `fromNotes` (generated from unit notes). |
| `resources` | `flashcards`, `themes`, `analysis`, `answers` (existing pages surfaced in the catalogue), `handbook`, `guide`. |
| `credits`, `creditsSource{path,page,note}` | Only when an official source states the value. |
| `home{description, cta, progressKey?}` | Home card text. `progressKey` turns on the local progress bar (`study-progress.js` keys `m001`…). |

## Steps: add a course to an existing programme

1. Add the content folder, e.g. `MPC 007 - Something/`, with its unmodified official `Blocks (PDFs)/`.
2. Add a course object to the programme's `courses` array, in the order it should appear.
3. If it has blocks, add notes for it to `coursework/*.json` as needed. Notes are optional: without them, units use their PDF titles.
4. Regenerate and check:

   ```sh
   node scripts/build-registry.mjs
   python3 scripts/build_coursework.py      # needs pypdf
   python3 scripts/build_course_pages.py    # course + unit pages, docs/COURSE_GAPS.md
   python3 scripts/check_coursework.py
   node scripts/build-site.mjs
   ```

   (`npm run generate` runs the first four.) Then read `docs/COURSE_GAPS.md` and check the course against `docs/CONTENT_CHECKLIST.md`.

## Steps: add a new programme

1. Add content folders as above. Folder names must be unique across the registry.
2. Append a programme object to `programmes` with its own `groups` and `courses`. Set `homePage` to the programme's landing page.
3. Give it a `folder` (the public path, e.g. `ba-psychology`; independent of the programme `code`/`slug`, which stay data identifiers) and a `homePage` inside that folder (`ba-psychology/index.html`). Hub pages are rendered with `renderHomeRegion(programme, registry)` and get the programme picker (its MAPC entry links to the site root `/`). `index.html` stays MAPC's home page and is rendered without the picker; MAPC pages reach the other programmes through the header "Courses" menu and the footer links.
4. `coursework.html`, `assignments.html`, `practical-work.html` and `coursework.js` cover MAPC only and now say so. On BAPCH/MEG pages the header hides those three links.
5. Run the commands above.

## Legacy folder aliases: decision record (milestone 1)

Three folders hold course material under names that differ from the canonical `CODE NNN - Title` folder:

| Course | Canonical folder | Legacy folder | What only the legacy folder holds |
| --- | --- | --- | --- |
| MPC-001 | `MPC 001 - Cognitive Psychology` | `MPC 001` | All four official block PDFs, the original cheat sheets (HTML + PDF) and the original flashcards/themes pages |
| MPC-002 | `MPC 002 - Life Span Psychology` | `Second Exam` | All four official block PDFs, the original cheat sheets and flashcards/themes pages |
| MPC-006 | `MPC 006 - Statistics in Psychology` | `MPC 006 - Statistics` | 16 per-unit PDFs, linked from `MPC006_Unit_Index.html`. Its four whole-block PDFs are byte-identical copies of the canonical ones. |

**Decision: not collapsed.** They are registered as `legacyFolders`, so they publish exactly as before. Reasons:

- They are referenced widely. Before this change there were about 139 references in 12 files, including 48 in the generated `coursework-data.js` (unit `#page=` anchors that `check_coursework.py` verifies), 72 in four generated assignment guides, the block library pages and the dashboards' prescribed-reading links. The legacy pages also use relative links to each other.
- Moving them would change public URLs of official PDFs and cheat sheets that learners may have bookmarked or shared. `cleanUrls` is false, so every moved file would need its own `vercel.json` redirect (48 files).
- Collapsing would mean moving official PDFs (allowed: moving doesn't re-encode them). It would also mean regenerating the catalogue and assignment guides. The installed `pypdf` version already changes some extracted unit titles (see open questions), so that regeneration is not purely mechanical. The working tree is in iCloud-synced Documents, which restored duplicate files during an earlier move.
- The benefit is cosmetic. Visitors never see folder names, only URLs.

If you collapse them later, do it in a dedicated change: move with `git mv`, add one `redirects` entry per moved file in `vercel.json`, regenerate the catalogue, dashboards and assignment guides, update `legacyFolders`/`blocks.dir`/`revisionSheets.dir`, and check every old URL against a preview deployment.

## Open questions / not yet available

- Theory-course credits (MPC-001…006, MPCE-031/032/033/046) are not stated in any official PDF in the repo, so they are omitted. Credits for MPCL-007 (8), MPCE-034 (6) and MPCE-035 (8) come from the handbook editions in `coursework/handbooks/`. Editions may differ from current requirements.
- MPCE-036's title is recorded as "Project" from site usage. Its handbook is only linked externally, so no credits are recorded.
- Programme key dates: not available.
- With `pypdf` 7.2, `build_coursework.py` extracts cleaner unit titles for about 10 units (e.g. "PA VLOV" becomes "PAVLOV"). The committed `coursework-data.js` keeps the earlier extraction. Regenerating it will change those titles. That is a content-visible change for a separate review.

## Structure-only programmes (BAPCH, MAEG)

BAPCH and MAEG have no block PDFs, catalogue entries or unit pages in the repo. Their course facts live in one place each:

- `data/programmes/bapch-structure.json`, `data/programmes/meg-structure.json`: the researched official structure (codes, titles, semester/year, credits, compulsory flag, blocks, BAPCH units, eGyanKosh URLs). Research notes, sources and cautions: `docs/programmes/BAPCH.md`, `docs/programmes/MEG.md`. Change facts there, with a source, never in the generated pages.
- `data/programmes.json` holds only programme-level data for them: `folder`, `homePage`, `structure` (path to the file above), `shortName` (picker/menu label), `sources` (id → `label`, `short`, `url`), `creditsSource` (a source id), `hoursPerCredit` + `hoursSources` (+ optional `hoursSourceNote`, e.g. a section number, printed after the citation), `evaluationNote` (BAPCH only), `courseSources`, `courseSourceNote`, `page` (eyebrow, heading, intro, links, plus `metaTitle`/`metaDescription`), `facts[]` (label, value, source ids, optional `sourceNote`), `structureNote`, `status` (now/later lists, dated disclaimer), `sourceRow`, `groups` (`semester-N` or `year-N`) and an empty `courses` array. Every fact shown on a hub cites a source id.

`loadRegistry()` expands each structure file into registry courses marked `structureOnly: true`, with `href` = `<folder>/<code>.html`, `credits` + `creditsSource.url`, and `semester` (BAPCH) or `year` (MAEG). Validation allows `semester` instead of `year`, accepts a URL `creditsSource` only for structure-only courses, and forbids `blocks`/`dashboard`/`folder` on them. They have no `dashboard`, so they stay out of `course-nav.js`, `IGNOU_COURSES`, the coursework catalogue, `check_coursework.py` and `docs/COURSE_GAPS.md` (which covers catalogued courses only).

Outputs (all from `node scripts/build-registry.mjs`, all covered by `--check`):

- `<folder>/index.html`: hub. Canonical URL is the folder (`https://igknow.com/ba-psychology/`; course pages `https://igknow.com/ba-psychology/bpcc-101.html`, `https://igknow.com/ma-english/meg-01.html`); `seo.mjs` `urlFor()`, the sitemap, `audit-seo.mjs` and the build's link check treat `folder/` as `folder/index.html`.
- `<folder>/<code>.html`: course page: facts, blocks (BAPCH: units in order, linked to eGyanKosh; practical blocks without units are labelled as practical blocks; MAEG: guide block titles as published, including MEG-04 "Block 3a" and MEG-19's two "Block 7"), study hours (credits × `hoursPerCredit`), a block checklist saved only in `localStorage` (`ignou-block-checklist-v1`, no account sync) with a print button, a "Coming soon" panel and official sources. Titles are tidied for display only (whitespace, leading "Block-N"/"Unit-N", first-letter case); wording and spelling stay as published.
- `course-registry.js` also defines `window.IGNOU_PROGRAMMES` for the header's programme/course menu in `common-chrome.js`.

To add notes or tools to one of these courses later, it has to become a catalogued course (folder with official block PDFs, `blocks`, `dashboard`), or the page renderer has to learn to link the new material. Don't add placeholder content.

