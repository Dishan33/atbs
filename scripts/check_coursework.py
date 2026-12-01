"""Check generated coverage, source pages, and static local links."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
import json
import hashlib
import re
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
raw = (ROOT / 'coursework-data.js').read_text().split('window.COURSEWORK = ', 1)[1]
data = json.loads(raw.rstrip().removesuffix(';'))
errors = []
readers = {}

def check_path(value, parent=ROOT):
    parsed = urlsplit(value)
    if parsed.scheme or parsed.netloc or not parsed.path:
        return
    path = unquote(parsed.path)
    target = ROOT / path.lstrip('/') if path.startswith('/') else parent / path
    if not target.exists():
        errors.append(f'Missing path: {target}')
    return target

# The programme registry must agree with the generated catalogue, and every
# path or credit citation it records must exist in the repository.
registry = json.loads((ROOT / 'data/programmes.json').read_text())
registered = {c['code']: c for prog in registry['programmes'] for c in prog['courses']}
assert [c['code'] for c in data['courses']] == [c['code'] for c in registered.values() if c.get('blocks')]
for code, entry in registered.items():
    for value in [entry.get('dashboard'), entry.get('href'), *entry.get('resources', {}).values()]:
        if value: check_path(value.split('#')[0])
    for folder in [entry.get('folder'), *entry.get('legacyFolders', [])]:
        if folder: assert (ROOT / folder).is_dir(), (code, folder)
    for key in ('creditsSource', 'titleSource'):
        if key in entry:
            source = ROOT / entry[key]['path']
            if source not in readers: readers[source] = PdfReader(source)
            assert 1 <= entry[key]['page'] <= len(readers[source].pages), (code, key)
    if 'credits' in entry:
        text = readers[ROOT / entry['creditsSource']['path']].pages[entry['creditsSource']['page'] - 1].extract_text() or ''
        assert re.search(rf'\b{entry["credits"]}\s*credits\b', text, re.I), (code, 'credits not found on cited page')

for course in data['courses']:
    expected = sum(last - first + 1 for first, last in registered[course['code']]['blocks']['units'])
    assert len(course['units']) == expected, course['code']
    assert len({u['id'] for u in course['units']}) == expected
    for key in ['dashboard','existingFlashcards','existingThemes','existingAnalysis','existingAnswers']:
        if key in course: check_path(course[key])
    for unit in course['units']:
        p = check_path(unit['source'])
        if p not in readers: readers[p] = PdfReader(p)
        page = readers[p].pages[unit['page'] - 1].extract_text() or ''
        assert re.search(rf'UNIT\s+{unit["unit"]}\b', page), (course['code'], unit['id'], unit['page'])
        if 'points' in unit:
            assert len(unit['points']) >= 3 and all(unit[k] for k in ['question','example','pitfall','terms'])
    for sheet in course['sheets']: check_path(sheet['path'])
    for paper in course.get('papers', []):
        # Three-section papers have 12 questions; older "answer any five" papers print fewer (usually 10).
        # questionMarks, when present, records the number actually printed; topics must match it one-to-one.
        expected_questions = len(paper['questionMarks']) if paper.get('questionMarks') else 12
        assert len(paper['topics']) == expected_questions, (course['code'], paper['id'])
        assert [row[0] for row in paper['topics']] == list(range(1, expected_questions + 1)), (course['code'], paper['id'])
        assert all(row[2] is None or row[2] in {u['id'] for u in course['units']} for row in paper['topics'])
        assert paper['pages'] > 0 and paper['url'].startswith('https://')
        if paper.get('localPath'):
            assert hashlib.sha256((ROOT/paper['localPath']).read_bytes()).hexdigest() == paper['sha256']
            assert len(PdfReader(ROOT/paper['localPath']).pages) == paper['pages']
        if paper.get('questionMarks'):
            assert len(paper['questionMarks']) == len(paper['topics'])
            assert paper['instructions']
    assert len({p['id'] for p in course.get('papers', [])}) == len(course.get('papers', []))
    if 'paperPractice' in course:
        practice=course['paperPractice']
        assert [p['number'] for p in practice['items']] == list(range(1,13))
        assert practice['id'] in {p['id'] for p in course['papers']}
        for plan in practice['items']:
            assert plan['units'] and all(u in {unit['id'] for unit in course['units']} for u in plan['units'])
            assert len(plan['steps']) >= 3 and all(plan[k] for k in ['parts','example','check'])

review=json.loads((ROOT/'coursework/io-source-review.json').read_text())
assert hashlib.sha256((ROOT/review['path']).read_bytes()).hexdigest()==review['sha256']
assert len(PdfReader(ROOT/review['path']).pages)==review['pages']

for document in json.loads((ROOT/'coursework/handbook-sources.json').read_text())['documents']:
    path=ROOT/document['path']
    assert hashlib.sha256(path.read_bytes()).hexdigest()==document['sha256']
    assert len(PdfReader(path).pages)==document['pages']

for document in json.loads((ROOT/'coursework/positive-sources.json').read_text())['documents']:
    path=ROOT/document['path']
    assert hashlib.sha256(path.read_bytes()).hexdigest()==document['sha256']
    assert len(PdfReader(path).pages)==document['pages']
    positive=next(c for c in data['courses'] if c['code']=='MPCE-046')
    assert [(u['unit'],u['page']) for u in positive['units'] if u['block']==document['block']] == [(u['unit'],u['page']) for u in document['units']]

assignment_catalogue=json.loads((ROOT/'coursework/assignment-sources.json').read_text())
assignment_client=json.loads((ROOT/'assignments-data.js').read_text().split('window.ASSIGNMENTS = ')[1].strip().removesuffix(';'))
assert assignment_catalogue==assignment_client
assert len({(a['code'],a['session']) for a in assignment_catalogue['items']})==20
for item in assignment_catalogue['items']:
    path=check_path(item['path'])
    assert hashlib.sha256(path.read_bytes()).hexdigest()==item['sha256']
    reader=PdfReader(path)
    assert len(reader.pages)==item['pages']
    assert 1<=item['questionPage']<=len(reader.pages)
    check_path(item['dashboard'])
    check_path(item['guide'])

# Each original planning prompt must stay attached to the exact reviewed booklet,
# retain the source's section numbering, and point to a real prescribed unit.
assignment_plans=json.loads((ROOT/'coursework/assignment-plans.json').read_text())['guides']
assert len(assignment_plans)==20
assert {(g['code'],g['session']) for g in assignment_plans} == {(a['code'],a['session']) for a in assignment_catalogue['items']}
for guide in assignment_plans:
    item=next(a for a in assignment_catalogue['items'] if (a['code'],a['session'])==(guide['code'],guide['session']))
    course=next(c for c in data['courses'] if c['code']==guide['code'])
    assert guide['source']==item['path'] and guide['sourceSha256']==item['sha256']
    assert guide['path']==item['guide']
    questions=guide['questions']
    assert len(questions)==18 and sum(q['marks'] for q in questions)==100
    assert len({q['id'] for q in questions})==18
    expected={'A':[1,2,3], 'B':[4,5,6,7,8], 'C':list(range(9,19))}
    if (guide['code'],guide['session'])==('MPC-003','2026-27'):
        expected={'A':[1,2,3], 'B':[1,2,3,4,5], 'C':list(range(1,11))}
    if (guide['code'],guide['session'])==('MPC-006','2025-26'):
        expected['B']=[3,4,5,6,8]
    for section,numbers in expected.items():
        assert [q['number'] for q in questions if q['section']==section]==numbers
    html=(ROOT/guide['path']).read_text()
    for q in questions:
        assert q['id']==f"{q['section']}{q['number']}" and f'id="{q["id"]}"' in html
        assert q['marks']=={'A':15,'B':5,'C':3}[q['section']]
        assert q['words']=={'A':1000,'B':400,'C':50}[q['section']]
        assert q['topic'] and len(q['plan'].split())>=10
        assert q['units'] and set(q['units']) <= {u['id'] for u in course['units']}
        assert q['pages'] and all(item['questionPage']<=p<=item['pages'] for p in q['pages'])

# The question ledger must remain tied to the reviewed source, with references
# inside the right paper rather than just anywhere in the combined PDF.
ledger = json.loads((ROOT / 'coursework/statistics-question-map.json').read_text())
corpus = json.loads((ROOT / 'coursework/statistics-corpus.json').read_text())
assert hashlib.sha256((ROOT / ledger['source']).read_bytes()).hexdigest() == ledger['sha256'] == corpus['sha256']
assert len(ledger['papers']) == len(corpus['papers']) == 28
topic_ids = {t['id'] for t in ledger['topics']}
assert topic_ids == set(range(1, 18))
assert sum(len(p['questions']) for p in ledger['papers']) == 322
for paper, original in zip(ledger['papers'], corpus['papers']):
    assert (paper['startPage'], paper['endPage']) == (original['startPage'], original['endPage'])
    assert [q['number'] for q in paper['questions']] == list(range(1, len(paper['questions']) + 1))
    for question in paper['questions']:
        assert paper['startPage'] <= question['page'] <= paper['endPage'], (paper['id'], question['number'])
        assert question['topics'] and set(question['topics']) <= topic_ids
        assert len(set(question['topics'])) == len(question['topics'])
        assert question['questionMarks'] in (3, 6, 10)

class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ('href','src','data-sheet','data-src') and value:
                check_path(value, self.path.parent)

pages = [p for p in ROOT.rglob('*.html') if not any(part in ('node_modules', 'dist', 'release') for part in p.relative_to(ROOT).parts) and not __import__('re').search(r' \d+\.html$', p.name)]
for path in pages:
    if any(part in ('node_modules', 'dist', 'release') for part in path.parts): continue
    parser = Links(); parser.path = path; parser.feed(path.read_text())
if errors:
    raise SystemExit('\n'.join(sorted(set(errors))))
print(f'PASS: {len(data["courses"])} courses; {sum(len(c["units"]) for c in data["courses"])} source-page anchors; {len(readers)} PDFs; {len(pages)} HTML files; no broken local links.')
