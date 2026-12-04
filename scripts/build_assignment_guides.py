"""Render source-bound, original assignment planning prompts as static pages."""
from pathlib import Path
from html import escape
from urllib.parse import quote
import hashlib
import json

ROOT = Path(__file__).resolve().parents[1]
catalogue = json.loads((ROOT / 'coursework/assignment-sources.json').read_text())
courses = json.loads((ROOT / 'coursework-data.js').read_text().split('window.COURSEWORK = ')[1].strip().removesuffix(';'))
courses = {c['code']: c for c in courses['courses']}
prompts = {}
for line in (ROOT / 'coursework/assignment-prompts.txt').read_text().splitlines():
    if not line or line.startswith('#'):
        continue
    if line.startswith('['):
        code, session = line[1:-1].split()
        key = (code, session)
        assert key not in prompts, key
        prompts[key] = []
    else:
        title, units, plan = line.split('|')
        prompts[key].append({'topic': title, 'units': units.split(','), 'plan': plan})
assert set(prompts) == {(a['code'], a['session']) for a in catalogue['items']}

output = ROOT / 'coursework/assignment-guides'
output.mkdir(exist_ok=True)
manifest = {'generatedAt': '2026-10-17', 'scope': 'Original planning prompts, not model answers or official marking schemes. Topics paraphrase the verified English MAPC booklets; unit links are suggested starting points.', 'guides': []}
section_meta = [('A', 0, 3, 15, 1000), ('B', 3, 8, 5, 400), ('C', 8, 18, 3, 50)]

for item in catalogue['items']:
    code, session = item['code'], item['session']
    source_hash = hashlib.sha256((ROOT / item['path']).read_bytes()).hexdigest()
    assert source_hash == item['sha256'], (code, session)
    course = courses[code]
    units = {u['id']: u for u in course['units']}
    rows = prompts[(code, session)]
    assert len(rows) == 18, (code, session, len(rows))
    path = f'coursework/assignment-guides/{code}-{session}.html'
    item['guide'] = path
    note = ''
    if (code, session) == ('MPC-003', '2026-27'):
        note = 'This booklet restarts question numbering in each section. Labels here retain that numbering: A1–A3, B1–B5 and C1–C10.'
    if (code, session) == ('MPC-006', '2025-26'):
        note = 'The original booklet prints Section B as 3, 4, 5, 6, 8. This guide preserves those labels, including the repeated 3 and missing 7; always include the section when matching a question.'
    sections, questions = [], []
    for section, start, end, marks, words in section_meta:
        cards = []
        for index in range(start, end):
            row = rows[index]
            assert row['units'] and all(u in units for u in row['units']), (code, row)
            number = index + 1
            if (code, session) == ('MPC-003', '2026-27'):
                number = index - start + 1
            if (code, session, section) == ('MPC-006', '2025-26', 'B'):
                number = [3, 4, 5, 6, 8][index - start]
            pages = [5]
            if code == 'MPC-006':
                if session == '2026-27':
                    pages = [5, 6] if index == 4 else [6] if index >= 5 else [5]
                else:
                    pages = [6] if index >= 5 else [5]
            label = f'{section}{number}'
            question = dict(row, section=section, number=number, id=label, marks=marks, words=words, pages=pages)
            questions.append(question)
            reading = []
            for unit_id in row['units']:
                unit = units[unit_id]
                reading.append(f'<li><a href="../../{escape(unit["source"], quote=True)}" target="_blank" rel="noopener">Block {unit["block"]} · Unit {unit["unit"]}: {escape(unit["title"])} ↗</a> <span>(PDF page {unit["page"]})</span></li>')
            pdf_links = ' · '.join(f'<a href="../../{escape(item["path"])}#page={p}" target="_blank" rel="noopener">Booklet page {p} ↗</a>' for p in pages)
            cards.append(f'''<article class="assignment-question" id="{label}" aria-labelledby="title-{label}">
<div class="question-number"><a href="#{label}" aria-label="Link to Section {section}, question {number}">{label}</a><span>{marks} marks</span></div>
<div class="question-body"><h3 id="title-{label}">{escape(row['topic'])}</h3>
<p class="question-plan">{escape(row['plan'])}</p><p class="reading-label">Suggested prescribed reading</p><ul class="reading-list">{''.join(reading)}</ul>
<p class="question-source">{pdf_links} · <a href="../../coursework.html?course={quote(code)}&amp;view=desk#{row['units'][0]}">Open study desk →</a></p>
</div></article>''')
        qualifier = ' where applicable' if code == 'MPC-006' else ''
        sections.append(f'<section id="section-{section}" class="assignment-section" aria-labelledby="heading-{section}"><div class="section-heading"><h2 id="heading-{section}">Section {section}</h2><p>{end-start} questions · {marks} marks each · about {words:,} words each{qualifier}</p></div>{"".join(cards)}</section>')
    stats_note = '<p>For numerical questions, use the original tables in the booklet, show your working and state assumptions. Word guidance applies where relevant; do not pad calculations into essays. <a href="../../statistics-worked.html">Review worked method examples →</a></p>' if code == 'MPC-006' else ''
    numbering_note = f'<aside class="pending">{escape(note)}</aside>' if note else ''
    html = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{code} · {session} assignment planning guide</title><link rel="icon" href="../../favicon.svg"><link rel="stylesheet" href="../../coursework.css"><link rel="stylesheet" href="../../assignment-guide.css"></head>
<body><a class="skip-link" href="#content">Skip to content</a><header class="workbook-header"><a class="library-link" href="../../assignments.html?course={code}&amp;session={session}">← Course and session</a><a href="../../{escape(item['dashboard'])}">Course dashboard</a><a href="../../index.html">Study library</a></header>
<main class="assignment-guide" id="content" tabindex="-1"><p class="eyebrow">{code} · Assignment planning guide</p><h1>{escape(item['title'])}</h1><p class="guide-session">{escape(item['sessionLabel'])}</p><p class="intro">18 question plans, with prescribed reading to help you build your own answers. All questions in this booklet are compulsory: Section A carries 45 marks, B carries 25 and C carries 30.</p>
<div class="guide-actions"><a href="../../{escape(item['path'])}#page=5" target="_blank" rel="noopener">Open original questions ↗</a><a href="../../{escape(item['path'])}" download>Download booklet ↓</a><button id="print-sheet" type="button">Print planning guide</button></div>
<aside class="guide-context"><p><strong>Start with the booklet.</strong> Topics below are paraphrased. Read the exact question, subparts and instructions before drafting. These original prompts are planning aids, not full answers or an official marking scheme. Reading links are starting points, not an exhaustive bibliography.</p>{stats_note}</aside>{numbering_note}
<nav class="section-navigation" aria-label="Assignment sections"><a href="#section-A">A · Long answers</a><a href="#section-B">B · Short answers</a><a href="#section-C">C · Brief notes</a></nav>
{''.join(sections)}
<section class="guide-review"><h2>Before you submit</h2><p>Check every subpart against the original question. Write in your own words, keep source references, follow the booklet's word guidance and check current study-centre submission notices.</p><p><a href="../templates/assignment-plan.html">Open a blank printable answer plan →</a></p></section>
<footer><p>English · MAPC · Booklet checked 16 October 2026; guide prepared 17 October 2026. <a href="{escape(item['source'])}" target="_blank" rel="noopener">Official booklet source ↗</a></p><p>This session choice is for browsing; it does not record a learner's registration or submission.</p><a href="#content">Back to top ↑</a></footer></main><script defer src="../../coursework-print.js"></script></body></html>'''
    (ROOT / path).write_text(html)
    manifest['guides'].append({'code': code, 'session': session, 'path': path, 'source': item['path'], 'sourceSha256': source_hash, 'numberingNote': note, 'questions': questions})

(ROOT / 'coursework/assignment-plans.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
(ROOT / 'coursework/assignment-sources.json').write_text(json.dumps(catalogue, ensure_ascii=False, indent=2) + '\n')
(ROOT / 'assignments-data.js').write_text('window.ASSIGNMENTS = ' + json.dumps(catalogue, ensure_ascii=False, indent=2) + ';\n')
print(f'Built {len(manifest["guides"])} assignment guides with {sum(len(g["questions"]) for g in manifest["guides"])} original planning prompts.')
