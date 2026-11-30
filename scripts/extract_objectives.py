"""Extract each unit's official Objectives / Learning Outcomes list from the prescribed IGNOU block PDFs.

Run with Python 3 and pypdf:

    /tmp/atbs-venv/bin/python scripts/extract_objectives.py

Writes data/unit-objectives.json:

    {"<COURSE>": {"<block>": {"<unit>": {"intro", "items", "source", "page"}}}, "gaps": [...]}

Units are located exactly as the site numbers them: the block PDF and start page of
each unit come from coursework-data.js (built by scripts/build_coursework.py), so
"<unit>" is the same number used in units/block-<b>-unit-<n>.html (global for
MPCE-046, within-block elsewhere). The unit's text runs from its start page up to
the page before the next unit starts.

Text is copied verbatim. Only light normalisation is applied: running heads and
page numbers removed, hyphenated line breaks joined, whitespace collapsed, bullet
glyphs stripped. Units whose objectives cannot be found reliably are left out and
listed under "gaps". Nothing is paraphrased.

Some block PDFs are git-ignored and absent from a fresh checkout or worktree; set
ATBS_PDF_FALLBACK to another checkout of the repo to read them from there (read only).
"""
from collections import Counter
from pathlib import Path
from urllib.parse import unquote
import json
import logging
import os
import re
import sys

from pypdf import PdfReader

logging.getLogger('pypdf').setLevel(logging.ERROR)

ROOT = Path(__file__).resolve().parents[1]
FALLBACK = Path(os.environ.get('ATBS_PDF_FALLBACK', '/Users/dishansraao/Documents/ChatGPT/Ignou'))
REG = json.loads((ROOT / 'data' / 'programmes.json').read_text())
CATALOGUE = json.loads((ROOT / 'coursework-data.js').read_text().split('window.COURSEWORK = ', 1)[1].strip().removesuffix(';'))
OUT = ROOT / 'data' / 'unit-objectives.json'

# Bullet glyphs seen in IGNOU blocks (some are Wingdings/Symbol bullets that extract as letters).
STRONG_BULLETS = '•●▪■◆❖➢➤►✓✔Øü'
WEAK_BULLETS = 'zl?-–*'  # only bullets when followed by a space
BULLETS = STRONG_BULLETS + WEAK_BULLETS
# Heading may be preceded on the same line by a glued running head ("Processing4.1 OBJECTIVES").
# "LEARING" is a misprint in MPCE-046 Block 1.
HEADING = re.compile(r'(?<![\d.])(\d+)\.(\d+)\s*((?:LEARNING\s+|LEARING\s+)?(?:OBJECTIVES|OUTCOMES))[\'’]?\s*$', re.M)

_cache = {}


def resolve(rel):
    p = ROOT / rel
    if p.exists():
        return p
    q = FALLBACK / rel
    return q if q.exists() else None


def page_texts(path):
    """Page texts with page numbers stripped and recurring running-head lines removed."""
    if path in _cache:
        return _cache[path]
    raw = [(p.extract_text() or '').replace(' ', ' ') for p in PdfReader(path).pages]
    pages = []
    for t in raw:
        lines = [l.rstrip() for l in t.split('\n')]
        # Leading page number line.
        while lines and re.fullmatch(r'\s*\d{1,3}\s*', lines[0]):
            lines.pop(0)
        pages.append(lines)
    # Running heads: lines that recur on 3+ pages near the top of the page.
    counts = Counter()
    for lines in pages:
        for l in set(x.strip() for x in lines[:6]):
            if l:
                counts[l] += 1
    # Never treat body-like lines (the objectives lead sentence, bullets, numbered headings) as heads.
    heads = {l for l, n in counts.items() if n >= 3 and not re.search(r'[:;.]$|able to|^\d+\.\d+', l) and not bullet_of(l)}
    alltext = '\n'.join(raw)
    cleaned = []
    for lines in pages:
        out, top = [], True
        for i, l in enumerate(lines):
            s = l.strip()
            if top and i < 6 and s in heads:
                continue
            if top and i < 6:
                # A running head glued to the first body line, e.g. "Intelligence and Creativity • Discuss ...".
                # "Group Dynamicsl define ..." is the same with an 'l' (Wingdings) bullet and no space.
                for h in sorted(heads, key=len, reverse=True):
                    if s.startswith(h + ' ') and bullet_of(s[len(h) + 1:]):
                        s = s[len(h) + 1:]
                        break
                    if s.startswith(h + 'l ') and s[len(h) + 2:len(h) + 3].isalpha():
                        s = s[len(h):]
                        break
                else:
                    # Same, for a Title-Case head not detected by the page-top count
                    # ("Variables and Constructs• Discuss ...", "Aggression and Violencel Explain ...");
                    # only stripped if that text recurs in the block (i.e. really is a running head).
                    m = re.match(r'([A-Z][\w’\'()-]*(?:\s+(?:[A-Z][\w’\'()-]*|and|of|in|the|to|for|&))*?)(?:\s*(?=[•●-]\s)|(?=l [A-Za-z]))', s)
                    if m and alltext.count(m[1]) >= 3 and re.search(r'^\s*' + re.escape(m[1]) + r'\s*$', alltext, re.M):
                        SIDEBAR_DROPS.append(m[1])
                        s = s[m.end():]
            top = top and i < 6
            out.append(s)
        # Page number glued to the end of the page's last line ("...life span;30", "...teamwork.1 8").
        while out and not out[-1]:
            out.pop()
        if out:
            out[-1] = re.sub(r'(?<=[;.:,])\s*\d(?:\s?\d){0,2}$', '', out[-1])
        cleaned.append(out)
    _cache[path] = (cleaned, heads)
    return _cache[path]


HYPHEN_JOINS = []
SIDEBAR_DROPS = []


def norm(s):
    # Hyphenated line break: join the halves, keeping the printed hyphen (IGNOU blocks
    # break lines at compound hyphens such as "self-\nactualised", not mid-word).
    for m in re.finditer(r'(\w+)-\s*\n\s*(\w+)', s):
        HYPHEN_JOINS.append(f'{m[1]}-{m[2]}')
    s = re.sub(r'(?<=\w)-\s*\n\s*(?=\w)', '-', s)
    return re.sub(r'\s+', ' ', s).strip()


def bullet_of(line):
    s = line.lstrip()
    if not s:
        return None
    if s[0] in STRONG_BULLETS or '' <= s[0] <= '':  # symbol-font bullets extract as private-use chars
        return s[0]
    if s[0] in WEAK_BULLETS and s[1:2] == ' ':
        return s[0]
    return None


def parse_section(body):
    """Split an objectives body into (intro, items)."""
    # Drop blank lines and stray page-number lines.
    lines = [l for l in body.split('\n') if l.strip() and not re.fullmatch(r'\s*\d{1,3}\s*', l)]
    if not lines:
        return None, []
    intro_lines, rest = [], lines
    # Intro: everything up to and including the first line that ends with ':' or ','
    # ("After studying this Unit you will be able to,").
    for i, l in enumerate(lines[:6]):
        if re.search(r'(:|able to,)\s*$', l):
            intro_lines, rest = lines[:i + 1], lines[i + 1:]
            break
    if not rest:
        return None, []
    glyph = bullet_of(rest[0])
    items = []
    if glyph:
        cur = None
        for l in rest:
            s = l.strip()
            if s.startswith(glyph) and bullet_of(s) == glyph:
                if cur is not None:
                    items.append(cur)
                cur = s[1:].lstrip()
            elif s.endswith(glyph) and glyph in STRONG_BULLETS:
                # Extraction quirk: the bullet lands at the end of its line.
                if cur is not None:
                    items.append(cur)
                cur = s[:-1].rstrip()
            elif cur is not None:
                if re.search(r'\.\s*$', cur):
                    break  # Item list ended with '.'; what follows is ordinary prose.
                cur += '\n' + s
            else:
                return None, []
        if cur is not None:
            items.append(cur)
    else:
        # No glyphs: one item per line ending in ';' / '.' / 'and' (continuations joined).
        cur = ''
        for l in rest:
            cur = (cur + '\n' + l) if cur else l
            if re.search(r'(;|\.|; and|;and| and)\s*$', l.strip()):
                items.append(cur)
                cur = ''
        if cur:
            items.append(cur)
    intro = norm('\n'.join(intro_lines)) if intro_lines else None
    # A dangling opening quote at the very end of an item is a stray glyph, not text.
    items = [re.sub(r'\s+[‘“]$', '', norm(i)) for i in items]
    return intro, [i for i in items if i]


def find_objectives(pages, start, end):
    """Return (intro, items, page) for the unit spanning pages[start-1:end]."""
    text, offsets = '', []
    for p in range(start - 1, end):
        offsets.append((len(text), p + 1))
        text += '\n'.join(pages[p]) + '\n'
    for m in HEADING.finditer(text):
        a, b = int(m[1]), int(m[2])
        after = text[m.end():]
        # Skip the Structure table of contents (immediately another numbered line).
        if re.match(rf'\s*{a}\.\d+\s', after):
            continue
        # Next numbered upper-case heading of the same unit (a running head may be glued in front).
        nxt = next((n for n in re.finditer(rf'(?<![\d.]){a}\.(\d+)\s+[A-Z](?:[A-Z’\'(]| [A-Z])', after) if int(n[1]) > b), None)
        if not nxt:
            continue
        body = after[:nxt.start()]
        intro, items = parse_section(body)
        if not items:
            continue
        page = max(p for off, p in offsets if off <= m.start())
        return intro, items, page
    return None


def main():
    data, gaps = {}, []
    reg_courses = [c for p in REG['programmes'] for c in p['courses'] if c.get('blocks')]
    cat_by_code = {c['code']: c for c in CATALOGUE['courses']}
    for reg in reg_courses:
        code = reg['code']
        cat = cat_by_code[code]
        units = cat['units']
        for i, u in enumerate(units):
            src = unquote(u['source'].split('#')[0])
            nxt = units[i + 1] if i + 1 < len(units) else None
            path = resolve(src)
            if not path:
                gaps.append({'course': code, 'block': u['block'], 'unit': u['unit'], 'reason': f'PDF not available: {src}'})
                continue
            pages, _ = page_texts(path)
            end = (nxt['page'] - 1) if nxt and nxt['block'] == u['block'] else len(pages)
            found = find_objectives(pages, u['page'], end)
            if not found:
                gaps.append({'course': code, 'block': u['block'], 'unit': u['unit'], 'reason': 'No Objectives / Learning Outcomes section found in the unit text'})
                continue
            intro, items, page = found
            entry = {'intro': intro, 'items': items, 'source': src, 'page': page}
            if not intro:
                del entry['intro']
            data.setdefault(code, {}).setdefault(str(u['block']), {})[str(u['unit'])] = entry
    total = sum(len(c['units']) for c in cat_by_code.values() if c['code'] in data or any(g['course'] == c['code'] for g in gaps))
    found_n = sum(len(us) for blocks in data.values() for us in blocks.values())
    out = {'$comment': 'Generated by scripts/extract_objectives.py from the prescribed block PDFs. Verbatim text (light whitespace/bullet normalisation only). Do not edit by hand.'}
    out.update(data)
    out['gaps'] = gaps
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + '\n')
    print(f'Objectives for {found_n}/{total} units; {len(gaps)} gaps. Wrote {OUT.relative_to(ROOT)}')
    for g in gaps:
        print('  gap:', g)
    if SIDEBAR_DROPS:
        print('  running-head fragments removed from item lines:', ', '.join(SIDEBAR_DROPS))
    if HYPHEN_JOINS:
        print('  hyphenated line breaks joined (hyphen kept):', ', '.join(sorted(set(HYPHEN_JOINS))))
    return 0


if __name__ == '__main__':
    sys.exit(main())
