#!/usr/bin/env python3
"""Write MAPC-style Self-test sections into the BAPCH BPCC unit-notes pages.

Reads coursework/bpcc-selftest-notes.json ({"BPCC-1NN": [{"unit", "file",
"question", "basis"}, ...]}) and, for each entry, writes the same markup that
scripts/build_course_pages.py renders on MAPC unit pages:

  <section class="ct-section" id="practice" aria-labelledby="practice-h"><h2 id="practice-h">Practice questions</h2><h3>Self-test</h3><p>QUESTION</p></section>

directly before the page's <section class="ct-section" id="past-papers" ...>.
Idempotent: an existing practice section is replaced; an entry without a
question removes it. Nothing else on the page changes.

Usage: python3 scripts/apply_bpcc_selftests.py [--check]
  --check  exit 1 if any page would change (writes nothing)
"""
from html import escape
from pathlib import Path
import json
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
NOTES = ROOT / 'coursework' / 'bpcc-selftest-notes.json'
PAGES = ROOT / 'ba-psychology'

PRACTICE_RE = re.compile(r'<section class="ct-section" id="practice"[^>]*>.*?</section>\n*', re.S)
PAST_PAPERS_RE = re.compile(r'<section class="ct-section" id="past-papers"[^>]*>')


def practice_section(question):
    inner = f'<h3>Self-test</h3><p>{escape(question)}</p>'
    return f'<section class="ct-section" id="practice" aria-labelledby="practice-h"><h2 id="practice-h">Practice questions</h2>{inner}</section>\n\n'


def apply(html, question):
    html = PRACTICE_RE.sub('', html)
    if not question:
        return html
    m = PAST_PAPERS_RE.search(html)
    if not m:
        raise ValueError('no past-papers section')
    return html[:m.start()] + practice_section(question) + html[m.start():]


def main():
    check = '--check' in sys.argv[1:]
    notes = json.loads(NOTES.read_text(encoding='utf-8'))
    changed, errors = [], []
    for course, units in notes.items():
        folder = PAGES / course.lower()
        for entry in units:
            path = folder / entry['file']
            if not path.is_file():
                errors.append(f'{course} unit {entry.get("unit")}: missing page {path.relative_to(ROOT)}')
                continue
            old = path.read_text(encoding='utf-8')
            try:
                new = apply(old, (entry.get('question') or '').strip())
            except ValueError as exc:
                errors.append(f'{path.relative_to(ROOT)}: {exc}')
                continue
            if new != old:
                changed.append(path)
                if not check:
                    path.write_text(new, encoding='utf-8')
    for e in errors:
        print('ERROR', e, file=sys.stderr)
    verb = 'would change' if check else 'updated'
    print(f'BPCC self-tests: {len(changed)} page(s) {verb}.')
    for p in changed:
        print('  ', p.relative_to(ROOT))
    if errors or (check and changed):
        sys.exit(1)


if __name__ == '__main__':
    main()
