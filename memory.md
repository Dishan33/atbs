## Milestone L4: polish — 30 November 2026 (worktree branch `lane/polish`), not committed

- Summary paragraphs: `extract_unit_sections.py` `parse_paragraphs(body, layout_breaks=True)` (summaries only; questions/glossary parsing unchanged). It adds layout breaks on top of the L2 rules: a sentence-ending line shorter than 85% of the section's median line width followed by a capital, or a 2–12 column first-line indent. Blanks at a page turn are only the removed page number, so page turns keep the old rule. Text is unchanged (joined text identical for all 161 units). 45 units gained breaks and none lost any. Paragraphs over 2,000 characters went from 18 to 3. The rest are single printed paragraphs, e.g. MPC-003 B2U3 lines at 70–75 of about 79 columns.
- Gaps: 103 → 102. When the gate drops a whole section, the extractor now writes one gap with the real reason ("found but dropped by the verification gate …"), not "No … found" plus a partial. Reasons say when the PDF text around the passage holds a data table (≥3 numeric rows). This was MPC-006 B2U1's summary and its 8 statistics questions. COURSE_GAPS groups whole-section gaps by their recorded reason. "IGNOU questions" is now split into two rows: "unit end questions (units)" (MPCE-033 15/16) and "self-assessment boxes (units; boxes)".
- Unit pages, `#ignou-questions`: h2 "IGNOU questions". Below it, h3 "Self-assessment questions" lists the boxes in `.ct-check` (light left rule, label "In-text check N" only when there are several boxes; the data has no section numbers). They share one source line, "PDF pp. 41, 48", with each page linked (`pdf_sources`). After that comes h3 "Unit end questions" with its own source. Answers stay in `<details>`. CSS is in the L4 block of `course-template.css`, and `CSS_VERSION` is now 4.
- Continue card (`common-chrome.js`): `pageTitle()` strips " | <og:site_name>" when the title is stored and when it is shown, so titles stored before this change display cleanly too.

## Milestone L2: IGNOU unit end sections — 30 November 2026 (worktree branch `lane/unit-extras`), not committed

- `scripts/extract_unit_sections.py` (pypdf, run with `/tmp/atbs-venv/bin/python`, about 45 s) writes `data/unit-sections.json`: `{course: {block: {unit: {summary, keywords, questions, selfAssessment}}}, gaps}`. It finds units the same way as `extract_objectives.py` and imports its helpers. It reads pypdf **layout mode**, which keeps margin running heads, glossary term/definition columns and paragraph breaks apart. Heads are removed by margin position, and then a second pass removes fragments seen at least twice in the block plus `page_texts` heads. Box headers ("Self Assessment Questions") are excluded from the head list. It uses only upper-case numbered headings, so the mixed-case Structure contents list is skipped. Unnumbered "UNIT END QUESTIONS" lines and the misprints "QUESTONS" and "F~ND" are handled.
- Coverage: summary 161/161; key words 72/161 (the units without a "Key Words"/"Glossary" heading simply don't print one, MPCE-033 none at all); unit end questions 160/161 (MPCE-033 B1 U4 prints none); 396 self-assessment boxes. Answers are kept only when they match a box: MPCE-046 per-box answer lists, MPC-003 one answer row per box (row count = box count, one answer per item), MPC-005 "Answer:" lines inside the box, and MPC-006 "Answers:" lines inside the unit end questions. One glossary entry (MPCE-046 B1 U2 "Independent variable") was dropped because the PDF's columns overlap; it is listed in gaps as partial. Data-table rows inside questions are dropped and the item is flagged `table: true`; the page says the table is in the PDF.
- `build_course_pages.py` adds "IGNOU unit summary", "IGNOU key words" and "Self-assessment questions" (`#ignou-summary`, `#ignou-keywords`, `#ignou-questions`) after Objectives. Each has a PDF page source link, and answers sit in `<details>`. Hand-written notes are unchanged. COURSE_GAPS has new IGNOU summary / key words / questions rows and notes. The Flashcards note now reads "Revise key terms and concepts" (the MPC-006 deck covers statistics concepts and tests, not theories). `package.json` generate and release use `sh scripts/py.sh` (the venv if present, else python3). The extractors are not part of `generate`; rerun them by hand when PDFs change.
- Verification (`/tmp/l2/check.py`): 4,596 items checked against the raw plain and layout text, with 0 mismatches. Items that cross a page are matched in pieces, and the text skipped between pieces was reviewed (only page numbers, running heads and glossary column interleave). The 38 remaining "glued head" flags are real sentence text.

## Milestone L1: unit objectives — 30 November 2026 (worktree branch `lane/unit-objectives`), committed

- `scripts/extract_objectives.py` (pypdf, run with `/tmp/atbs-venv/bin/python`) writes `data/unit-objectives.json`: `{course: {block: {unit: {intro, items, source, page}}}, gaps: []}`. All 161/161 catalogued units are covered. Units are found using the block PDF and start page in `coursework-data.js`, so unit numbers match `units/block-<b>-unit-<n>.html` (global numbering for MPCE-046). It uses the block PDFs, not the per-unit PDFs.
- Text is verbatim. The script only removes running heads, page numbers and bullet glyphs (`•`, `z`, `l`, `ü`, private-use symbol bullets), and joins hyphenated line breaks keeping the hyphen. It prints every running-head fragment it removes. A check that every item appears verbatim in the raw page text passed for all 161 units.
- `scripts/build_course_pages.py` renders an "Objectives" section before Summary, with a source line linking to `<block pdf>#page=N`. The COURSE_GAPS "Unit objectives" row and Notes bullet are now built from the JSON.
- Worktree caveat: MPCE-031 Block-4 and all MPCE-046 block PDFs are git-ignored and missing from worktrees. The extractor reads missing PDFs read-only from the main checkout (`ATBS_PDF_FALLBACK`). `build_coursework.py`, `check_coursework.py` and `build-site.mjs` fail in a worktree without those PDFs, before and after this change. They passed here only through read-only overlays kept in /tmp/l1.

## Milestone 6: visual polish — 30 November 2026 (branch `redesign-seo`), not committed

- Reading controls (`common-chrome.js`): the boxed "Text size / Bookmark" bar is now an unboxed icon row. It has an "Aa" button that opens an A−/A+ popover (aria-expanded; closes on Escape, outside click or focus leaving it) and a bookmark toggle (aria-pressed, outline or filled SVG, aria-label/title "Bookmark this page" / "Remove bookmark"). Storage keys are unchanged (`ignou-reader-size`, `ignou-bookmarks`). On course and unit templates it is wrapped with `.ct-crumbs` in `.site-crumb-bar` (right-aligned on the breadcrumb line; on ≤640px it sits on its own right-aligned row above the breadcrumb). Elsewhere it is still the first child of `<main>`, so the legacy `main:has(>.site-reader-tools)` layout rule still applies. It never renders on home (`body.home-page`, `/`, `index.html`).
- Home: the "Start with a course below" line is gone. The Continue card shows only when there is history and sits above the first year group. Hero copy is now in `data/programmes.json` `page`: the intro was trimmed to its first sentence, and the links are "Coursework map" and "Assignments" (`.hero-links`, outlined). The Statistics practice link was dropped from the hero; it is still linked from the MPC-006 dashboard. `build-registry.mjs` renders group labels as `<h2 class="label">` and card titles as `<h3>`. `study-progress.js` hides `[data-progress]` until there is progress ("No revision progress yet" removed). Card descriptions are clamped to one line.
- Course template: `build_course_pages.py` `page(..., main_class=)`. Course pages get `ct-main ct-wide` (`--measure-wide: 800px`; prose stays ≤70ch). Study tools cards are whole-card links (stretched `::after`), with an accent border on hover and focus-visible. The section nav is chips, scrolling horizontally on mobile. `CSS_VERSION` is now 3.
- Tokens: `--space-5/7/10`, `--section-gap`, `--measure-wide`, `--control-size`, `--popover-bg`, `--chip-bg`, `--chip-border`, `--track` (derived from theme tokens, so dark mode follows). Links are underlined only inside p/li/dd/td/blockquote/figcaption text, never in nav, header, footer, cards, chips or buttons. Breadcrumb, unit-list and pager links underline on hover. All new CSS is in the "Milestone 6" block at the end of `components.css`.

## Milestone 5: site search and small fixes — 30 November 2026 (branch `redesign-seo`), not committed

- Search: `scripts/search-index.mjs` (called from `build-site.mjs`) writes `dist/search-index.json`. It covers 268 pages, about 116 KB. The build fails if the file goes over 300 KB. It indexes course dashboards, unit pages, tool pages, assignment guides and 5 top-level pages. It skips noindex pages, older copies, templates and PDFs. Keys: t, c, u, h, k (from `.ct-terms`), s (first summary paragraph on unit pages, otherwise the meta description), url (root-relative and encoded). `common-chrome.js` `setupSearch()` adds a header button and a native `<dialog>` with a combobox and listbox. `/` and Ctrl/Cmd+K open it. The index is fetched once, on first open. Every query word must match. Weights: title 10 > unit/code/course name 6 > headings 4 > key terms 3 > summary 1. Results are capped at 40, grouped by course, with matches wrapped in `<mark>`. Styles are at the end of `components.css`. There is no open animation: a fade left the dialog part-transparent in headless Chromium. Test: `node /tmp/atbs-pw/search-test.mjs`.
- `MPC003_PYQ_Answers.html` (hand-written, not generated): its 55 question headings changed from h4 to h3, and the `.ans h4` rule now targets h3.
- The build added the Supabase library to `coursework.html`'s `<head>` without `defer`. It now copies `defer` from the page's own `supabase-client.js` tag. Every script on that page is external and deferred, so the run order stays the same.
- iCloud duplicates (`name 2.html`): `build-site.mjs` skips them when a file of the same name without the number exists. After writing `dist/` it deletes any duplicate that is not in the release. `build_coursework.py`, `build_course_pages.py` and `check_coursework.py` skip them too. The source tree has none; they exist only in `release/vercel-source/`, which was left alone.

## Milestone 4: SEO — 30 November 2026 (branch `redesign-seo`), committed

- `scripts/seo.mjs` runs from `build-site.mjs` on every HTML page. It replaces the title, description, robots, canonical, OG and Twitter tags. It adds JSON-LD: WebSite on index, Course plus BreadcrumbList on course pages, BreadcrumbList on unit and tool pages. Titles follow "<code> <tool or Block b Unit n>: <name> | IGNOU MAPC Study Library" and come from the registry, the path and the h1; top-level pages use `OVERRIDES`. If a title or description is duplicated, or a description is outside 70–160 characters, the build fails. A new page type with no registry course or override also fails the build (`describe` throws): add a rule or an override.
- `LEGACY_COPIES` points the older flashcard and themes copies in `MPC 001/` and `Second Exam/` at their course-folder copies with a canonical tag; their titles end in "(older copy)". `positive-psychology.html` (a JS redirect stub) and `404.html` are noindex. None of these are in `dist/sitemap.xml` (273 URLs). `dist/robots.txt` is generated.
- Footer disclaimer: the build injects a static `<footer data-site-footer>` before `</body>` and `common-chrome.js` adopts it, so only one footer renders. `assets/og-default.png` (1200×630) was rendered with headless Chromium. `vercel.json` has headers: PDFs noindex, fonts immutable, other assets cached for one day. `course-reference.js` was deleted because nothing referenced it.
- Audit: 0 overflow or JS errors at 390px. `node scripts/audit-seo.mjs` (static, over dist): 0 missing title/description/canonical/OG, 0 duplicate titles/descriptions, 0 JSON-LD parse errors, every indexable page in the sitemap (5 cross-canonical older copies/redirect excluded). The 390px audit's one "dup title" is positive-psychology.html, which redirects to the MPCE-046 dashboard.

## Milestone 3: shared course templates — 30 November 2026 (branch `redesign-seo`), UNVERIFIED

- **Status: code written, never run.** The session's permission mode blocked running Python and Node (and writing to /tmp, so there is no `/tmp/atbs-m3-progress.md`). None of the generator, `check_coursework.py`, `build-site.mjs` or the audit ran. No HTML pages on disk have changed yet. The reviewer must run: `node scripts/build-registry.mjs && /tmp/atbs-venv/bin/python scripts/build_coursework.py && /tmp/atbs-venv/bin/python scripts/build_course_pages.py && /tmp/atbs-venv/bin/python scripts/check_coursework.py && node scripts/build-site.mjs`, then the audit and screenshots. Fix any errors and inspect the diff of the nine dashboard files.
- New `scripts/build_course_pages.py` (stdlib only; reads `data/programmes.json`, `coursework-data.js`, `coursework/assignment-sources.json`, `coursework/assignment-plans.json`) and `assets/css/course-template.css` (`ct-*` classes, tokens only).
- **Course page** is written at the existing `dashboard` path for the 9 `dashboardGenerated` courses, so URLs are unchanged and no redirects are needed. Section order: Overview → Blocks and units (`#block-N` anchors; block PDF, revision sheet, unit links) → Current assignment (newest booklet + guide + official source; no deadlines) → Previous year questions (verified `papers` table, analysis/answer pages, `PYQ_*.pdf` compilations, IO/046 revision plans) → Exam pattern (only duration and marks from verified papers) → Study tools (flashcards, themes, mind map, block library/unit index, `dashboardExtras`). Block pages are anchors because there is no block-level data beyond the PDF and the sheet.
- **Old dashboard deep links**: `coursework.html?course=X&view=…` (non-embedded) still redirects to `dashboard?view=…`. An inline script on the course page forwards `view` to the matching tool (existing page, or `coursework.html?…&embedded=1`, which renders standalone without redirecting). `view=units` with a `#bNuM` hash goes to the unit page. Check that the assignment guides' unit links still land somewhere sensible.
- **Unit pages**: `<course folder>/units/block-<b>-unit-<n>.html` for all 161 units in the 10 courses (MPCE-046 uses its global unit numbers, e.g. `block-2-unit-6.html`). Sections shown only with data: summary (`points`), key terms, worked example, common mistake, revision sheet, practice (self-test `question` + unit-mapped paper topics + unit-mapped current-assignment questions), flashcards, source citation (always), prev/next. Units with no notes (MPC-003 to MPC-006) get one "not yet available" line.
- Lost compared with the tabbed shells: embedded iframes and the `course-nav.js` course switcher on the nine pages (the site header from common-chrome stays). `build_dashboards.py` is kept as a fallback that restores the shells; don't run both.
- **MPC-003 not migrated**: its dashboard is hand-authored with a mind map, PYQ tabs and base64 `tmpl-*` templates. Moving that content into data couldn't be done and verified in the time available. Its unit pages are generated and link back to the existing dashboard. Next step: extract its mind map into `MPC003_Mind_Map.html` (like MPC-004/005/006), set `dashboardCopy` from its existing heading/intro text and flip `dashboardGenerated` to true.
- Docs: `docs/CONTENT_CHECKLIST.md` (quality bar) and `docs/COURSE_GAPS.md` (currently a hand-derived preliminary version; the generator overwrites it). `docs/ADDING_A_PROGRAMME.md`, `README.md` and `package.json` (`npm run generate`) are updated. The `$comment` in `data/programmes.json` still mentions `build_dashboards.py`; it was left alone to avoid registry churn.
- Open: no unit objectives or eGyanKosh links exist for any of the 10 courses. MPC-003 to MPC-006 have no unit notes or unit-mapped papers.
- **Milestone 3b (30 Nov 2026, uncommitted; full pipeline, check_coursework and build-site pass; 390px audit: 0 overflow/JS errors, 1 h1 everywhere)**. Done: (1) MPC-003 now generated (`dashboardGenerated: true`, `dashboardCopy` from its old heading/intro). Its MindElixir mind map → static outline `MPC 003 - Personality/MPC003_Mind_Map.html` (node text verbatim; registered as `resources.mindmap`). The base64 `tmpl-*` blocks were older copies of the existing flashcards/themes pages (differences: emoji only), and the two PYQ templates were empty. The inline cheat sheets matched `Cheat Sheets/BlockN_CheatSheet.html`. So no writing-templates page was created (generator supports `resources.writingTemplates` if one is ever needed); the old dashboard remains in git history. (2) The "Study tools" grid (`#study-tools`, `.ct-tools`) comes right after the Overview; the bottom resources section was removed. `?view=` routes also cover MPC-003's old ids (pyq-analysis, pyq-answers, cheatsheets) plus sheets/resources; coursework.js's MPC-003 special case was removed. `course-reference.js` is now unused. (3) "Courses" disclosure in common-chrome.js (from `IGNOU_COURSES`, aria-current, Escape returns focus, closes on outside click or focus-out, mutually exclusive with mobile Menu); CSS at the end of components.css. Not done: pre-existing audit items (106 legacy pages without meta description, including the MPC-004/005/006 mind maps; 5 duplicate titles, including MPCE046_Dashboard vs positive-psychology.html).

## Milestone 2c: minimalist design fix pass finished — 30 November 2026 (branch `redesign-seo`)

- Auth: `supabase-client.js` never throws and exposes `window.MapcSupabase.load()`. `app-auth.js` connects lazily: on page load only if a saved session exists, otherwise when the login dialog opens or is submitted. The build also injects the supabase-js CDN before `supabase-client.js` (done in the parallel session ignou-f6). Header Log in/Log out repaints on every auth change.
- Dashboards: `course-dashboard.css` is the single source for dashboard layout (site header → course title row with "Switch course" → underlined, scrollable tab row). `course-nav.js` no longer injects CSS. Dashboard rules were removed from `assets/css/components.css`. `course-panel.css` no longer redefines token variables, which is what had made embedded panels navy. Route cards have no numerals and use one weight; `build_dashboards.py` strips `<em>` from registry headings. MPC-003 now loads its standalone Flashcards/Themes pages; its base64 `tmpl-*` copies are kept but unused.
- Flashcards: one shared bar in `common-chrome.js` for all decks, with stats, Previous/Reveal/Next, and Forgot/Recalled. It writes through `MapcFlashcardProgress.setStatus` in `study-progress.js`, using the same key as the per-card status select. Generated MPCE decks (`coursework.js`) and the legacy `MPC 001` and `Second Exam` decks now use `study-progress.js`. The bar's height is measured into `--flash-bar-h` so page content is never hidden behind it.
- Legacy sweep: CSS-only. Gradients, shadows and serif stacks were mapped to tokens, decorative emoji were removed from headings, labels and badges, and an on-screen 14px text minimum was added. What remains in allowlisted dist files: the study-text word "gradient" (MPC-003 answers), the `box-shadow:none` resets in components.css, and the ruled lines in the printable writing templates (`.writing-space`). Legacy pages still declare their old hex `:root` variables, but tokens.css and components.css override them.
- Numbered duplicates such as `X 3.html` can appear in `dist/` from concurrent builds or folder sync. They are not in `release/public-files.json`, so deploy staging ignores them.

## Milestone 1: programme/course registry — 29 November 2026 (branch `redesign-seo`)

- Added `data/programmes.json` (MAPC + 14 courses: 10 with blocks, plus MPCL-007, MPCE-034/035/036). `scripts/build-registry.mjs` generates the marked regions of `index.html` and `course-nav.js`. `build-site.mjs` takes course folders from the registry and fails on stale output or unregistered course folders. `build_coursework.py` and `build_dashboards.py` read course metadata from the registry. Generator output is identical to before, except that two hidden MPC-006 dashboard panels swapped order. The release file list is unchanged (292).
- Credits recorded only from handbooks: MPCL-007 8, MPCE-034 6, MPCE-035 8. Theory credits and key dates are not in the repo, so they are omitted. Legacy folders (`MPC 001`, `Second Exam`, `MPC 006 - Statistics`) were kept on purpose; the reasons are in `docs/ADDING_A_PROGRAMME.md`. No commit/push/deploy.

## Current continuation — 17 October 2026

- User: “continue working on the Ignou stuff and hopefully you are deploying it on vercel”. This restores Vercel hosting and authorizes publishing the tested site to the existing `dishan33/ignou`; earlier Convex-only hosting requirements and old hold-before-deploy notes are superseded for this requested deployment. No commit/push performed.
- Added 20 assignment planning guides with 360 original prompts for the 20 verified English MAPC booklets. All are source-bound, with suggested prescribed reading, exact printed section/number labels, marks, word guidance, original question links and print styles. These are short planning prompts, NOT full answers. Source text `coursework/assignment-prompts.txt`; generator `scripts/build_assignment_guides.py`; manifest `coursework/assignment-plans.json`.
- Preserve numbering quirks: MPC0032026-27 resets A1–3/B1–5/C1–10; MPC0062025-26 B3/4/5/6/8. Stats data stays in original PDF, with page5/6links. Browser verified 390pxlayout, filter/reload/other-sessionstate and046A3→unit12 opening. Checker passed10courses161anchors116HTML; release2aeb0c5656e1c074,289assets150PDF,215.7MB; ZIP179.5MBintegritypassed.
- Vercel connector lists projects but project inspect403; CLI64.5.0 authenticated and verified team team_tOzaZ10ANtzsN8wSKIsI0F1M/project prj_SyvQljk3EMMuQAhbk2WR8SARC0b3 linked toDishan33/atbs(main), existingaliasignou-seven.vercel.app. Root.vercelmetadataexistsand.env.local wascreatedbylinkandignored; neverpublishcredentials.
- Deployment staging `scripts/prepare-vercel.mjs` copies only exact `release/public-files.json` allowlist and buildfiles into ignoredrelease/vercel-source. Sourceupload43.6MB, omits6largePDFs; buildrestoresbyte-identicaloriginalsfromeGyanKosh withSHA256andfilesizechecks. Firststagedproductiondpl_4AYzm5yTfLprWVMhaHaxuZQsSnqm FAILED beforepromotionbecauseuniversityTLSchainomitsGlobalSignintermediate. Existinglivewebsiteunchanged.
- Fix: scripts/certificates/globalsign-rsa-ov-2018.pem downloadedfromofficialCA. ScriptvalidatesissuersignatureagainstNodebundledtrustedrootandexpiry, suppliesmissingintermediateonlytoHTTPSrequest; TLS/hostnameverificationremainsenabled. Freshdownloadtestcurrentlyrunning; completeit, restage, deploy--prod--skip-domain, verifythenpromote. Neverclaimliveuntilconfirmed.
- Broader full-answer/history review and Clinical/Counselling coverage remain outside this ten-course release; accountsavingunavailable. Sharedlibraryforeverylearner, neveraskuserpersonalregistration/sessionagain.

## IMPORTANT scope correction: shared library — 16 October 2026

- User clarified: “this is for every ignou learner and not just for me”. Do not ask their personal admission or assignment session again. Treat course/session choices as visitor-controlled browsing, not saved registration.
- MPCE046 study package remains built. Removed “selected elective/your route” wording and restored036project as separate home-page option. Current study content is six first-year courses + threeIO courses +046, not a claim to cover every IGNOU programme or every psychology specialisation.
- Added public assignment browser with20verifiedEnglishMAPCbooklets for2025–26 and2026–27, ten courses each. Officialindex:https://www.ignou.ac.in/studentService/download/assignments . Checked eachPDFsession/coursepage; excludedMACSR rows withsamecodes. Data: coursework/assignment-sources.json and assignments-data.js; UI assignments.js; originalPDFs coursework/assignments/. Course/sessionfiltersharesviaURL, “Other session/not listed”givesofficialindex. No deadlines guessed.
- Mobilebrowserfilter/reload/empty-statechecks passed. Release96HTML/150PDF/~215MB; no deployment. MissingConvexhosting skill/setup remains. Wideranswers/olderpapers/languages/specialisations remain separate contentgaps, not requests for this user's registration.

## MPCE-046 selected and built — 16 October 2026

- User confirmed MPCE-046 Applied Positive Psychology. Do not ask Project/elective choice again. Asked which assignment session is printed on their applicable booklet; no answer yet at this checkpoint.
- Added `MPCE 046 - Applied Positive Psychology/` with all five unchanged official 2022 PDFs, ten-course standard dashboard, five sheets and two official 2025 exam PDFs. Units are numbered 1–17 continuously with 5/2/4/3/3 units per block. Manifest: `coursework/positive-sources.json`; notes: `positive-notes.json`; December2025 plans: `positive-exam-plans.json`.
- 17 unit frameworks, 34 flashcards and 12 December2025 answer plans are original revision scaffolds, not full-length model answers. June/December2025 paper topic maps are verified. IMPORTANT: MPCE046 exam is 3h/100marks, questions 1–3=20,4–9=10,10–12=5; sections choose2/5/2 with600/250/100word guidance. Shared renderer now uses course-specific paper metadata while retaining other courses' patterns.
- Generator supports actual unit numbers and variable block sizes; source checker confirms all161anchors across41blocks. Full release:96HTML/130PDF/about208MB. Browser tested controls, paper/session/answer links, fifth sheet and390pxlayout.
- Root and course switcher include046; old positive-psychology.html redirects to its dashboard. Project036 retained only as alternative reference, removed from selected home route.
- No commit/push/deployment. Convex skill/setup still missing. Assignment session remains the next required user detail. Preserve local work and source files.

## Final checks and handbook recovery — 16 October 2026

- GitHub CLI read access to `Dishan33/atbs` confirmed; API reports push permission. No commit, push or deployment performed.
- Added unchanged official practical/internship PDFs to `coursework/handbooks/`, provenance in `handbook-sources.json`: MPCL007 July 2022 (27 pages), MPCE034 July 2022 (39 pages), MPCE035 November 2018 (56 pages). Linked activity lists, IO guides and report forms; page references verified from full PDFs. Included in static build.
- Browser verified new IO answer links, HRD all-plans jump, 12 plans per IO course, MPCE033 Q7 corrected reference and 390px layout, MPCE031 Block4 flashcards/sheet. Local PDF served HTTP 200 and external PDF rendering verified source legibility, but in-app PDF viewer remained blank. Preserve this limitation.
- Release now has 90 HTML pages, 123 PDFs, about 136 MB. All 144 unit-page anchors and local links passed. The 96 MiB MPCE031 Block4 scan is the largest asset; preserved unchanged.
- Still pending: response to the MPCE036 Project versus MPCE046 Applied Positive Psychology registration question, applicable assignment session, wider full-answer review, and missing required Convex static-hosting skill/setup. Do not treat the whole programme as complete.

# Current continuation — 16 October 2026

- User confirmed Industrial & Organisational Psychology. Do not ask the specialisation again. Asked whether registered for MPCE-036 Project or MPCE-046 Applied Positive Psychology; answer still pending.
- Found and restored the missing MPCE-031 Block 4 from the official eGyanKosh record https://egyankosh.ac.in/handle/123456789/78436. Earlier 35-block / 140-unit totals reflected missing content; current totals are 36 blocks / 144 units. IO now has 48 units and 96 flashcards, with 80 authored unit frameworks across the catalogue and 20 added revision sheets.
- The original official Block 4 scan is 82 PDF pages, 96 MB, unchanged; unit starts are PDF pages 7, 25, 41 and 60. Source hash and provenance are in coursework/io-source-review.json. Added notes and Block 4 sheet; updated legacy Blocks page and generated dashboard.
- Resolved MPCE-031 June 2025 Q3 -> b4u2 and Q11 -> b4u1; improved Q8 -> b4u4 and Q10 -> b4u3. Corrected MPCE-033 June 2025 Q7 -> b2u3. Earlier pending-map statements are superseded.
- Added coursework/io-exam-plans.json: 36 original June 2025 question-specific revision plans, 12 per IO course, with mark splits, steps, examples, cautions and prescribed-unit references. Generated into coursework-data.js. Answers and Analysis connect through question anchors. Do not call these full-length solutions or an official marking scheme.
- Missing Convex hosting skill and no active accounts/deployment remain unchanged. No commit/push/deployment performed. Inactive legacy configurations are in ignored .legacy-hosting/.

---

# Current project status — 15 October 2026

This section supersedes all older platform and deployment instructions below.

- User requires GitHub + Convex only, including Convex Auth and static hosting; publishing must be `npm run deploy` to `.convex.site`, never assumed from a Git push.
- The required `convex-dev-static-hosting` skill is missing after searches of project and installed skill locations. No Convex configuration/account connection is available, and no deploy script was invented. Hosting and account saving remain blocked on supported setup.
- Removed prior provider/auth/progress/analytics script tags from public HTML and excluded the inactive integration scripts from `dist`. Historical source files remain; no cloud data was touched. Root UI states that account saving is unavailable.
- Eight generated dashboards now follow the original MPC-003 format: seven consistent tabs, source units, original PDFs, shared typography, mobile layout and accessible controls. MPC-003 retains its own content with deep-link support.
- Fixed exam-session URLs in the parent dashboard and expansion when returning to a unit. Added compact MPC-004/005 topic filters, progress labels and corrected shuffle/reset/keyboard behaviour.
- Added ten original Statistics worked exercises with arithmetic checks, assignment preparation and a blank plan, and a five-block MPCE-046 introductory reading guide. MPCE-046 PDF downloads failed twice; full source review remains pending. These additions do not constitute complete past-paper solutions or session-specific assignment answers.
- The current scope is six first-year theory courses and three IO theory courses (140 unit links). Asked which second-year specialisation the user needs; no reply yet. Session and project/elective registration remain unknown. Continue IO as the existing scope pending that answer, without claiming all specialisations are complete.
- Final local verification: release `1661b51105838904`, 222 assets / 89 HTML pages / 119 PDFs. ZIP integrity passed. All 140 source-page anchors and local links passed; 61 executable scripts, including two embedded pages and module syntax, parsed successfully. Browser checks confirmed session reload persistence, flashcard controls, answer expansion and the new guides at 390 pixels. Console history contains unattributed MutationObserver errors; do not claim a completely clean console.
- Preview built files at http://127.0.0.1:8766/coursework.html. Build/release instructions are in README.md and DEPLOYMENT.md. Branch `coursework-completion`; changes remain local, uncommitted and not published.

---

# Project handoff — IGNOU MAPC study site

## Local coursework update — 28 September 2026

- Local branch: `coursework-completion`, based on `0a4b0b67fdbf311f887b5b8f51db6d47797efd53`. Changes are uncommitted and have not been deployed.
- `coursework.html` now indexes all nine existing theory courses: 35 prescribed blocks and 140 units, with checked PDF-page anchors.
- Added 32 MPC-001/002 unit frameworks, 44 IO unit frameworks, 88 IO explain/apply flashcards, and 19 printable sheets (MPC-004/006 and MPCE-031/032/033).
- MPC-001/002 dashboards have the standard study routes; MPC-004/006 sheet tabs now open actual revision sheets and retain access to original blocks. IO dashboards link to the new study tools.
- Five new paper maps cover the verified December 2023 session only. Do not describe them as multi-year frequency analyses or complete paper solutions.
- Authored material is in `coursework/*.json`; regenerate with `scripts/build_coursework.py` using Python and pypdf. Check with `scripts/check_coursework.py`.
- `coursework/COURSEWORK_AUDIT.md` records the scope, limitations and outstanding work. Admission/assignment session and the registered MPCE-036 versus MPCE-046 choice still need confirmation. Practicals, internship, elective/project material and wider PYQ verification remain pending.
- Existing authentication/progress behaviour was not changed. The older README's local-only profile description was stale and has been corrected conservatively.
- Earlier sections below describe the prior state and should not override this dated update.

## Site and deployment

- Repository: `Dishan33/atbs`, branch: `main`.
- Production URL shared with the class: <https://ignou-seven.vercel.app/>. Pushes to `main` deploy automatically.
- Amplitude must initialize only on `ignou-seven.vercel.app`; the other Vercel projects are legacy copies.
- Vercel Web Analytics is enabled.

## Completed courses

- `MPC 003 - Personality/MPC003_Dashboard.html` is the original reference implementation. It uses a self-contained dashboard with tabbed study modes; standalone content loads inside dashboard panels.
- `MPC 004 - Social Psychology/` is deployed. Latest MPC-004 expansion: `d68df96`.
- `MPC 005 - Research Methods/` is deployed and linked from root `index.html` alongside MPC-003 and MPC-004.

## MPC-005 package

- Dashboard: `MPC005_Dashboard.html`.
- Flashcards: `Flashcards & Notes/MPC005_Flashcards.html` (60 cards). It includes topic filters, reveal/hide, previous/next, shuffle, reset, and keyboard controls.
- Method atlas: `Flashcards & Notes/MPC005_Themes_and_Timeline.html`.
- PYQ analysis: `MPC005_PYQ_Analysis.html`.
- Answer bank: `MPC005_PYQ_Answer_Bank.html` (20 mark-labelled frameworks).
- Four printable one-pagers in `Cheat Sheets/`, one for each block. They include print CSS and are linked from the dashboard Cheat Sheets section.
- Correct PYQ corpus: `MPC 005 - Research Methods/PYQ_MPC-005_2011-2025.pdf`, confirmed as the 65-page MPC-005 corpus covering June 2011–December 2025.
- The MPC-005 project blocks are exact binary matches for the user’s downloaded `Block-1` through `Block-4 - Research Methods.pdf` files.

## Navigation and design conventions

- Keep the course navigation uniform with MPC-003’s route order and names: **Study Desk, Flashcards, Themes, Cheat Sheets, Analysis, Answers**.
- MPC-005 uses separate pages for most routes, but each page shows the same six-route navigation. The dashboard hosts Cheat Sheets via `?view=blocks`.
- Use MPC-003 for interaction and information-architecture conventions; keep each course’s visual identity and content course-specific.
- Use MPC-003’s flashcard structure as the standard for every course: topic filter, progress, marks and tier metadata, front/back flip, key-term tags, previous/next controls, shuffle, reset, and keyboard shortcuts.
- Match MPC-003’s content depth: each answer should cover the definition, core logic, procedure or formula, interpretation, limitations, and mark-scoring terms that fit the topic. Do not use one-line answer summaries.
- The user approved `frontend-design`; read `/Users/dishan/AI/Roma Course/.agents/skills/frontend-design/SKILL.md` for visual work.
- `stop-slop` was applied only to website-facing copy (headings, route labels, intros). Preserve technical terms, definitions, PYQ evidence, and exam answer vocabulary from prescribed material.

## Working conventions

- Build locally and get the user’s explicit review approval before committing or deploying new courses.
- Use prescribed block PDFs and the confirmed PYQ corpus. Validate titles, dates, page counts and content before use.
- Test links, flashcard controls, mobile layout and browser console where available.
- Preserve unrelated local files. `MPC 004 - Social Psychology/PYQ_MPC-005_2011-2025.pdf` remains an untracked duplicate/misplaced source file; do not delete or stage it as MPC-004 content.

## Suggested next-session prompt

> Build a local MPC-006 (Statistics in Psychology) package with the depth and quality of the deployed MPC-005 package. First inspect MPC-003 for its dashboard/flashcard interaction patterns and MPC-005 for its complete content package. Verify the MPC-006 prescribed blocks and correct PYQ corpus before creating anything. Build a course-specific dashboard, 60+ meaningful flashcards, a concept/method atlas, visual PYQ analysis, a mark-labelled answer bank, and four printable block one-pagers. Use the standard route order: Study Desk, Flashcards, Themes, Cheat Sheets, Analysis, Answers. Add MPC-006 to the root library locally, test all routes and mobile layout, and do not commit, push or deploy until I explicitly approve the local version.


## Coursework continuation — 28 September 2026

- Local branch `coursework-completion`; no commit, push or deployment. Preview: `http://127.0.0.1:8765/coursework.html`.
- Added June 2025 paper topic maps alongside December 2023 for MPC-001/002 and MPCE-031/032/033. `coursework/papers.json` now stores arrays with session metadata; rebuild through `scripts/build_coursework.py`. Two June 2025 MPCE-031 question-to-unit matches remain null/pending (Q3, Q11).
- Added `practical-work.html` and three blank HTML planning sheets in `coursework/templates/`; root library now links MPCL-007, MPCE-034, MPCE-035 and MPCE-036 preparation. These are original study aids; formal handbook forms and actual supervised work remain required. Direct handbook PDFs were unreliable; catalogue records and indexed excerpts were available.
- Added `coursework/statistics-corpus.json` with 28 source-page ranges across 97 pages. Three session labels unresolved. Corrected Statistics analysis claims and removed guaranteed-exam wording; inherited counts remain explicitly unaudited.
- Latest content audit: `coursework/COURSEWORK_AUDIT.md`. Session, registered project/elective route and user review approval remain unconfirmed. Full programme completion must not be claimed.


## Statistics question review — 30 September 2026

- Completed manual topic classification of 322 questions in 28 paper sections. New source: `coursework/statistics-question-map.json`; new page: `statistics-evidence.html`; generator: `scripts/build_statistics_audit.py`.
- Analysis table totals and heat-filter badges now derive from the ledger. Four family totals changed under explicit overlap rules; see the coursework audit. Parent-question mark bands include optional subparts and are labelled accordingly.
- Source-date ambiguity remains for three paper sections; no dates were guessed. Numerical solutions and other inherited core-course content are still outside this completed topic-frequency review.
- All changes remain local; no commit, push or deployment approval received.


## Deployable release — 30 September 2026

- User requested a deployable package. Added `vercel.json`, `.vercelignore`, a dependency-free Node build in `scripts/build-site.mjs`, and deterministic ZIP packaging in `scripts/package_release.py`.
- `npm run build` validates packaged local links and writes only public runtime assets to ignored `dist/`. `npm run release` also creates ignored `release/ignou-coursework.zip` and checksum.
- See `DEPLOYMENT.md` for build, preview, Git/CLI deployment steps and integration limitations. No commit, push, cloud preview or production deployment performed.
