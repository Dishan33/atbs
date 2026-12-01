"""Extract each unit's official end sections from the prescribed IGNOU block PDFs.

Run with Python 3 and pypdf:

    /tmp/atbs-venv/bin/python scripts/extract_unit_sections.py

Writes data/unit-sections.json:

    {"<COURSE>": {"<block>": {"<unit>": {
        "summary":  {"paragraphs": [...], "source", "page"},          # "Let Us Sum Up" / "Summary"
        "keywords": {"items": [{"term", "definition"} | "text"], "source", "page"},  # "Key Words" / "Glossary"
        "questions": {"items": [...], "source", "page"},              # "Unit End Questions"
        "selfAssessment": [{"title", "items", "page", "answers"?}]    # boxes inside the unit
    }}}, "gaps": [...]}

Units are located exactly as in scripts/extract_objectives.py (block PDF and start
page from coursework-data.js; the unit runs up to the page before the next unit).
The "Structure" table of contents at the top of each unit lists the same headings
in mixed case; only the upper-case section headings in the body are used. Each
section ends at the next numbered heading of the unit.

Text is read with pypdf's layout mode, which keeps the margin running heads,
the glossary's term column and paragraph breaks apart. Running heads, page
numbers and bullet glyphs are removed and hyphenated line breaks joined (hyphen
kept, as in extract_objectives.py); otherwise the text is verbatim. Answers to
self-assessment boxes are kept only when the PDF prints an answer list whose
number and item count match the box. Sections not found are omitted and listed
under "gaps". Nothing is paraphrased.
"""
from collections import Counter
from urllib.parse import unquote
import json
import logging
import re
import sys

from pypdf import PdfReader

sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from extract_objectives import ROOT, REG, CATALOGUE, resolve, norm, bullet_of, page_texts, HYPHEN_JOINS  # noqa: E402

logging.getLogger('pypdf').setLevel(logging.ERROR)

OUT = ROOT / 'data' / 'unit-sections.json'
SIDEBARS = Counter()   # running-head fragments removed from the margins
DROPPED = []           # (unit, section, reason): partial omissions, reported under "gaps"
RAW = {}               # path -> [(plain text, layout text)] per page, unmodified
_cache = {}


def indent_of(s):
    return len(s) - len(s.lstrip(' '))


def layout_pages(path):
    """Per page: list of (indent, text) with margin running heads and page numbers removed.

    indent is measured from the page's body margin; '' marks a blank line."""
    if path in _cache:
        return _cache[path]
    pages, local, before = [], Counter(), Counter(SIDEBARS)
    RAW[path] = []
    for pg in PdfReader(path).pages:
        lay = pg.extract_text(extraction_mode='layout') or ''
        RAW[path].append((pg.extract_text() or '', lay))  # untouched page text, for the verification gate
        raw = lay.replace('\xa0', ' ').split('\n')
        raw = [l.rstrip() for l in raw]
        ind = Counter(indent_of(l) for l in raw if len(l.strip()) > 50)
        margin = min((i for i, n in ind.items() if n >= max(3, ind.most_common(1)[0][1] // 3)), default=0) if ind else 0
        out = []
        for l in raw:
            if not l.strip():
                out.append((0, ''))
                continue
            if re.fullmatch(r'\s*\d{1,3}\s*', l) or re.fullmatch(r'\s*[.…_]{10,}\s*', l):
                out.append((0, ''))  # page number / dotted answer line
                continue
            start = indent_of(l)
            # Left-margin running head (even pages: body starts at col >= 20).
            if margin >= 20 and start < margin - 5:
                m = re.search(r' {4,}', l[start:])
                if m and start + m.end() >= margin - 3:
                    SIDEBARS[re.sub(r'\s+', ' ', l[start:start + m.start()])] += 1
                    l = ' ' * (start + m.end()) + l[start + m.end():]
                    start = indent_of(l)
                elif len(l) <= margin:
                    SIDEBARS[l.strip()] += 1
                    out.append((0, ''))
                    continue
            # Right-margin running head (odd pages: body starts near col 0, head after col 80).
            if margin < 20:
                m = next((g for g in re.finditer(r' {6,}(?=\S)', l) if g.end() >= 80), None)
                if m and re.fullmatch(r'[\s()\[\]_.…TF/]*', l[m.end():]):
                    m = None  # an answer blank such as "(   )" or "T / F", not a running head
                if m and l[:m.start()].strip():
                    SIDEBARS[re.sub(r'\s+', ' ', l[m.end():])] += 1
                    l = l[:m.start()]
                elif start >= 80:
                    SIDEBARS[l.strip()] += 1
                    out.append((0, ''))
                    continue
            out.append((max(0, start - margin), l[start:], start))
        pages.append(out)
        for x in SIDEBARS:
            if SIDEBARS[x] > before[x]:
                local[x] += SIDEBARS[x] - before[x]
                before[x] = SIDEBARS[x]
    # Pass 2: pages where the margin could not be measured (tables, short pages) still carry
    # running heads seen (twice or more) elsewhere in this block; strip those fragments by text.
    seen = [f for f, c in local.items() if c >= 2 and len(squash(f)) >= 6]
    # Plus the running heads found at page tops in plain-text mode (extract_objectives.page_texts).
    # (Box headers such as "Self Assessment Questions" also recur near page tops; never treat them as heads.)
    seen += [h for h in page_texts(path)[1] if len(squash(h)) >= 6 and re.fullmatch(r'[A-Z][A-Za-z’\'&,:\- ()]+', h)
             and not BOX.fullmatch(h) and not ANSWER_LABEL.fullmatch(h) and not UNNUMBERED.fullmatch(h) and not STOPLINE.fullmatch(h)]
    frags = {squash(f) for f in seen}
    multi = {squash(f) for f in seen if len(f.split()) >= 2}
    # Heads glued to body text with no space ("Correlation and Regressionlearnt", "anxiety.Bivariate and Multiple").
    glued_rx = [re.compile(r'\s*'.join(re.escape(w) for w in f.split())) for f in sorted(set(seen), key=len, reverse=True)
                if f[:1].isupper() and len(squash(f)) >= 8]
    cleaned = []
    for out in pages:
        res = []
        for item in out:
            if len(item) == 2:
                res.append(item)
                continue
            ind, text, col = item
            # Whole line is a running head.
            if squash(text) in multi or (squash(text) in frags and col >= 70):
                SIDEBARS[text] += 1
                res.append((0, ''))
                continue
            # Running head glued in front ("Correlation and Regression 12)   Discuss ...").
            for g in re.finditer(r' {2,}', text[:70]):
                if squash(text[:g.start()]) in multi:
                    SIDEBARS[re.sub(r'\s+', ' ', text[:g.start()])] += 1
                    ind, text = ind + g.end(), text[g.end():]
                    break
            # Running head left at the end ("...an Organisation behaviour      Management").
            for g in re.finditer(r' {2,}(?=\S)', text):
                tail = squash(text[g.end():])
                if (tail in frags and col + g.end() >= 70 and len(g[0]) >= 8) or (tail in multi and col + g.end() >= 60):
                    SIDEBARS[text[g.end():]] += 1
                    text = text[:g.start()]
                    break
            for rx in glued_rx:
                m = rx.match(text)
                if m and m.end() < len(text) and len(m[0].split()) >= 2 and (
                        text[m.end()].islower() or NUMBERED.match(text[m.end():].lstrip())):
                    SIDEBARS[m[0]] += 1
                    text = text[m.end():]
                    break
                m = rx.search(text)
                if m and m.end() == len(text.rstrip()) and m.start() > 0 and (text[m.start() - 1].islower() or text[m.start() - 1] in '.,;'):
                    SIDEBARS[m[0]] += 1
                    text = text[:m.start()]
                    break
            res.append((ind, text))
        cleaned.append(res)
    _cache[path] = cleaned
    return cleaned


def squash(s):
    return re.sub(r'\s+', '', s)


def unit_lines(code, idx):
    """(unit, [(page_no, indent, text)]) for the idx-th catalogued unit of a course."""
    cat = next(c for c in CATALOGUE['courses'] if c['code'] == code)
    units = cat['units']
    u = units[idx]
    nxt = units[idx + 1] if idx + 1 < len(units) else None
    src = unquote(u['source'].split('#')[0])
    path = resolve(src)
    if not path:
        return u, None
    pages = layout_pages(path)
    end = (nxt['page'] - 1) if nxt and nxt['block'] == u['block'] else len(pages)
    lines = [(p + 1, i, t) for p in range(u['page'] - 1, end) for i, t in pages[p]]
    # Stop at the next UNIT heading (unit boundary inside the page range).
    for k, (p, i, t) in enumerate(lines):
        if k > 40 and re.fullmatch(r'UNIT\s+\d+\s*.*', t.strip()) and p > u['page']:
            lines = lines[:k]
            break
    return u, lines


HEADING = re.compile(r'(\d+)\.(\d+)\s+([A-Z][A-Z’\'\-,&/()~ ]*[A-Z)])')
# Same, with a margin running head left on the line after a wide gap (MPC-006 Block 2 Unit 2).
HEADING_GLUED = re.compile(HEADING.pattern + r' {12,}\S.*')
KINDS = [
    ('summary', re.compile(r'LET\s*US\s*SUM\s*UP|SUMMARY$')),
    ('keywords', re.compile(r'KEY\s*WORDS|GLOSSARY')),
    # "QUESTONS" misprint in MPC-004 Block 3; "F~ND" extraction garble in MPCE-031 Block 4.
    ('questions', re.compile(r'UNIT\s*(?:END|F~ND)\s*QUESTI?ONS?$')),
    ('answers', re.compile(r'ANSWERS?\s+TO\s+(?:THE\s+)?SELF.?ASSESSMENT')),
]
SUBHEAD = re.compile(r'\d+\.\d+(?:\.\d+)+\s+[A-Z]')
STOPLINE = re.compile(r'(?:SUGGESTED\s+READINGS?|REFERENCES)(?:\s+AND\s+[A-Z ]+)?|References|Endnotes|ENDNOTES|Suggested\s+Readings?')
UNNUMBERED = re.compile(r'UNIT\s+END\s+QUESTIONS|LET\s+US\s+SUM\s+UP|KEY\s*WORDS|GLOSSARY')
TERMINAL = re.compile(r'[.?!:;”"’)\]]$')
COMPLETE = re.compile(r'[.?!:;”"’)\]]$|[_—–-]{3,}\)?\.?$|True\s*/\s*False$|\(\s*\)$')
NUMBERED = re.compile(r'(?:Q\.?\s*)?(\d{1,2})\s*[).]\s+(?=\S)')
OPTION = re.compile(r'\(?(?:[a-eA-E]|i{1,3}|iv|vi{0,3})[).]\s|(?:True|False)\b')
BOX = re.compile(r'(?:Self[-\s]*Assessment\s+(?:Questions?|Exercises?)|Check\s+Your\s+Progress)\s*[-–:]?\s*(\d+|[IVX]+)?\s*:?', re.I)
ANSWER_LABEL = re.compile(r'Answers?\s+to\s+(?:the\s+)?Self[-\s]*Assessment\s+Questions?\s*[-–:]?\s*(\d+|[IVX]+)?\s*:?', re.I)


def headings(lines):
    """Upper-case numbered headings of the unit body: [(line index, a, b, title, body start)]."""
    out = []
    unit_a = None
    for k, (p, i, t) in enumerate(lines):
        s = t.strip()
        m = HEADING.fullmatch(s)
        glued = False
        if not m and i <= 40 and HEADING_GLUED.fullmatch(s):
            m, glued = HEADING_GLUED.fullmatch(s), True
        if not m and unit_a is not None and i <= 6 and STOPLINE.fullmatch(s):
            out.append((k, unit_a, None, 'REFERENCES', k + 1))  # unnumbered readings/references: a boundary only
            continue
        if not m and unit_a is not None and i <= 20 and UNNUMBERED.fullmatch(s):
            # End-section heading printed without its number (MPC-006 Block 2 Unit 4, MPCE-031 Block 4 Unit 3).
            out.append((k, unit_a, None, re.sub(r'\s+', ' ', s), k + 1))
            continue
        if not m or i > 40:  # body margin is sometimes mis-measured, hence the generous indent
            continue
        a, b = int(m[1]), int(m[2])
        if unit_a is None:
            unit_a = a
        if a != unit_a:
            continue
        title, j = re.sub(r'\s+', ' ', m[3]), k + 1
        # Heading continued on the next line ("SUGGESTED READINGS AND" / "REFERENCES").
        while j < len(lines) and re.fullmatch(r'[A-Z][A-Z ’\'-]{1,40}', lines[j][2].strip()) and not HEADING.fullmatch(lines[j][2].strip()):
            title += ' ' + re.sub(r'\s+', ' ', lines[j][2].strip())
            j += 1
        if glued:
            SIDEBARS[s[m.end(3):].strip()] += 1
            while j < len(lines) and lines[j][1] >= 40 and len(lines[j][2].strip()) <= 30:
                SIDEBARS[lines[j][2].strip()] += 1  # rest of that running head
                j += 1
        out.append((k, a, b, title, j))
    return out


def clean_text(s):
    """Normalise one extracted piece: join hyphenated breaks, collapse whitespace."""
    return norm(s)


def strip_bullet(s):
    g = bullet_of(s)
    return (s.lstrip()[1:].lstrip(), True) if g else (s, False)


PARA_END = re.compile(r'[.?!][”"’)\]]*$')
PARA_START = re.compile(r'[A-Z“"‘(\d]')


def parse_paragraphs(body, layout_breaks=False):
    """Group body lines into paragraphs. Text is never changed, only where breaks fall.

    Default cues: a blank line, a bullet, a page turn after a complete sentence.
    layout_breaks=True (unit summaries) adds layout cues, because the printed summaries are
    justified prose that often has no blank line between paragraphs:
      * a line ending a sentence that is clearly shorter than the column (< 85% of the median line
        width: the unjustified last line of a paragraph), followed by a line starting with a capital;
      * a first-line indent (a line indented 2-12 columns past the body margin after a sentence end)."""
    paras, cur, state = [], [], {'page': None, 'hanging': False}
    widths = sorted(i + len(t.rstrip()) for _, i, t in body if len(t.strip()) >= 30)
    column = widths[len(widths) // 2] if widths else 0
    indents = Counter(i for _, i, t in body if len(t.strip()) >= 30)
    margin = indents.most_common(1)[0][0] if indents else 0
    prev_len = [0]

    def flush():
        if cur:
            t = clean_text('\n'.join(cur))
            if t:
                paras.append(t)
        cur.clear()

    pending = False
    for p, i, t in body:
        if not t.strip():
            pending = True
            continue
        s, is_bullet = strip_bullet(t.strip())
        turned = state['page'] is not None and p != state['page']
        runs_on = not (TERMINAL.search(cur[-1]) or not s[:1].islower()) if cur else True
        if cur and layout_breaks and not state['hanging']:
            ended = PARA_END.search(cur[-1]) and PARA_START.match(s)
            short = column and prev_len[0] < 0.85 * column
            indented = margin + 2 <= i <= margin + 12 and not is_bullet
            if ((pending and not runs_on) or (turned and TERMINAL.search(cur[-1]))
                    or (ended and (short or indented))):
                flush()
        elif pending and cur:
            # A blank line ends the paragraph unless the sentence plainly runs on
            # (layout mode sometimes leaves a stray blank line mid-sentence or at a page foot).
            if not runs_on:
                flush()
                state['hanging'] = False
        elif turned and cur and TERMINAL.search(cur[-1]):
            flush()
        pending = False
        prev_len[0] = i + len(t.rstrip())
        state['page'] = p
        if is_bullet:
            flush()
            state['hanging'] = True
        elif state['hanging'] and i == 0:
            flush()  # back at the margin after a bullet item
            state['hanging'] = False
        cur.append(s)
    flush()
    return paras


def is_numeric_row(s):
    toks = s.split()
    return len(toks) >= 2 and sum(1 for x in toks if re.fullmatch(r'[-+]?[\d.,]+%?|[-–]', x)) >= 0.6 * len(toks)


def finish_item(item_lines):
    """Join an item's lines. Data-table rows (2+ numeric rows plus their column-header lines)
    are dropped and the item is flagged, since a table cannot be shown as running text."""
    # An answer-column marker ("True/False") printed beside the first line of a wrapped statement
    # lands mid-sentence in the text; take it out of the sentence and put it after the statement.
    marker = False
    for n in range(len(item_lines) - 1):
        m = re.search(r'\s+(True\s*/\s*False|T\s*/\s*F)\s*$', item_lines[n])
        if m:
            item_lines = item_lines[:n] + [item_lines[n][:m.start()]] + item_lines[n + 1:]
            marker = True
    if marker:
        item_lines = item_lines + ['(True/False)']
    rows = [is_numeric_row(s) for s in item_lines]
    if sum(rows) < 2:
        return clean_text('\n'.join(item_lines))
    drop = set(n for n, r in enumerate(rows) if r)
    changed = True
    while changed:
        changed = False
        for n, s in enumerate(item_lines):
            if n in drop or n == 0:
                continue
            near = any(abs(n - d) <= 2 for d in drop)
            # Column-header lines only: short, no sentence punctuation. Lines with question text are kept.
            if near and len(s) <= 40 and not re.search(r'[.?:;]\s|[.?:;]$', s):
                drop.add(n)
                changed = True
    text = clean_text('\n'.join(s for n, s in enumerate(item_lines) if n not in drop))
    return {'text': text, 'table': True} if text else None


ANSWER_LINE = re.compile(r'\d+\)\s*=|\d+\)\s*\(?[a-eA-E]\)?\s*[,.]|\d+\)\s*(?:True|False|T|F)\b')


def parse_numbered(body, with_numbers=False):
    """Numbered items (printed number kept separately). Returns None if the body is not a numbered list.

    An "Answers:" key printed between the questions (MPC-006) becomes {"text", "answerKey": true};
    an unnumbered line after it ("Answer in brief.") becomes {"text", "instruction": true}."""
    items, cur, num, ans, extra, block = [], None, None, None, None, False

    def push():
        nonlocal cur, ans, extra
        if cur is not None:
            items.append((num, finish_item(cur)))
        if ans is not None:
            items.append((None, {'text': clean_text('\n'.join(ans)), 'answerKey': True}))
        if extra is not None:
            items.append((None, {'text': clean_text('\n'.join(extra)), 'instruction': True}))
        cur = ans = extra = None

    for p, i, t in body:
        s = t.strip()
        if not s:
            continue
        if re.match(r'Answers?\s*:', s) and (items or cur):
            push()
            ans, block = [s], bool(re.fullmatch(r'Answers?\s*:', s))  # bare "Answers:" heads a block of answers
            continue
        if ans is not None and extra is None and (ANSWER_LINE.match(s) or (block and not NUMBERED.match(s))):
            ans.append(s)
            continue
        m = NUMBERED.match(s)
        if m:
            push()
            cur, num = [s[m.end():]], m[1]
        elif cur is not None:
            cur.append(s)
        elif ans is not None or extra is not None:
            extra = (extra or []) + [s]
        else:
            return None  # text before the first number
    push()
    items = [(n, x) for n, x in items if x and (not isinstance(x, dict) or x['text'])]
    return items if with_numbers else [x for n, x in items]


def parse_questions(body):
    """(intro, items). A short lead-in before the first number is kept as intro."""
    nonblank = [x for x in body if x[2].strip()]
    first = next((n for n, x in enumerate(nonblank) if NUMBERED.match(x[2].strip())), None)
    if first is not None and first <= 2:
        items = parse_numbered(nonblank[first:], with_numbers=True)
        if items:
            intro = clean_text('\n'.join(x[2].strip() for x in nonblank[:first])) or None
            return intro, [x for n, x in items], [n for n, x in items]
    # Unnumbered: one question per paragraph, split after each '?'.
    out = []
    for para in parse_paragraphs(body):
        out += re.split(r'(?<=\?)\s+(?=[A-Z])', para)
    return None, out, None


TERM_COL = 4  # glossary terms start at the body margin (give or take a few columns)


def parse_glossary(body):
    lines = [(p, i, t.rstrip()) for p, i, t in body if t.strip()]
    # "Term : definition", also "Flow:A short-term ..." (no space after the colon).
    colon = re.compile(r'(\S[^:]{0,60}?)\s*:(?:\s+|(?=[A-Z]))(\S.*)$')
    # "Learning              A relatively permanent change ..." (columns separated only by a wide gap; MPCE-031 Block 4).
    gap = re.compile(r'([A-Z][^:]{0,40}?\S) {5,}(\S.*)$')
    n_colon = sum(1 for _, i, t in lines if i <= TERM_COL and colon.match(t))
    n_gap = sum(1 for _, i, t in lines if i <= TERM_COL and gap.match(t))
    gap_mode = n_colon < max(1, len(lines) // 6) and n_gap >= max(2, len(lines) // 6)
    if n_colon < max(1, len(lines) // 6) and not gap_mode:
        # Not a term : definition list; keep each paragraph / bullet as a plain string.
        return parse_paragraphs(body), []
    entries, plain, def_col = [], [], None
    for p, i, t in lines:
        m = (colon.match(t) or (gap.match(t) if gap_mode else None)) if i <= TERM_COL else None
        if m:
            # Two-column layout (wide gap around the colon, or gap-separated) vs inline "Term: definition",
            # whose wrapped lines are always definition text.
            columnar = gap_mode or bool(re.search(r' {3,}:|: {3,}', t))
            # A wide gap inside the definition means the term column overlapped it in the
            # PDF text ("causes thevariable      dependent variable."); such entries are dropped.
            entries.append([m[1], m[2], bool(re.search(r'\S {8,}\S', m[2])), columnar])
            def_col = i + m.start(2)
            continue
        if not entries:
            plain.append(t.strip())
            continue
        columnar = entries[-1][3]
        g = re.search(r' {3,}(\S.*)$', t) if i <= TERM_COL and columnar else None
        if g and t[:g.start()].strip():
            entries[-1][0] += '\n' + t[:g.start()].strip()      # term continued in the left column
            part = g[1]
        elif columnar and i <= TERM_COL and def_col and i + len(t.strip()) < def_col - 2:
            entries[-1][0] += '\n' + t.strip()                   # term continuation only
            continue
        else:
            part = t.strip()
        entries[-1][1] += '\n' + part
        entries[-1][2] = entries[-1][2] or bool(re.search(r'\S {8,}\S', part))
    items = [clean_text(x) for x in plain]
    items += [{'term': clean_text(a), 'definition': clean_text(b)} for a, b, bad, _ in entries if not bad]
    dropped = [clean_text(a) for a, b, bad, _ in entries if bad]
    return items, dropped


def find_boxes(lines, stop):
    """Self-assessment / check-your-progress boxes before line index `stop`."""
    boxes = []
    k = 0
    while k < stop:
        p, i, t = lines[k]
        s = t.strip()
        if not BOX.fullmatch(s) or ANSWER_LABEL.fullmatch(s):
            k += 1
            continue
        title = re.sub(r'\s+', ' ', s).rstrip(':').strip()
        j, intro, items, cur, expect, last_opt, answer_key, parts = k + 1, [], [], None, 1, False, None, []
        while j < stop:
            pj, ij, tj = lines[j]
            sj = tj.strip()
            if not sj:
                if cur is not None:
                    # Blank line: the box goes on only with the next number, an option line,
                    # or the rest of an unfinished item.
                    nxt = next((x for x in lines[j + 1:j + 6] if x[2].strip()), None)
                    ns = nxt[2].strip() if nxt else ''
                    n = NUMBERED.match(ns)
                    if not ((n and int(n[1]) == expect) or OPTION.match(ns)
                            or (not COMPLETE.search(cur[-1]) and not last_opt and nxt and nxt[0] == pj + 1 and not HEADING.fullmatch(ns))):
                        break
                j += 1
                continue
            if HEADING.fullmatch(sj) or BOX.fullmatch(sj) or SUBHEAD.match(sj):
                break
            if cur is not None and re.match(r'Answers?\s*(?:Key)?\s*[:\-–]', sj, re.I):
                # Answer key printed inside the box itself ("Answer: 1) T, 2) F, ...").
                key = [sj]
                while j + 1 < stop and lines[j + 1][2].strip() and not HEADING.fullmatch(lines[j + 1][2].strip()):
                    j += 1
                    key.append(lines[j][2].strip())
                answer_key = clean_text('\n'.join(key))
                j += 1
                break
            n = NUMBERED.match(sj)
            if cur is not None and re.match(r'[A-H]\)\s+\S', sj) and COMPLETE.search(cur[-1]):
                # Second part of the box ("B) Fill in the blanks"): numbering restarts.
                items.append(cur)
                parts.append((intro, items))
                intro, items, cur, expect, last_opt = [sj], [], None, 1, False
            elif n and int(n[1]) == expect:
                if cur is not None:
                    items.append(cur)
                cur, expect, last_opt = [sj[n.end():]], expect + 1, False
            elif cur is None:
                if len(intro) >= 2:
                    break
                intro.append(sj)
            else:
                opt = bool(OPTION.match(sj))
                if not opt and ij <= i + 2 and (last_opt or COMPLETE.search(cur[-1])):
                    break  # prose after the last item
                cur.append(sj)
                last_opt = opt or (last_opt and ij > i + 2)
            j += 1
        if cur is not None:
            items.append(cur)
        parts.append((intro, items))
        for n_part, (intro, items) in enumerate(parts):
            items = [x for x in (finish_item(x) for x in items) if x]
            if not items:
                continue
            box = {'title': title, 'items': items, 'page': p}
            if n_part:
                box['part'] = n_part + 1
            if intro:
                box['intro'] = clean_text('\n'.join(intro))
            if answer_key and n_part == len(parts) - 1:
                box['answerKey'] = answer_key
            boxes.append(box)
        k = max(j, k + 1)
    return boxes


def parse_answers(body):
    """Answer lists keyed by box number: {"1": [...], ...}; an unlabelled list is keyed ""."""
    groups, key, cur = {}, None, []
    for p, i, t in body:
        m = ANSWER_LABEL.fullmatch(t.strip())
        if m:
            if key is not None:
                groups[key] = cur
            key, cur = (m[1] or ''), []
            continue
        if key is None:
            key = ''
        cur.append((p, i, t))
    if key is not None:
        groups[key] = cur
    return {k: parse_numbered(v) for k, v in groups.items()}


# ---- Verification gate -------------------------------------------------------------------------
# Every extracted string must be found in the untouched PDF text (pypdf plain or layout mode) near its
# page: either as a contiguous run of letters/digits, or word by word in order with only a few foreign
# words in between (page numbers, running heads, the other glossary column). Anything else is dropped
# and listed under "gaps".
MAXGAP, MAXGAP_TERM, FOREIGN_FRAC = 14, 40, 0.35
_win = {}


def _n(s):
    return ''.join(c for c in s.lower() if c.isalnum())


def _words(s):
    return [w for w in (_n(x) for x in re.split(r'[\s\-–—/]+', s)) if w]


def _window(path, page, after):
    key = (path, page, after)
    if key not in _win:
        pages = RAW[path]
        a, b = max(0, page - 2), min(len(pages), page + after)
        plain = ' '.join(pages[k][0] for k in range(a, b))
        lay = ' '.join(pages[k][1] for k in range(a, b))
        pw = _words(plain)
        _win[key] = (_n(plain), _n(lay), pw, _words(lay), set(pw), set(zip(pw, pw[1:])))
    return _win[key]


def _in_order(iw, rw, maxgap):
    if not iw:
        return True
    for s in (k for k, w in enumerate(rw) if w == iw[0]):
        pos, foreign = s, 0
        for w in iw[1:]:
            g = next((g for g in range(maxgap + 1) if pos + 1 + g < len(rw) and rw[pos + 1 + g] == w), None)
            if g is None:
                break
            foreign, pos = foreign + g, pos + 1 + g
        else:
            if maxgap > MAXGAP or foreign <= max(3, FOREIGN_FRAC * len(iw)):
                return True
    return False


def verified(text, path, page, after, maxgap=MAXGAP):
    pn, ln, pw, lw, _, _ = _window(path, page, after)
    t = _n(text)
    return not t or t in pn or t in ln or _in_order(_words(text), pw, maxgap) or _in_order(_words(text), lw, maxgap)


GLUE_FIXES = Counter()


def repair_glue(text, path, page, after):
    """Layout mode sometimes drops the space between two words ("broadlygrouped"); plain mode keeps it.
    Re-insert the space only where plain text has exactly those two words side by side."""
    _, _, _, _, vocab, bigrams = _window(path, page, after)

    def fix(tok):
        core = _n(tok)
        if len(core) < 7 or core in vocab or not tok.isascii():
            return tok
        if not tok.strip('.,;:?!()[]"\'').isalpha():  # only plain glued letters; never split hyphenated or slashed words
            return tok
        for k in range(2, len(core) - 1):
            if (core[:k], core[k:]) in bigrams:
                seen = 0
                for idx, ch in enumerate(tok):  # split after the k-th letter/digit
                    seen += ch.isalnum()
                    if seen == k:
                        GLUE_FIXES[f'{tok} -> {tok[:idx + 1]} {tok[idx + 1:]}'] += 1
                        return tok[:idx + 1] + ' ' + tok[idx + 1:]
        return tok
    return ' '.join(fix(t) for t in text.split(' '))


def gate(entry, u, path):
    """Repair glued words, then drop every string that cannot be verified (recorded in DROPPED)."""
    def ok(sec, text, page, after, maxgap=MAXGAP):
        if verified(text, path, page, after, maxgap):
            return True
        # Say so when the PDF text there carries a data table (a worked example printed inside the text).
        rows = sum(1 for k in (page - 1, page) if 0 <= k < len(RAW[path])
                   for line in RAW[path][k][0].split('\n') if is_numeric_row(line))
        why = '; the PDF text around it contains a data table, which splits the passage' if rows >= 3 else ''
        DROPPED.append((u, sec, f'could not verify against PDF text{why}: “{text[:100]}”'))
        return False

    def fixed(x, page, after):
        if isinstance(x, dict):
            return {k: (repair_glue(v, path, page, after) if k in ('text', 'term', 'definition') else v) for k, v in x.items()}
        return repair_glue(x, path, page, after)

    if 'summary' in entry:
        s = entry['summary']
        s['paragraphs'] = [p for p in (fixed(x, s['page'], 5) for x in s['paragraphs']) if ok('summary', p, s['page'], 5)]
        if not s['paragraphs']:
            del entry['summary']
    if 'keywords' in entry:
        s, keep = entry['keywords'], []
        for x in (fixed(x, s['page'], 5) for x in s['items']):
            if isinstance(x, dict):
                if ok('keywords', x['term'], s['page'], 5, MAXGAP_TERM) and ok('keywords', x['definition'], s['page'], 5):
                    keep.append(x)
            elif ok('keywords', x, s['page'], 5):
                keep.append(x)
        s['items'] = keep
        if not keep:
            del entry['keywords']
    if 'questions' in entry:
        s = entry['questions']
        if s.get('intro'):
            s['intro'] = fixed(s['intro'], s['page'], 5)
            if not ok('questions', s['intro'], s['page'], 5):
                del s['intro']
        nums = s.get('numbers') or [None] * len(s['items'])
        pairs = [(n, fixed(x, s['page'], 5)) for n, x in zip(nums, s['items'])]
        pairs = [(n, x) for n, x in pairs if ok('questions', x['text'] if isinstance(x, dict) else x, s['page'], 5)]
        s['items'] = [x for n, x in pairs]
        if 'numbers' in s:
            s['numbers'] = [n for n, x in pairs]
        if not s['items']:
            del entry['questions']
    if 'selfAssessment' in entry:
        keep = []
        for b in entry['selfAssessment']:
            if b.get('intro'):
                b['intro'] = fixed(b['intro'], b['page'], 3)
                if not ok('selfAssessment', b['intro'], b['page'], 3):
                    del b['intro']
            b['items'] = [x for x in (fixed(x, b['page'], 3) for x in b['items'])
                          if ok('selfAssessment', x['text'] if isinstance(x, dict) else x, b['page'], 3)]
            if b.get('answers'):
                ans = [fixed(x, b['page'], 45) for x in b['answers']]
                # Answers are kept only as a complete, verified set matching the items.
                if not all(ok('selfAssessment', x['text'] if isinstance(x, dict) else x, b['page'], 45) for x in ans) or len(ans) != len(b['items']):
                    del b['answers']
                else:
                    b['answers'] = ans
            if b.get('answerKey'):
                b['answerKey'] = fixed(b['answerKey'], b['page'], 45)
                if not ok('selfAssessment', b['answerKey'], b['page'], 45):
                    del b['answerKey']
            if b['items']:
                keep.append(b)
        entry['selfAssessment'] = keep
        if not keep:
            del entry['selfAssessment']
    return entry


def extract_unit(code, idx):
    u, lines = unit_lines(code, idx)
    src = unquote(u['source'].split('#')[0])
    if lines is None:
        return u, None, f'PDF not available: {src}'
    hs = headings(lines)
    found = {}
    for n, (k, a, b, title, start) in enumerate(hs):
        end = hs[n + 1][0] if n + 1 < len(hs) else len(lines)
        kind = next((name for name, rx in KINDS if rx.search(title)), None)
        if not kind or kind in found:
            continue
        body = lines[start:end]
        if not any(t.strip() for _, _, t in body):
            continue
        found[kind] = (body, lines[k][0], k)
    entry = {}
    if 'summary' in found:
        body, page, _ = found['summary']
        paras = parse_paragraphs(body, layout_breaks=True)
        if paras:
            entry['summary'] = {'paragraphs': paras, 'source': src, 'page': page}
    if 'keywords' in found:
        body, page, _ = found['keywords']
        items, dropped = parse_glossary(body)
        if items:
            entry['keywords'] = {'items': items, 'source': src, 'page': page}
        if dropped:
            DROPPED.append((u, 'keywords', 'Entries omitted because the term and definition columns overlap in the PDF text: ' + '; '.join(dropped)))
    if 'questions' in found:
        body, page, _ = found['questions']
        intro, items, numbers = parse_questions(body)
        if items:
            entry['questions'] = {'items': items, 'source': src, 'page': page}
            if intro:
                entry['questions']['intro'] = intro
            # Printed numbers, kept only where they are not simply 1, 2, 3, ... (restarts, misprints, answer keys).
            if numbers and numbers != [str(k + 1) for k in range(len(numbers))]:
                entry['questions']['numbers'] = numbers
    # Boxes inside the unit text, before the first end section.
    first_end = min([v[2] for v in found.values()] + [len(lines)])
    boxes = find_boxes(lines, first_end)
    if boxes:
        answers = parse_answers(found['answers'][0]) if 'answers' in found else {}
        for b in boxes:
            m = re.search(r'(\d+|[IVX]+)$', b['title'])
            key = m[1] if m else ('' if len(boxes) == 1 else None)
            ans = answers.get(key) if key is not None else None
            if ans and len(ans) == len(b['items']) and all(isinstance(a, str) for a in ans):
                b['answers'] = ans
            b['source'] = src
        # One compact row per box ("1) 1. (b) 2 (d) 3. (a) ..." in MPC-003): row k answers box k,
        # used only when the row count equals the box count and each row has one answer per item.
        rows = answers.get('') or []
        if (rows and len(rows) == len(boxes) and not any(b.get('answers') for b in boxes)
                and all(isinstance(r, str) and len(re.findall(r'\([a-eA-E]\)', r)) == len(b['items']) for r, b in zip(rows, boxes))):
            for r, b in zip(rows, boxes):
                b['answerKey'] = r
        entry['selfAssessment'] = boxes
    entry = gate(entry, u, resolve(src))
    return u, entry, None


SECTION_LABELS = [('summary', '"Let Us Sum Up" / "Summary"'), ('keywords', '"Key Words" / "Glossary"'), ('questions', '"Unit End Questions"')]


def main():
    data, gaps = {}, []
    stats = Counter()
    reg_courses = [c for p in REG['programmes'] for c in p['courses'] if c.get('blocks')]
    cat_by_code = {c['code']: c for c in CATALOGUE['courses']}
    for reg in reg_courses:
        code = reg['code']
        for idx in range(len(cat_by_code[code]['units'])):
            u, entry, err = extract_unit(code, idx)
            where = {'course': code, 'block': u['block'], 'unit': u['unit']}
            if err:
                gaps.append({**where, 'section': 'all', 'reason': err})
                continue
            for sec, label in SECTION_LABELS:
                if sec in entry:
                    stats[(code, sec)] += 1
                elif any(d[1] == sec for d in DROPPED):
                    # The section exists but the verification gate dropped all of it: one gap with the real reason.
                    reasons = [d[2] for d in DROPPED if d[1] == sec]
                    DROPPED[:] = [d for d in DROPPED if d[1] != sec]
                    gaps.append({**where, 'section': sec, 'reason': f'{label} section found but dropped by the verification gate ({"; ".join(reasons)})'})
                else:
                    gaps.append({**where, 'section': sec, 'reason': f'No {label} section found in the unit text'})
            if entry.get('selfAssessment'):
                stats[(code, 'selfAssessment')] += 1
                stats[(code, 'answers')] += sum(1 for b in entry['selfAssessment'] if b.get('answers') or b.get('answerKey'))
                stats[(code, 'boxes')] += len(entry['selfAssessment'])
            for du, sec, reason in DROPPED:
                gaps.append({**where, 'section': sec, 'partial': True, 'reason': reason})
            DROPPED.clear()
            if entry:
                data.setdefault(code, {}).setdefault(str(u['block']), {})[str(u['unit'])] = entry
    out = {'$comment': 'Generated by scripts/extract_unit_sections.py from the prescribed block PDFs. Verbatim text (running heads, page numbers and bullet glyphs removed; hyphenated line breaks joined). Do not edit by hand.'}
    out.update(data)
    out['gaps'] = gaps
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + '\n')
    for code in [c['code'] for c in reg_courses]:
        n = len(cat_by_code[code]['units'])
        print(f'{code}: summary {stats[(code, "summary")]}/{n}, key words {stats[(code, "keywords")]}/{n}, '
              f'questions {stats[(code, "questions")]}/{n}, self-assessment boxes {stats[(code, "boxes")]} '
              f'in {stats[(code, "selfAssessment")]} units ({stats[(code, "answers")]} with matched answers)')
    print(f'{len(gaps)} gaps. Wrote {OUT.relative_to(ROOT)}')
    print('  margin running heads removed (top 15):', '; '.join(f'{k} ×{v}' for k, v in SIDEBARS.most_common(15)))
    if GLUE_FIXES:
        print(f'  glued words repaired: {sum(GLUE_FIXES.values())}', '; '.join(GLUE_FIXES))
    if HYPHEN_JOINS:
        print(f'  hyphenated line breaks joined (hyphen kept): {len(set(HYPHEN_JOINS))}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
