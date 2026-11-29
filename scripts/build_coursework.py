"""Build the coursework catalogue from checked-in notes and prescribed PDFs.

Run with Python 3 and pypdf. The deployed site itself has no build dependency.
"""
from pathlib import Path
from urllib.parse import quote
from html import escape
import json
import re
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
COURSES = [
    ('MPC-001', 'Cognitive Psychology, Learning and Memory', 'MPC 001 - Cognitive Psychology', 'MPC 001/Blocks (PDFs)', 'Block*.pdf'),
    ('MPC-002', 'Life Span Psychology', 'MPC 002 - Life Span Psychology', 'Second Exam/Blocks (PDFs)', 'Block*.pdf'),
    ('MPC-003', 'Personality: Theories and Assessment', 'MPC 003 - Personality', 'MPC 003 - Personality/Blocks (PDFs)', 'Block*_Block-*.pdf'),
    ('MPC-004', 'Advanced Social Psychology', 'MPC 004 - Social Psychology', 'MPC 004 - Social Psychology/Blocks (PDFs)', 'Block*_Block-*.pdf'),
    ('MPC-005', 'Research Methods', 'MPC 005 - Research Methods', 'MPC 005 - Research Methods/Blocks (PDFs)', 'Block*_Block-*.pdf'),
    ('MPC-006', 'Statistics in Psychology', 'MPC 006 - Statistics in Psychology', 'MPC 006 - Statistics in Psychology/Blocks (PDFs)', 'Block*.pdf'),
    ('MPCE-031', 'Organisational Behaviour', 'MPCE 031 - Organisational Behaviour', 'MPCE 031 - Organisational Behaviour/Blocks (PDFs)', 'Block*.pdf'),
    ('MPCE-032', 'Human Resource Development', 'MPCE 032 - Human Resource Development', 'MPCE 032 - Human Resource Development/Blocks (PDFs)', 'Block*.pdf'),
    ('MPCE-033', 'Organisational Development', 'MPCE 033 - Organisational Development', 'MPCE 033 - Organisational Development/Blocks (PDFs)', 'Block*.pdf'),
    ('MPCE-046', 'Applied Positive Psychology', 'MPCE 046 - Applied Positive Psychology', 'MPCE 046 - Applied Positive Psychology/Blocks (PDFs)', 'Block*.pdf'),
]

def read_json(name):
    return json.loads((ROOT / 'coursework' / name).read_text())

def source_units(path, expected=(1, 2, 3, 4)):
    reader = PdfReader(path)
    pages = [p.extract_text() or '' for p in reader.pages]
    text = '\n'.join(pages)
    matches = list(re.finditer(r'UNIT\s+(\d+)\s+([A-Z][\s\S]{4,900}?)\s*Structure', text))
    found = {}
    for m in matches:
        n = int(m[1])
        if n in found:
            continue
        title = re.split('[“"]', m[2])[0]
        title = re.sub(r'\s+', ' ', title).strip().removesuffix('*')
        for before, after in [('BEHA VIOUR', 'BEHAVIOUR'), ('V ARIANCE', 'VARIANCE'), ('MOTIV ATION', 'MOTIVATION'), ('EV ALUATION', 'EVALUATION'), ('NA TURE', 'NATURE'), ('CURR ENT', 'CURRENT'), ('BIV ARIATE', 'BIVARIATE')]:
            title = title.replace(before, after)
        offset = 0
        page = 1
        for i, page_text in enumerate(pages):
            if offset + len(page_text) >= m.start():
                page = i + 1
                break
            offset += len(page_text) + 1
        found[n] = {'unit': n, 'sourceTitle': title, 'page': page}
    assert sorted(found) == list(expected), f'Unexpected units in {path}: {found}'
    return len(pages), [found[n] for n in sorted(found)]

def sheet_html(code, number, title, sections, practice, source):
    body = ''.join(f'<section><h2>{escape(h)}</h2><p>{escape(p)}</p></section>' for h, p in sections)
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{code} · Block {number} revision sheet</title><link rel="stylesheet" href="../../coursework.css"></head>
<body class="print-sheet"><main><nav class="print-tools"><a href="../../coursework.html?course={code}&amp;view=sheets" target="_top">All revision sheets</a><button id="print-sheet">Print sheet</button></nav>
<p class="eyebrow">{code} · Block {number} · Revision sheet</p><h1>{escape(title)}</h1>
<div class="sheet-grid">{body}</div><aside><h2>Try without looking</h2><p>{escape(practice)}</p></aside>
<footer>Original revision notes. Read all units in <a href="../../{source}" target="_blank" rel="noopener">the prescribed Block {number}</a> for the complete treatment.</footer>
</main><script src="../../coursework-print.js"></script></body></html>'''

def main():
    notes = read_json('core-notes.json') | read_json('io-notes.json') | read_json('positive-notes.json')
    papers = read_json('papers.json')
    sheets = read_json('sheets.json')
    plan_sets = [read_json('io-exam-plans.json'), read_json('positive-exam-plans.json')]
    data = {'auditedAt': '2026-10-16', 'baseCommit': '0a4b0b67fdbf311f887b5b8f51db6d47797efd53', 'courses': []}
    for code, title, folder, source_dir, pattern in COURSES:
        slug = code.replace('-', '')
        course = {'code': code, 'title': title, 'year': 2 if code.startswith('MPCE') else 1,
                  'dashboard': quote(f'{folder}/{slug}_Dashboard.html'), 'blocks': [], 'units': [], 'sheets': []}
        for i, path in enumerate(sorted((ROOT / source_dir).glob(pattern)), 1):
            expected = {1: range(1,6), 2: range(6,8), 3: range(8,12), 4: range(12,15), 5: range(15,18)}[i] if code == 'MPCE-046' else (1,2,3,4)
            pages, units = source_units(path, expected)
            source = quote(str(path.relative_to(ROOT)))
            course['blocks'].append({'number': i, 'pages': pages, 'source': source, 'bytes': path.stat().st_size})
            for unit in units:
                index = len(course['units'])
                entry = notes.get(code, [])[index] if code in notes else {}
                course['units'].append(unit | entry | {'id': f'b{i}u{unit["unit"]}', 'block': i, 'source': f'{source}#page={unit["page"]}', 'title': entry.get('title', unit['sourceTitle'].capitalize())})
            sheet = sheets.get(code, [])[i - 1] if code in sheets else None
            if code.startswith('MPCE'):
                block_notes = [u for u in course['units'] if u['block'] == i]
                sheet = {'title': f'{title} · Block {i}', 'sections': [(n['title'], n['points'][0] + ' ' + n['pitfall']) for n in block_notes], 'practice': block_notes[-1]['example']}
            if sheet:
                output = ROOT / folder / 'Cheat Sheets' / f'{slug}_Block{i}_Revision.html'
                output.parent.mkdir(exist_ok=True)
                output.write_text(sheet_html(code, i, sheet['title'], sheet['sections'], sheet['practice'], source))
                course['sheets'].append({'block': i, 'title': sheet['title'], 'path': quote(str(output.relative_to(ROOT)))})
        assert len(course['blocks']) == (5 if code == 'MPCE-046' else 4)
        if code in notes:
            assert len(notes[code]) == len(course['units'])
        if code in papers:
            course['papers'] = papers[code]
        exam_plans = next((plans for plans in plan_sets if code in plans['courses']), None)
        if exam_plans:
            paper = next(p for p in course['papers'] if p['id'] == exam_plans['session'])
            topics = {row[0]: row for row in paper['topics']}
            items = []
            for plan in exam_plans['courses'][code]:
                row = topics[plan['number']]
                items.append(plan | {'title': row[1], 'units': plan.get('units', [row[2]])})
            course['paperPractice'] = {'session': paper['session'], 'id': paper['id'], 'url': paper['url'], 'description': exam_plans['description'], 'items': items}
        # Preserve and surface the existing resources rather than duplicating them.
        legacy = {
            'MPC-001': ('MPC 001/Cheat Sheets', 'Block{}_CheatSheet.html'),
            'MPC-002': ('Second Exam/Cheat Sheets', 'Block{}_LifeSpan_CheatSheet.html'),
            'MPC-003': ('MPC 003 - Personality/Cheat Sheets', 'Block{}_CheatSheet.html'),
            'MPC-005': ('MPC 005 - Research Methods/Cheat Sheets', 'MPC005_Block{}_One_Pager.html'),
        }
        if code in legacy:
            directory, filename = legacy[code]
            course['sheets'] = [{'block': i, 'title': f'Block {i} revision sheet', 'path': quote(f'{directory}/{filename.format(i)}')} for i in range(1, 5)]
        if not code.startswith('MPCE'):
            course['existingFlashcards'] = quote(f'{folder}/Flashcards & Notes/{slug}_Flashcards.html')
            course['existingThemes'] = quote(f'{folder}/Flashcards & Notes/{slug}_Themes_and_Timeline.html')
        if code in ['MPC-003', 'MPC-004', 'MPC-005', 'MPC-006']:
            course['existingAnalysis'] = quote(f'{folder}/{slug}_PYQ_Analysis.html')
            suffix = 'PYQ_Answers' if code == 'MPC-003' else 'PYQ_Answer_Bank'
            course['existingAnswers'] = quote(f'{folder}/{slug}_{suffix}.html')
        data['courses'].append(course)
    (ROOT / 'coursework-data.js').write_text('/* Generated by scripts/build_coursework.py. Edit coursework/*.json. */\nwindow.COURSEWORK = ' + json.dumps(data, ensure_ascii=False, indent=2) + ';\n')
    print(f'Built {len(data["courses"])} courses, {sum(len(c["units"]) for c in data["courses"])} source-linked units, {sum(len(v) for v in notes.values())} practice frameworks.')

if __name__ == '__main__':
    main()
