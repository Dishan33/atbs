# Adding a programme or course

`data/programmes.json` is the single source of truth for programmes (MAPC today) and their courses. These all read it:

| Consumer | What it takes from the registry |
| --- | --- |
| `scripts/build-registry.mjs` | Writes the generated block in `index.html` (page title, eyebrow, heading, intro, links, course groups and cards) and the course list in `course-nav.js` (the dashboard course switcher). `--check` fails if either is stale. |
| `scripts/build-site.mjs` | Gets the release allowlist of course folders (canonical + legacy aliases). Refuses to build if the generated regions are stale, a registered folder is missing, or a course-like top-level folder (`ABC 123…`) is not registered. |
| `scripts/build_coursework.py` | Gets courses with prescribed blocks: code, title, year, folder, dashboard, block PDF location/pattern, unit numbers per block, revision-sheet source and existing resource pages. It writes `coursework-data.js`. |
| `scripts/build_course_pages.py` | Reads the registry plus `coursework-data.js` and `coursework/assignment-*.json`. Writes the **course page** at each `dashboard` path (when `dashboardGenerated`), **unit pages** at `<folder>/units/block-<b>-unit-<n>.html`, and the gap report `docs/COURSE_GAPS.md`. Uses `dashboardCopy.intro`, `dashboardExtras` (linked as study tools) and `resources`. Old `?view=` dashboard deep links are forwarded to the matching tool. Quality bar: `docs/CONTENT_CHECKLIST.md`. |
| `scripts/build_dashboards.py` | **Superseded** by `build_course_pages.py`. Running it restores the legacy tabbed dashboard shells at the same paths. Don't run both: whichever runs last wins. |
| `scripts/check_coursework.py` | Checks that registry order matches the catalogue, unit counts match `blocks.units`, every registered path/folder exists, and each stated credit value appears on its cited PDF page. |
| `scripts/prepare-vercel.mjs` | Copies the registry and its renderer into the Vercel upload so the cloud build can run. |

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
3. Current limitation: `build-registry.mjs` only renders `index.html`, for the programme whose `homePage` is `index.html`. A second programme needs its own landing page (or a programme picker on `index.html`). That is planned milestone work. Generate the page with the same `renderHomeRegion(programme)` function and add it to `GENERATED` and the `build-site.mjs` asset list. `course-nav.js` already handles several programmes: each dashboard's switcher lists only its own programme's courses and links to that programme's `homePage`.
4. `coursework.html`, `assignments.html`, `practical-work.html` and `coursework.js` still contain MAPC-specific copy. Generalise them when the second programme lands.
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
