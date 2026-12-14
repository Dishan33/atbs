"""BAPCH past-paper (PYQ) data and analysis pages: BPCC-101 to BPCC-114. Called from scripts/build_pyq_analysis.py.

Same lane inputs and checks as the MAPC courses there, adjusted for a structure-only programme
(docs/ADDING_A_PROGRAMME.md, "Structure-only programmes"):

  _lane_papers/pyq2/<CODE>_final.json   verified papers: url, sha256, pages, printed note, and per question the
                                        printed text, printed mark split, unit, label and review evidence
  _lane_papers/text/<CODE>_<month><year>.txt   text layer of each official paper

- Question text was taken from each paper's text layer (English part only) and is checked here again, word for
  word, against that text layer. The printed scheme (time, maximum marks, the "answer any five" note, eight
  questions in two sections, each question's printed marks adding up to 10) is asserted per paper.
- Units were proposed by two local models (gpt-oss:20b, qwen3:14b) from the headings and objectives of each
  eGyanKosh unit PDF and settled by review against the unit text (BPCC-109 onwards: review only, no model
  proposals; the final JSON says which via `modelProposals`); the evidence string for every tag is kept in
  the final JSON. A question gets a unit only when the unit text clearly covers it. Otherwise it stays unmapped
  (topic row unit = null, as on the MAPC pages) and `unmapped` records why, shown on the page as a visible tag:
  "spans" (sub-parts taught in different units), "uncertain" (no single unit is a clear match) or "none" (no
  unit of the course teaches it).
- BAPCH has no unit pages on this site: unit names come from data/programmes/bapch-structure.json and link to
  their eGyanKosh unit pages. Pages are written to ba-psychology/<code>-pyq.html and link back to the
  generated course page. Revision progress uses study-progress.js and account-sync.js (same unit-row pattern
  as MAPC PYQ pages, keyed by course slug e.g. bpcc101). The MAPC paper viewer is not used.
"""
import json
import re
from html import escape
from pathlib import Path

import pyq_layout

ROOT = Path(__file__).resolve().parents[1]
LANE = ROOT / '_lane_papers'
STRUCTURE = ROOT / 'data/programmes/bapch-structure.json'
FOLDER = 'ba-psychology'

DOWNLOADED_BY_COURSE = {
    'BPCC-101': '8 December 2026', 'BPCC-102': '8 December 2026', 'BPCC-103': '8 December 2026', 'BPCC-104': '8 December 2026',
    'BPCC-105': '11 December 2026', 'BPCC-106': '11 December 2026', 'BPCC-107': '11 December 2026', 'BPCC-108': '11 December 2026',
    'BPCC-109': '12 December 2026', 'BPCC-110': '12 December 2026', 'BPCC-111': '12 December 2026',
    'BPCC-112': '12 December 2026', 'BPCC-113': '12 December 2026', 'BPCC-114': '12 December 2026',
}
COURSES = {c: dict(file=f'{c.lower()}-pyq.html', course=f'{c.lower()}.html', downloaded=d) for c, d in DOWNLOADED_BY_COURSE.items()}
# First session looked for. BAPCH began after the June 2019 exams; earlier sessions were not searched.
CHECKED_FROM = 'jun-2019'
DOWNLOADED = '8 December 2026'
UNMAPPED_TAG = {'spans': 'Spans units', 'uncertain': 'Uncertain', 'none': 'No unit'}
FURNITURE = re.compile(r'^(\[\s*\d+\s*\].*|.*P\s*\.\s*T\s*\.\s*O\s*\.?\s*$|No\. of Printed Pages.*|[A-Z]?[-–]?\d{3,5}/BPCC[-–]\s*1[01]\d.*|BPCC\s*[-–]\s*1[01]\d(\s+\d+)?(\s+P\.?\s*T\.?\s*O\.?)?|Lot-\w+.*|×(\s*×)*)\s*$')


def norm(s):
    s = s.replace('–', '-').replace('—', '-').replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"')
    return re.sub(r'\s+', ' ', s).strip()


def strip_furniture(text):
    return norm(' '.join(l.strip() for l in text.splitlines() if l.strip() and not FURNITURE.match(l.strip())))


def tidy(title):
    """Same display clean-up as tidyTitle() in scripts/programme-pages.mjs."""
    t = re.sub(r'\s+', ' ', title).strip()
    t = re.sub(r'^(?:block|unit)[\s-]*\d+[a-z]?\s*[:.\-–—]?\s+', '', t, flags=re.I)
    return t[:1].upper() + t[1:]


def join_list(items, conj='and'):
    if len(items) <= 1:
        return ''.join(items)
    return f'{", ".join(items[:-1])} {conj} {items[-1]}'


def missing_lead_note(chron, missing, h, lead='No official copy was found', tail=', so this is not a complete run.'):
    """Describe where missing sessions sit relative to the included papers (chron, ascending)."""
    if not missing:
        return ''
    first_id, last_id = chron[0]['id'], chron[-1]['id']
    first_k, last_k = h.key(first_id), h.key(last_id)
    before = [s for s in missing if h.key(s) < first_k]
    after = [s for s in missing if h.key(s) > last_k]
    between = []
    for lo, hi in zip(chron, chron[1:]):
        lo_k, hi_k = h.key(lo['id']), h.key(hi['id'])
        gap = [s for s in missing if lo_k < h.key(s) < hi_k]
        if gap:
            between.append((gap, lo['id'], hi['id']))
    assert len(before) + sum(len(g) for g, _, _ in between) + len(after) == len(missing)
    clauses = []
    if before:
        clauses.append(f'for {join_list([h.long_(s) for s in before])} (before the earliest paper here, {h.long_(first_id)})')
    for gap, lo_id, hi_id in between:
        clauses.append(f'for {join_list([h.long_(s) for s in gap])} (between {h.long_(lo_id)} and {h.long_(hi_id)})')
    if after:
        clauses.append(f'for {join_list([h.long_(s) for s in after])} (after the last paper here, {h.long_(last_id)})')
    return f' {lead} {join_list(clauses, "or" if lead.startswith("No ") else "and")}{tail}'


def course_structure(code):
    data = json.loads(STRUCTURE.read_text())
    course = next(c for c in data['courses'] if c['code'] == code)
    units = {}
    for b in course['blocks']:
        for u in b.get('units', []):
            units[f'b{b["block"]}u{u["unit"]}'] = (int(b['block']), int(u['unit']), tidy(u['title']), u['egyankoshUrl'])
    blocks = {int(b['block']): (tidy(b['title']), bool(b.get('units'))) for b in course['blocks']}
    return course, units, blocks


def scheme(code, paper, h):
    """Check the printed scheme in the text layer; return (instructions, marks, format, signature)."""
    t = strip_furniture(h.text_of(code, paper['id']))
    assert re.search(r'Time\s*:\s*2\s*hours', t, re.I), (code, paper['id'], 'time')
    assert re.search(r'Maximum\s+Marks\s*:\s*50\b', t, re.I), (code, paper['id'], 'marks')
    assert re.search(rf'{code[:4]}\s*-\s*{code[5:]}\s*:', t), (code, paper['id'], 'course code')
    month, year = paper['session'].split()
    session_match = re.search(rf'{month}\s*,?\s*{year}', t) or (
        code == 'BPCC-102' and paper['id'] == 'dec-2020' and re.search(r'February\s*,?\s*2021', t)
    )
    assert session_match, (code, paper['id'], 'session')
    qs = paper['questions']
    assert [q['n'] for q in qs] == list(range(1, 9)), (code, paper['id'], 'eight questions')
    assert [q['section'] for q in qs] in (['I'] * 4 + ['II'] * 4, ['A'] * 4 + ['B'] * 4), (code, paper['id'], 'two sections of four')
    note = norm(paper['note'])
    assert note in t, (code, paper['id'], 'note not in text layer')
    low = note.lower()
    two_each = bool(re.search(r'at least two (?:questions )?from each section', low)) or (
        code == 'BPCC-106' and paper['id'] == 'jun-2025' and 'atleast two questions from each section' in low
    )
    equal_marks = 'equal marks' in low or (code == 'BPCC-112' and paper['id'] in ('dec-2023', 'jun-2024') and 'equal mark' in low)
    assert ('any five' in low or 'five questions in all' in low) and two_each and equal_marks, (code, paper['id'], note)
    words = re.search(r'(?:about|around) (\d+) words', low)
    assert words, (code, paper['id'], note)
    calc = 'simple calculator' in low
    for q in qs:
        if code == 'BPCC-106' and paper['id'] == 'jun-2025':
            assert q['markTokens'] == [], (code, paper['id'], q['n'], q['markTokens'])
        else:
            assert sum(int(x) for tok in q['markTokens'] for x in tok.split('+')) == 10, (code, paper['id'], q['n'], q['markTokens'])
    instructions = re.sub(r'\((?:i|ii|iii|iv|v|1|2|3|4|5)\)\s*', '', note).strip()
    return instructions, [10] * 8, 'Any 5 of 8', ('any5of8', words[1], calc)


def build_papers(code, final, existing, h):
    old_by_id = {p['id']: p for p in existing}
    out = []
    for paper in sorted(final['papers'], key=lambda p: h.key(p['id']), reverse=True):
        pid = paper['id']
        instructions, marks, fmt, _ = scheme(code, paper, h)
        flat = strip_furniture(h.text_of(code, pid))
        topics, unmapped = [], {}
        for q in paper['questions']:
            # Word for word: the printed question (with its mark split) is in the text layer.
            assert norm(q['printed']) in flat, (code, pid, q['n'], 'printed text not in text layer')
            assert norm(q['text']) and all(w in norm(q['printed']) for w in norm(q['text']).split(' ')), (code, pid, q['n'])
            label = h.normalise(q['label'])
            assert label.isascii() and 3 <= h.words(label) <= 9 or label.startswith('Short notes:'), (code, pid, q['n'], label)
            unit = q['unit']
            if unit:
                assert q.get('evidence'), (code, pid, q['n'], 'unit without evidence')
                assert not q.get('unmapped'), (code, pid, q['n'])
            else:
                kind, why = q['unmapped']['kind'], q['unmapped']['note']
                assert kind in UNMAPPED_TAG and why, (code, pid, q['n'])
                unmapped[str(q['n'])] = {'kind': kind, 'note': why}
            topics.append([q['n'], label, unit])
        old = old_by_id.get(pid, {})
        entry = {
            'id': pid,
            'session': paper['session'],
            'pages': paper['pages'],
            'duration': '2 hours',
            'maximumMarks': 50,
            'url': paper['url'],
            'verifiedAt': old.get('verifiedAt', paper['verifiedAt']),
            'sha256': paper['sha256'],
            'instructions': instructions,
            'questionMarks': marks,
            'topics': topics,
            'format': fmt,
        }
        if unmapped:
            entry['unmapped'] = unmapped
        out.append(entry)
    return out


def course_key(code):
    return code.lower().replace('-', '')


def progress_scripts(key):
    return ('<script defer src="../supabase-client.js"></script>\n'
            '<script defer src="../app-auth.js"></script>\n'
            '<script defer src="../study-progress.js"></script>\n'
            '<script>(window.mapcInit = window.mapcInit || []).push(function () {\n'
            'var rows=[].slice.call(document.querySelectorAll("#unit-table tbody tr")).sort(function(a,b){return a.dataset.order-b.dataset.order;});\n'
            f'window.initStudyProgress?.({{course:"{key}",keys:rows.map(function(r){{return "pyq-unit-"+r.dataset.order;}}),targets:function(){{return rows.map(function(r){{return r.cells[0];}});}}}});\n'
            '});</script>\n')


def page_heading(code, title):
    title = (title or '').strip()
    return f'{code} {title} — past-paper analysis' if title else f'{code} past-paper analysis'


def page(code, cfg, papers, final, h):
    course, units, blocks = course_structure(code)
    title = (course.get('title') or '').strip()
    heading = page_heading(code, title)
    n = len(papers)
    chron = sorted(papers, key=lambda p: h.key(p['id']))
    total_q = sum(len(p['topics']) for p in papers)
    mapped_q = sum(1 for p in papers for t in p['topics'] if t[2])
    R = h.ranges(n)
    finals = {p['id']: p for p in final['papers']}
    sigs = {p['id']: scheme(code, finals[p['id']], h)[3] for p in papers}

    stats = {uid: dict(hits=0, q=0, last=None, items=[]) for uid in units}
    unmapped = []
    for p in chron:
        seen = set()
        for (num, label, uid), mk in zip(p['topics'], p['questionMarks']):
            item = (p, num, mk, label)
            if not uid:
                unmapped.append(item)
                continue
            s = stats[uid]
            s['q'] += 1
            s['items'].append(item)
            s['last'] = p
            seen.add(uid)
        for uid in seen:
            stats[uid]['hits'] += 1

    runs = []
    for p in chron:
        if runs and runs[-1][0] == sigs[p['id']]:
            runs[-1][1].append(p)
        else:
            runs.append([sigs[p['id']], [p]])
    fmt_rows = []
    for (_, words, calc), ps in runs:
        when = h.short(ps[0]['id']) if len(ps) == 1 else f"{h.short(ps[0]['id'])} – {h.short(ps[-1]['id'])}"
        count = f"{len(ps)} paper{'s' if len(ps) > 1 else ''}: " + ', '.join(h.short(p['id']) for p in ps)
        desc = (f'Eight questions in two sections of four; answer any five, at least two from each section. '
                f'All questions carry equal marks (10 each); about {words} words per answer.'
                + (' Use of simple calculator is permitted.' if calc else ''))
        fmt_rows.append(f'<tr><td>{when}</td><td>{desc}</td><td class="note">{count}</td></tr>')

    block_rows = []
    for b, (btitle, has_units) in sorted(blocks.items()):
        uids = [k for k, v in units.items() if v[0] == b]
        if not uids:
            block_rows.append(f'<tr><td>Block {b}: {escape(btitle)}</td><td class="num">—</td><td class="num">—</td><td>No units listed on eGyanKosh (practical guidelines); not counted</td></tr>')
            continue
        hits = sum(1 for p in papers if any(t[2] in uids for t in p['topics']))
        qs = sum(stats[u]['q'] for u in uids)
        best = max(stats[u]['hits'] for u in uids)
        tops = [u for u in uids if stats[u]['hits'] == best]
        if best == 0:
            top = '—'
        elif len(tops) == 1:
            top = f'Unit {units[tops[0]][1]}: {escape(units[tops[0]][2])} ({best} papers)'
        else:
            top = '; '.join(f'Unit {units[u][1]}: {escape(units[u][2])}' for u in tops) + f' ({best} papers each)'
        block_rows.append(f'<tr><td>Block {b}: {escape(btitle)}</td><td class="num">{hits} of {n}</td><td class="num">{qs}</td><td>{top}</td></tr>')

    def li(p, num, mk, label, tag=''):
        s = h.short(p["id"])
        return (f'<li>{tag}<a href="{escape(p["url"])}" target="_blank" rel="noopener" aria-label="{s} PDF (opens in a new tab)">{s}</a>'
                f' · Q{num} · {mk} marks · {escape(label)}</li>')

    unit_rows = []
    counts = {k: 0 for k in h.HEAT_LABEL}
    for order, (uid, (b, u, utitle, href)) in enumerate(sorted(units.items(), key=lambda kv: (kv[1][0], kv[1][1])), 1):
        s = stats[uid]
        heat = h.heat(s['hits'], n)
        counts[heat] += 1
        last = s['last']
        lastk = h.key(last['id'])[0] * 100 + h.key(last['id'])[1] if last else 0
        pct = round(100 * s['hits'] / n)
        evidence = (f'<details><summary>{s["q"]} question{"s" if s["q"] != 1 else ""}</summary><ul>{"".join(li(*it) for it in s["items"])}</ul></details>'
                    if s['items'] else '<span class="muted">None in this set</span>')
        unit_rows.append(
            f'<tr data-heat="{heat}" data-hits="{s["hits"]}" data-questions="{s["q"]}" data-order="{order}" data-last="{lastk}">'
            f'<td><span class="unit-code">Block {b} · Unit {u}</span><a class="unit-title" href="{escape(href)}" target="_blank" rel="noopener" aria-label="{escape(utitle)} (opens in a new tab)">{escape(utitle)}</a>{evidence}</td>'
            f'<td><span class="chip {heat}">{h.HEAT_LABEL[heat]}</span></td>'
            f'<td class="num">{s["hits"]} of {n}<span class="bar" aria-hidden="true"><i style="width:{pct}%"></i></span></td>'
            f'<td class="num">{s["q"]}</td>'
            f'<td>{h.short(last["id"]) if last else "—"}</td></tr>')

    filt = ''.join(f'<button type="button" data-filter="{k}" data-label="{h.HEAT_LABEL[k]}" aria-pressed="false">{h.HEAT_LABEL[k]} <span class="muted">{counts[k]}</span></button>'
                   for k in h.HEAT_LABEL if counts[k])
    legend = ''.join(f'<li><strong>{h.HEAT_LABEL[k]}</strong>: in {R[k]} of the {n} papers</li>' for k in h.HEAT_LABEL)
    kinds = {k: 0 for k in UNMAPPED_TAG}
    um_items = []
    for p, num, mk, label in unmapped:
        why = p['unmapped'][str(num)]
        kinds[why['kind']] += 1
        tag = f'<span class="tag tag-{why["kind"]}">{UNMAPPED_TAG[why["kind"]]}</span> '
        um_items.append(li(p, num, mk, label, tag).replace('</li>', f'<br><span class="note">{escape(why["note"])}</span></li>'))
    kind_text = ', '.join(f'{v} {UNMAPPED_TAG[k].lower()}' for k, v in kinds.items() if v) or 'none'

    src_rows = ''.join(
        f'<tr><td>{escape(p["session"])}</td><td class="num">{p["pages"]}</td><td>{escape(p["format"])}</td>'
        f'<td class="num">{len(p["topics"])}</td><td class="num">{sum(1 for t in p["topics"] if t[2])}</td>'
        f'<td class="break"><a href="{escape(p["url"])}" target="_blank" rel="noopener" aria-label="{escape(p["url"])} (opens in a new tab)">{escape(p["url"])}</a></td>'
        f'<td><code>{p["sha256"][:12]}</code></td></tr>' for p in papers)

    sessions = ', '.join(escape(p['session']) for p in chron)
    missing = sorted(final['missing'], key=h.key)
    # Official files found but not counted (a wrong paper behind the course header), with the reason.
    rejected = sorted(final.get('rejected', []), key=lambda r: h.key(r['id']))
    rejected_ids = {r['id'] for r in rejected}
    assert set(missing) | rejected_ids | {p['id'] for p in papers} == set(h.all_sessions(h.key(CHECKED_FROM), (2026, 6))), (code, 'sessions not accounted for')
    assert not set(missing) & {p['id'] for p in papers} and not rejected_ids & (set(missing) | {p['id'] for p in papers})
    before = [s for s in missing if h.key(s) < h.key(chron[0]['id'])]
    missing_text = ', '.join(h.long_(s) for s in missing) if missing else 'none'
    before_note = (f' No {code} paper was found for any session before {h.long_(chron[0]["id"])} ({h.long_(before[0])} onwards was searched), '
                   f'so {h.long_(chron[0]["id"])} is the earliest paper here; it may not be the first exam held.' if before else '')
    gap_note = missing_lead_note(chron, missing, h)
    if rejected:
        one = len(rejected) == 1
        gap_note += missing_lead_note(chron, [r['id'] for r in rejected], h, lead=f'The official file{"" if one else "s"} published',
                                      tail=f' {"is" if one else "are"} not counted because {"its" if one else "their"} questions are not from this course.')
    rejected_html = ''.join(
        f'<p><strong>Official file not counted ({escape(r["session"])}):</strong> {escape(r["reason"])} '
        f'File: <code class="break">{escape(r["url"])}</code>, SHA-256 (first 12) <code>{r["sha256"][:12]}</code>.</p>' for r in rejected)
    if final.get('modelProposals', True):
        method_units = ("Units were proposed by two local language models reading each unit's headings and objectives in its eGyanKosh unit PDF; "
                        'every tag was then decided by review against the unit text.')
    else:
        method_units = 'Every unit tag was decided by review against the unit text in its eGyanKosh unit PDF; no language-model proposals were used for this course.'
    notes_html = ''.join(f'<li>{escape(v)}</li>' for v in final.get('notes', []))
    course_href = cfg['course']

    # Phone side padding matches components.css `main:has(>.site-reader-tools)` (applied once
    # common-chrome.js inserts the reader tools), so the text column keeps its width after first
    # paint: the long BPCC-104 eyebrow otherwise re-wraps to a third line (layout shift 0.036).
    html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(heading)}</title>
<meta name="description" content="{code} {escape(title)}: unit counts and exam format from {n} official IGNOU term-end papers ({h.short(chron[0]['id'])} to {h.short(chron[-1]['id'])}), each question linked to its PDF.">
<style>{h.CSS}
.pq .table-wrap{{position:relative}}
.pq .tag{{display:inline-block;font-size:.75rem;font-weight:600;line-height:1.3;padding:.05rem .45rem;margin-right:.35rem;border-radius:999px;border:1px solid currentColor;color:var(--text-2,#45453f)}}
.pq .tag-uncertain{{border-style:dashed}}
@media (max-width:640px){{.pq{{padding-left:clamp(1rem,4vw,3rem);padding-right:clamp(1rem,4vw,3rem)}}}}
</style>
</head>
<body>
<main id="main" class="pq">
<p class="eyebrow">BAPCH · {code} · {escape(title)}</p>
<h1>{escape(heading)}</h1>
<p class="lead">Unit-by-unit counts from {n} official IGNOU term-end question papers, {h.short(chron[0]['id'])} to {h.short(chron[-1]['id'])}.{gap_note} These counts describe past papers; they do not predict the next exam, and every unit stays on the syllabus.</p>
<div class="stats">
<div class="stat"><b>{n}</b><span>official papers (all “answer any five of eight”)</span></div>
<div class="stat"><b>{total_q}</b><span>numbered questions read</span></div>
<div class="stat"><b>{mapped_q}</b><span>mapped to one unit ({total_q - mapped_q} left unmapped)</span></div>
<div class="stat"><b>{len(units)}</b><span>units in the course</span></div>
</div>

<h2 id="coverage">Which papers are included</h2>
<p><strong>Included ({n}):</strong> {sessions}.</p>
<p><strong>Official copy not found ({len(missing)}):</strong> {missing_text}. These were looked for at the IGNOU question-paper addresses and were not available, so they are not counted.{before_note} December 2026 papers are not published yet.</p>
{rejected_html}<p class="note">Every paper was downloaded from the IGNOU website on {cfg.get('downloaded', DOWNLOADED)} and checked: it is a PDF, the course code and session printed on it match, and its SHA-256 checksum is recorded in the source list at the end of this page. Only the English part of each bilingual paper was read.</p>

<h2 id="format">Exam format history</h2>
<p class="note">Taken from the instructions printed on each paper. Every paper in this set gives 2 hours and 50 maximum marks.</p>
<div class="table-wrap"><table><thead><tr><th scope="col">Papers</th><th scope="col">Format printed on the paper</th><th scope="col">Sessions</th></tr></thead><tbody>{''.join(fmt_rows)}</tbody></table></div>

<h2 id="blocks">Blocks at a glance</h2>
<p class="note">A paper counts once for a block if any of its questions maps to a unit in that block.</p>
<div class="table-wrap"><table><thead><tr><th scope="col">Block</th><th scope="col" class="num">Papers</th><th scope="col" class="num">Questions</th><th scope="col">Most frequent unit</th></tr></thead><tbody>{''.join(block_rows)}</tbody></table></div>

<h2 id="units">Units: heat, hits and questions</h2>
<p class="note"><strong>Papers</strong> counts how many of the {n} papers have at least one question on the unit, including optional questions. <strong>Questions</strong> counts every numbered question mapped to the unit; each carries 10 marks. A question is counted only for a unit it clearly matches; questions that span units or could not be matched are listed separately below. Unit names link to the unit's page on eGyanKosh.</p>
<p class="note">Heat is set by share of papers (75% or more, 50–74%, 25–49%, under 25%):</p>
<ul class="plain note">{legend}</ul>
<div class="toolbar">
<div class="filters" role="group" aria-label="Filter units by heat"><button type="button" data-filter="all" data-label="All" aria-pressed="true">All <span class="muted">{len(units)}</span></button>{filt}</div>
<div class="sort"><label for="unit-sort">Order</label><select id="unit-sort"><option value="syllabus">Syllabus order</option><option value="hits">Most papers first</option><option value="recent">Most recently asked</option></select></div>
</div>
<p class="note" id="unit-summary" aria-live="polite"></p>
<div class="table-wrap"><table id="unit-table"><caption>Unit counts across {n} papers</caption><thead><tr><th scope="col">Unit and questions</th><th scope="col">Heat</th><th scope="col" class="num">Papers</th><th scope="col" class="num">Questions</th><th scope="col">Last asked</th></tr></thead><tbody>
{''.join(unit_rows)}
</tbody></table></div>

<h2 id="unmapped">Questions not mapped to one unit ({len(unmapped)})</h2>
<p class="note">Left out of the unit counts ({kind_text}). <strong>Spans units</strong>: the question's parts are taught in different units. <strong>Uncertain</strong>: no single unit is a clear match, so no unit is guessed. <strong>No unit</strong>: no unit of {code} teaches it. Read them in the original paper.</p>
<ul class="plain">{''.join(um_items)}</ul>

<h2 id="method">How questions were mapped</h2>
<ul class="plain">
<li>Each question's text was taken from the official paper's text layer and checked word for word against it. {method_units} Unit titles are as eGyanKosh lists them.</li>
<li>One numbered question counts once, under one unit or none. Sub-parts are not counted separately, and optional choices are counted like any other question.</li>
<li>Every question in these papers carries 10 marks, as the printed note says (“All questions carry equal marks”); the split printed against a question (for example 3+7) is part of that question.</li>
<li>Topic labels are short paraphrases. Always read the printed question for its exact wording, sub-parts and marks split.</li>
<li>No answers are given here; this page counts questions only.</li>
{notes_html}</ul>
<p>Back to the <a href="{course_href}">{code} course page</a> (blocks, units and study planner).</p>

<h2 id="sources">Source papers</h2>
<div class="table-wrap"><table><thead><tr><th scope="col">Session</th><th scope="col" class="num">Pages</th><th scope="col">Format</th><th scope="col" class="num">Questions</th><th scope="col" class="num">Mapped</th><th scope="col">Official PDF</th><th scope="col">SHA-256 (first 12)</th></tr></thead><tbody>{src_rows}</tbody></table></div>
</main>
<script>{h.JS}</script>
{progress_scripts(course_key(code))}</body>
</html>
'''
    (ROOT / FOLDER / cfg['file']).write_text(pyq_layout.apply(html))
    return dict(papers=n, first=h.short(chron[0]['id']), last=h.short(chron[-1]['id']), questions=total_q, mapped=mapped_q,
                unmapped=len(unmapped), kinds=kinds, heat=counts, missing=missing)


def sync_headings():
    """Update <title>, <h1> and study-progress wiring on existing BAPCH PYQ pages without _lane_papers."""
    data = json.loads(STRUCTURE.read_text())
    titles = {c['code']: (c.get('title') or '').strip() for c in data['courses']}
    updated = 0
    for code, cfg in COURSES.items():
        path = ROOT / FOLDER / cfg['file']
        if not path.exists():
            continue
        heading = escape(page_heading(code, titles.get(code, '')))
        html = path.read_text()
        next_html, n1 = re.subn(r'<title>[^<]*</title>', f'<title>{heading}</title>', html, count=1)
        next_html, n2 = re.subn(r'<h1>[^<]*</h1>', f'<h1>{heading}</h1>', next_html, count=1)
        assert n1 == 1 and n2 == 1, (code, n1, n2)
        ckey = course_key(code)
        if f'window.initStudyProgress?.({{course:"{ckey}"' not in next_html:
            next_html = next_html.replace('</body>', progress_scripts(ckey) + '</body>', 1)
        next_html = pyq_layout.apply(next_html)
        if next_html != html:
            path.write_text(next_html)
            updated += 1
    return updated


if __name__ == '__main__':
    print(f'Synced headings on {sync_headings()} BAPCH PYQ page(s).')
