"""Phone-first layout for the PYQ analysis pages that have the unit table (#unit-table).

Used by scripts/build_course_pages.py (every `npm run generate`, for every *_PYQ_Analysis.html with a
unit table) and by scripts/build_pyq_analysis.py (the pages it writes), so hand-built and generated
PYQ pages get the same structure. Idempotent: an already converted page only has its CSS refreshed.

What it does (design review P1-1, "Phone PYQ: unit table first"):
- Source order becomes the phone reading order: "Units: heat, hits and mark bands" first, then
  "Blocks at a glance", "Which papers are included" and "Exam format history". From 601 px up, CSS
  `order` puts the four sections back in the old desktop order. The moved sections hold no links,
  controls or tab stops (asserted below; their never-scrolling table wrappers get no tabindex), so
  keyboard focus order follows the visual order at every width.
- Inside the unit section the explanatory notes (link-free, asserted) stay above the toolbar in the
  source; phones show them after the table with CSS `order`, so focus order is unaffected.
- Each unit row's mark-band cells (10 / 6 / 3 / Older / Last asked, or whatever the page's own table
  header says) are copied into the row's existing "N questions" disclosure as one line. On phones that
  line is shown and the band cells are hidden; from 601 px up the line is hidden and the cells shown,
  so each width exposes the numbers once.
- Every table scroll wrapper gets role="region", an aria-label (the table caption or section heading)
  and tabindex="0", so a wrapper that scrolls can be reached and scrolled from the keyboard.
- Topic-family pages (#priority-table: MPC-004/005/006) get the same phone treatment; see
  _topic_family() and TF_CSS.
- The unit table gets explicit table roles because phones lay its rows out with CSS grid, which makes
  some browsers drop native table semantics.
No text is invented: every new string is taken from the page itself.
"""
import re
from html import escape, unescape

CSS_START, CSS_END = '/* pq-layout:start */', '/* pq-layout:end */'

# Scroll wrappers: keyboard focus ring, momentum scrolling on old iOS, and a right-edge shadow that shows
# only while more table is hidden to the right (the `local` cover scrolls with the content and hides it
# at the end; tables that fit never show it).
WRAP_RULES = '''.table-wrap[role=region]:focus-visible{outline:2px solid var(--primary,#0F5A52);outline-offset:2px}
.table-wrap[role=region]{-webkit-overflow-scrolling:touch;background:linear-gradient(to left,var(--bg,#fbfbfa) 30%,rgba(255,255,255,0)) right center/2.5rem 100% no-repeat local,radial-gradient(farthest-side at 100% 50%,rgba(0,0,0,.18),rgba(0,0,0,0)) right center/.9rem 100% no-repeat scroll}
@media print{.table-wrap[role=region]{background:none}}'''

CSS = CSS_START + '''
.pq-flow{display:flex;flex-direction:column;row-gap:2.4rem;margin-top:2.4rem}
.pq-flow>.pq-sec>:first-child{margin-top:0}
.pq-flow>.pq-sec>:last-child{margin-bottom:0}
''' + WRAP_RULES + '''
.pq #unit-table .bands{margin:.3rem 0 .4rem;font-size:.85rem;color:var(--text-2,#45453f)!important}
@media (min-width:601px){
.pq-sec.pq-coverage{order:1}.pq-sec.pq-format{order:2}.pq-sec.pq-blocks{order:3}.pq-sec.pq-units{order:4}
.pq #unit-table .bands{display:none}
}
@media (max-width:600px){
.pq-flow{row-gap:1.6rem;margin-top:1rem}
.pq .pq-units>h2{padding-top:.6rem}
.pq-sec.pq-units{display:flex;flex-direction:column}
.pq-units>.pq-units-notes{order:1;margin-top:1rem}
.pq .stats{margin:1rem 0}
.pq .toolbar{margin:.35rem 0;gap:.5rem}
.pq #unit-summary{margin:.25rem 0;font-size:.8rem}
.pq #unit-table,.pq #unit-table tbody{display:block}
.pq #unit-table caption{display:block;padding:.35rem .6rem;border-bottom:1px solid var(--line,#e4e4e0)}
.pq #unit-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.pq #unit-table th:nth-child(n+4),.pq #unit-table td:nth-child(n+4),.pq #unit-table .bar{display:none}
.pq #unit-table tbody tr{display:grid;grid-template-columns:minmax(0,1fr) auto auto;border-bottom:1px solid var(--line,#e4e4e0)}
.pq #unit-table tbody tr:last-child{border-bottom:0}
.pq #unit-table tbody tr[hidden]{display:none}
.pq #unit-table td{border:0;padding:0}
.pq #unit-table td:nth-child(2){grid-area:1/2;align-self:start;padding:.5rem .4rem 0 0;height:1.35rem;box-sizing:content-box;display:flex;align-items:center}
.pq #unit-table .chip{line-height:1.1rem}
.pq #unit-table td:nth-child(3){grid-area:1/3;align-self:start;padding:.5rem .6rem 0 0;line-height:1.35rem}
.pq #unit-table td:first-child{grid-area:1/1/2/4;display:flex;flex-wrap:wrap;align-items:center;column-gap:.5rem;padding:.5rem .6rem 0}
.pq #unit-table .unit-title{flex:1 1 100%;font-size:.9rem;line-height:1.35rem;min-height:44px}
.pq #unit-table .unit-title::before{content:"";float:right;width:9.6rem;height:1.35rem}
.pq #unit-table td:first-child>details:not(.study-item),.pq #unit-table td:first-child>.muted{order:1}
.pq #unit-table td:first-child>.muted{display:flex;align-items:center;min-height:44px;font-size:.85rem}
.pq #unit-table .study-item{order:2;margin:0;padding:0 .5rem;border-radius:var(--radius-md,8px)}
.pq #unit-table .unit-code{order:3;margin-left:auto}
.pq #unit-table td:first-child>details[open]{flex-basis:100%}
.pq #unit-table td:first-child>details>summary{padding-block:0;line-height:20px;min-height:44px;box-sizing:border-box;padding-top:12px;padding-bottom:12px}
.pq #unit-table .study-item>summary{font-weight:400;font-size:.85rem}
.pq #unit-table .study-item>summary :is(b,.study-sep){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.pq #unit-table .study-item[open]{padding-bottom:.5rem}
}
''' + CSS_END

# Topic-family pages (MPC-004/005/006, #priority-table). Phone rows: number and topic, with the heat pill
# and hits over the right end of the topic's first line (a float per heat level keeps that space free); under the topic "details" (shows the mark-band and forms cells, labelled from the
# table header) and, at the right, the revision-status control (study-progress.js appends it to the row). Rows are CSS grid; nothing changes from 601 px up or in print.
TF_CSS = CSS_START + '''
''' + WRAP_RULES + '''
.pq-phone,.pq-more{display:none}
@media screen and (max-width:600px){
.pq-desk{display:none}
.pq-phone{display:block}
.pq-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}
.card{padding:8px 10px}
.card .card-t{font-size:.7rem;line-height:1.3}
.card .card-v{font-size:1.25rem;line-height:1.3}
.card .card-s{font-size:.78rem;line-height:1.35}
.priority-meta.pq-phone{border-bottom:0;border-top:1px solid var(--border)}
.analysis-toolbar{padding:8px 12px;gap:8px}
.priority-shell .filter-summary{padding:0 12px 6px;font-size:.75rem;line-height:1.35}
.priority-shell #priority-table{min-width:0;margin:0;display:block}
#priority-table tbody{display:block}
#priority-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#priority-table tbody tr{display:grid;grid-template-columns:minmax(0,1fr) auto auto;border-top:1px solid var(--border)}
#priority-table tbody tr[hidden]{display:none}
#priority-table tbody td{border:0;padding:0;background:none}
#priority-table td:nth-child(1){grid-area:1/1;justify-self:start;padding:.45rem 0 0 .6rem;line-height:1.3rem;font-size:.8rem;color:var(--muted)}
#priority-table td:nth-child(2){grid-area:1/1/2/-1;display:flex;flex-wrap:wrap;align-items:center;column-gap:.5rem;padding:.45rem .6rem .25rem 2.2rem}
#priority-table td:nth-child(2)>b{flex:1 1 100%;font-size:.9rem;line-height:1.3rem}
#priority-table td:nth-child(2)>b::before{content:"";float:right;height:1.3rem;width:12.4rem}
#priority-table tr[data-heat=high] td:nth-child(2)>b::before{width:9.8rem}
#priority-table tr[data-heat=medium] td:nth-child(2)>b::before{width:11rem}
#priority-table tr[data-heat=low-medium] td:nth-child(2)>b::before{width:13.6rem}
#priority-table tr[data-heat=low] td:nth-child(2)>b::before{width:9rem}
#priority-table td:nth-child(7){grid-area:1/2;align-self:start;padding:.45rem .45rem 0 0;height:1.3rem;box-sizing:content-box;display:flex;align-items:center}
#priority-table td:nth-child(3){grid-area:1/3;align-self:start;padding:.45rem .6rem 0 0;line-height:1.3rem;white-space:nowrap}
#priority-table .hit{font-size:.9rem;line-height:1.3rem}
#priority-table .hit small{display:inline;font-size:.65rem;margin:0 0 0 .25em}
#priority-table .pq-more{display:block}
#priority-table .pq-more>summary{cursor:pointer;font-size:.85rem;line-height:20px;min-height:44px;box-sizing:border-box;padding:12px 0;color:var(--muted);font-weight:500}
#priority-table td:is(:nth-child(4),:nth-child(5),:nth-child(6),:nth-child(8)){display:none}
#priority-table tr:has(.pq-more[open])>td:is(:nth-child(4),:nth-child(5),:nth-child(6)){display:block;grid-column:1/-1;padding:0 .6rem .3rem 2.2rem;line-height:1.5rem}
#priority-table tr:has(.pq-more[open])>td:nth-child(4){grid-row:2}
#priority-table tr:has(.pq-more[open])>td:nth-child(5){grid-row:3}
#priority-table tr:has(.pq-more[open])>td:nth-child(6){grid-row:4}
#priority-table tr:has(.pq-more[open])>td:nth-child(8){display:block;grid-area:5/1/6/-1;padding:.2rem .6rem .5rem 2.2rem;font-size:.8rem}
#priority-table td[data-label]::before{content:attr(data-label) ": ";color:var(--muted);font-size:.75rem}
#priority-table td:nth-child(8)[data-label]::before{content:attr(data-label);display:block;font-weight:700}
#priority-table tr>.study-item{grid-area:1/1/2/-1;align-self:end;justify-self:end;margin:0 .6rem .25rem 0;padding:0 .5rem;border-radius:var(--radius-md,8px)}
#priority-table tr:has(.pq-more[open])>.study-item,#priority-table tr>.study-item[open]{grid-area:6/1/7/-1;justify-self:stretch;margin:0 .6rem .5rem 2.2rem}
#priority-table .study-item>summary{font-weight:400;font-size:.85rem;line-height:20px;min-height:44px;box-sizing:border-box;padding:12px 0}
#priority-table .study-item>summary :is(b,.study-sep){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#priority-table .study-item[open]{padding-bottom:.5rem}
}
@supports not selector(:has(*)){@media screen and (max-width:600px){#priority-table td:is(:nth-child(4),:nth-child(5),:nth-child(6),:nth-child(8)){display:block;grid-column:1/-1;padding:0 .6rem .3rem}#priority-table .pq-more{display:none}}}
''' + CSS_END

SECTION_IDS = ('coverage', 'format', 'blocks', 'units')
FOCUSABLE = re.compile(r'<(a\s[^>]*href|button|input|select|textarea|summary|details)\b|tabindex=', re.I)


def _text(fragment):
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', '', fragment))).strip()


def _css(page, css=None):
    css = css or CSS
    if CSS_START in page:
        return re.sub(re.escape(CSS_START) + r'.*?' + re.escape(CSS_END), lambda m: css, page, count=1, flags=re.S)
    return page.replace('</style>', '\n' + css + '\n</style>', 1)


def _wrappers(page):
    """role/aria-label/tabindex on every table scroll wrapper; label = caption, else the section h2."""
    out, pos = [], 0
    for m in re.finditer(r'<div class="table-wrap">', page):
        out.append(page[pos:m.start()])
        rest = page[m.end():]
        cap = re.match(r'\s*<table[^>]*>\s*<caption>(.*?)</caption>', rest, re.S)
        if cap:
            label = _text(cap.group(1))
        else:
            # Nearest heading (or disclosure summary) before the table.
            heads = re.findall(r'<(h[1-3]|summary)\b[^>]*>(.*?)</\1>', page[:m.start()], re.S)
            assert heads, 'table without a heading before it'
            label = _text(heads[-1][1]) + ' table'
        out.append(f'<div class="table-wrap" role="region" aria-label="{escape(label)}" tabindex="0">')
        pos = m.end()
    return ''.join(out) + page[pos:]


def _unit_table(table):
    heads = [_text(h) for h in re.findall(r'<th\b[^>]*>(.*?)</th>', table.split('</thead>', 1)[0], re.S)]
    assert heads[:3] == ['Unit and questions', 'Heat', 'Papers'], heads
    bands = heads[3:]
    assert bands and bands[-1] == 'Last asked', heads

    def row(m):
        tr = m.group(0)
        cells = re.findall(r'<td\b[^>]*>(.*?)</td>', tr, re.S)
        assert len(cells) == len(heads), (len(cells), heads)
        parts = [f'{h} marks: {_text(v)}' if h.isdigit() else f'{h}: {_text(v)}' for h, v in zip(bands, cells[3:])]
        line = f'<p class="bands">{" · ".join(parts)}</p>'
        if '<details>' in cells[0]:
            tr = re.sub(r'(<details><summary>.*?</summary>)', lambda d: d.group(1) + line, tr, count=1, flags=re.S)
        tr = re.sub(r'<tr\b', '<tr role="row"', tr, count=1)
        return tr.replace('<td>', '<td role="cell">').replace('<td class=', '<td role="cell" class=')

    table = re.sub(r'<tbody>.*?</tbody>', lambda b: re.sub(r'<tr\b[^>]*>.*?</tr>', row, b.group(0), flags=re.S), table, count=1, flags=re.S)
    table = table.replace('<table id="unit-table">', '<table id="unit-table" role="table">', 1)
    table = table.replace('<thead>', '<thead role="rowgroup">', 1).replace('<tbody>', '<tbody role="rowgroup">', 1)
    head, rest = table.split('</thead>', 1)
    head = head.replace('<tr>', '<tr role="row">', 1).replace('<th scope="col"', '<th role="columnheader" scope="col"')
    return head + '</thead>' + rest


def _untab_moved(page):
    """The sections that CSS `order` moves on desktop (blocks, coverage, format) must hold nothing
    focusable, or desktop Tab would jump back up the page. Their tables never scroll (checked at
    320-1280 px), so their wrappers keep role/aria-label but get no tabindex."""
    for cls in ('pq-blocks', 'pq-coverage', 'pq-format'):
        a = page.index(f'<div class="pq-sec {cls}">')
        b = _div_end(page, a)
        sec = re.sub(r'(<div class="table-wrap" role="region" aria-label="[^"]*") tabindex="0"', r'\1', page[a:b])
        assert not FOCUSABLE.search(sec[len(f'<div class="pq-sec {cls}">'):]), f'{cls} has focusable content; CSS order would scramble tab order'
        page = page[:a] + sec + page[b:]
    return page


def _div_end(page, start):
    """Index just past the </div> that closes the <div> opening at `start`."""
    depth = 0
    for m in re.finditer(r'<(/?)div\b[^>]*>', page[start:]):
        depth += -1 if m.group(1) else 1
        if depth == 0:
            return start + m.end()
    raise AssertionError('unclosed div')


def _priority_table(heat):
    """Label the cells phones show inside a row's "details" disclosure, and add that disclosure."""
    t0 = heat.index('<table id="priority-table">')
    heads = [_text(h) for h in re.findall(r'<th\b[^>]*>(.*?)</th>', heat[t0:heat.index('</thead>', t0)], re.S)]
    assert len(heads) == 8 and heads[:3] == ['#', 'Topic / answer section', 'Hits'] and heads[6] == 'Heat', heads
    moved = (3, 4, 5, 7)  # the three mark bands and the forms / counting-definition column (0-based)

    def row(m):
        tr = m.group(0)
        cells = list(re.finditer(r'<td\b([^>]*)>(.*?)</td>', tr, re.S))
        assert len(cells) == 8, (len(cells), tr[:120])
        out, pos = [], 0
        for i, c in enumerate(cells):
            out.append(tr[pos:c.start()])
            attrs, body = c.group(1), c.group(2)
            if i in moved:
                attrs += f' data-label="{escape(heads[i])}"'
            if i == 1:
                topic = re.match(r'\s*<b>(.*?)</b>', body, re.S)
                assert topic, body[:80]
                body += (f'<details class="pq-more"><summary>details<span class="pq-vh">: '
                         f'{escape(_text(topic.group(1)), quote=False)}</span></summary></details>')
            out.append(f'<td{attrs}>{body}</td>')
            pos = c.end()
        return ''.join(out) + tr[pos:]

    return heat[:t0] + re.sub(r'<tr data-heat[^>]*>.*?</tr>', row, heat[t0:], flags=re.S)


def _topic_family(page):
    """MPC-004/005/006: on phones "Heat, Hits & Mark Bands" comes straight after the stat cards.

    What sits between the cards and that section (Exam Format History; on MPC-006 also the paper list)
    is emitted twice: a desktop copy in its old place and a phone copy after the section, each
    display:none at the other width. Source order is then the visual order at every width, so keyboard
    focus never jumps back up the page, and the heat section itself (ids, JS hooks) exists once."""
    c0 = page.index('<div class="cards">')
    c1 = _div_end(page, c0)
    h = page.index('<h2>Heat, Hits & Mark Bands</h2>')
    k = page.index('<h2>Key Strategic Insights</h2>')
    assert page.count('<h2>Heat, Hits & Mark Bands</h2>') == 1 and c1 < h < k
    pre, heat = page[c1:h].strip(), page[h:k].rstrip()
    assert pre and 'id="' not in pre, 'the block before the heat section is duplicated, so it must be id-free'
    # The heat notes (what Hits counts, the heat legend; on MPC-006 also a link) stay above the toolbar on
    # desktop; phones get a copy after the table, so the table is reached first. Same two-copy rule.
    m0 = heat.index('<div class="priority-meta">')
    m1 = _div_end(heat, m0)
    meta = heat[m0:m1]
    assert 'id="' not in meta, 'the heat notes are duplicated, so they must be id-free'
    heat = (heat[:m0] + meta.replace('<div class="priority-meta">', '<div class="priority-meta pq-desk">', 1)
            + heat[m1:])
    heat = _priority_table(heat)
    w = heat.index('<table id="priority-table">')
    w = heat.index('</div>', heat.index('</table>', w)) + len('</div>')  # end of the table's scroll wrapper
    heat = heat[:w] + meta.replace('<div class="priority-meta">', '<div class="priority-meta pq-phone">', 1) + heat[w:]
    return (page[:c1] + f'\n  <div class="pq-pre pq-desk">\n  {pre}\n  </div>\n  {heat}\n'
            f'  <div class="pq-pre pq-phone">\n  {pre}\n  </div>\n  ' + page[k:])


def apply(page):
    """Return the page with the phone-first PYQ layout: unit-table pages, or the topic-family pages
    (#priority-table: MPC-004/005/006)."""
    if 'id="unit-table"' not in page:
        if 'id="priority-table"' not in page:
            return page
        if 'role="region"' not in page:
            page = _wrappers(page)
        if 'class="pq-pre pq-phone"' not in page:
            page = _topic_family(page)
        return _css(page, TF_CSS)
    if 'class="pq-flow"' in page:
        return _css(_untab_moved(page))
    starts = {}
    for sid in SECTION_IDS + ('unmapped',):
        m = re.search(rf'<h2 id="{sid}"[^>]*>', page)
        assert m, sid
        starts[sid] = m.start()
    order = [starts[s] for s in SECTION_IDS + ('unmapped',)]
    assert order == sorted(order), 'unexpected section order'
    sec = {s: page[starts[s]:order[i + 1]].strip() for i, s in enumerate(SECTION_IDS)}
    for s in ('coverage', 'format', 'blocks'):
        assert not FOCUSABLE.search(sec[s]), f'section {s} has focusable content; CSS order would scramble tab order'

    units = sec['units']
    h2_end = units.index('</h2>') + 5
    toolbar = units.index('<div class="toolbar">')
    notes = units[h2_end:toolbar].strip()
    assert not FOCUSABLE.search(notes), 'unit notes have focusable content'
    body = units[toolbar:].strip()
    t0 = body.index('<table id="unit-table">')
    t1 = body.index('</table>', t0) + len('</table>')
    body = body[:t0] + _unit_table(body[t0:t1]) + body[t1:]
    units = f'{units[:h2_end]}\n<div class="pq-units-notes">\n{notes}\n</div>\n{body}'

    flow = (f'<div class="pq-flow">\n'
            f'<div class="pq-sec pq-units">\n{units}\n</div>\n'
            f'<div class="pq-sec pq-blocks">\n{sec["blocks"]}\n</div>\n'
            f'<div class="pq-sec pq-coverage">\n{sec["coverage"]}\n</div>\n'
            f'<div class="pq-sec pq-format">\n{sec["format"]}\n</div>\n'
            f'</div>\n\n')
    page = page[:starts['coverage']] + flow + page[starts['unmapped']:]
    page = _wrappers(page)
    return _css(_untab_moved(page))
