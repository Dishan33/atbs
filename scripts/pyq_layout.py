"""Phone-first layout for the PYQ analysis pages that have the unit table (#unit-table).

Used by scripts/build_course_pages.py (every `npm run generate`, for every *_PYQ_Analysis.html with a
unit table) and by scripts/build_pyq_analysis.py (the pages it writes), so hand-built and generated
PYQ pages get the same structure. Idempotent: an already converted page has its CSS and the phone-only
markup below refreshed (removed and added again), never stacked.

What it does (design review P1-1, "Phone PYQ: unit table first"):
- Phones (screen, <= 600 px) show "Units: heat, hits and mark bands" first, then "Blocks at a glance",
  "Which papers are included" and "Exam format history": .pq-flow is a flex column there and CSS `order`
  moves the unit section up. The source keeps the desktop order (coverage, format, blocks, units), and
  from 601 px up and in print .pq-flow is plain block flow, so desktop and printed pages lay out exactly
  as before the phone layout. (A flex or grid container must not be used there: when a page break falls
  inside a margin in one of its items, Chromium still counts the truncated margin in the item's
  height, so everything after it prints lower than in block flow, e.g. 10 px from page 3 on in
  MPCE-032 on A4.) On phones `reading-flow: flex-visual` makes Tab and screen-reader order follow
  that visual order where supported (Chromium 137+). Elsewhere the sections other than units still hold
  no links, controls or tab stops (asserted below; their table wrappers get no tabindex), so Tab order
  follows the visual order there too. One exception: a table that the browser itself makes focusable
  because it scrolls (BPCC-102/104 "Blocks at a glance" at 390 px) is a Tab stop in DOM order in
  browsers that do that but lack reading-flow (e.g. Firefox).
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

Phone first screen (design review follow-up: first row above the 390x844 fold, closed rows <= 120 px),
all of it inside @media screen and (max-width:600px), so 601 px up and print are unchanged:
- The intro lead shows its first sentence (a phone-only copy); the other sentences are placed, phone-only,
  in the notes under the table (_phone_lead). The desktop lead is unchanged.
- Stats / stat cards are one row of four; the heat chips are one scrolling row beside the Order select;
  the table caption and the "Showing N of M" line are visually hidden (still read by screen readers).
- Rows: unit code, heat and paper count share a short top line, the title gets the full width, and the
  "N questions" / status controls (44 px tall) sit on one line under it.
- The revision-status pill reads "Status: Not started" (no disclosure triangle); the "Status:" prefix is
  CSS generated content with empty alternative text, so the accessible name stays "Revision status ·
  Not started" without any script.
- PHONE_DEFAULT_MOST_PAPERS: phones open with the Order select on "Most papers first" (see
  _phone_default_order).
No text is invented: every new string is taken from the page itself, except the disclosure labels named
in TF_MORE_LABELS.
"""
import re
from html import escape, unescape

CSS_START, CSS_END = '/* pq-layout:start */', '/* pq-layout:end */'

# Product decision (Dishan's call, design review "Default order"): on phones (<= 600 px) the unit list
# opens in "Most papers first" order, so row 1 is the most-asked unit. Desktop keeps the syllabus /
# answer-bank order. Set to False and run `npm run generate` to restore the old phone default; that
# removes the inline select script and the pre-rendered row order below.
PHONE_DEFAULT_MOST_PAPERS = True

PHONE = '@media screen and (max-width:600px)'
VH = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0'

# Scroll wrappers: keyboard focus ring, momentum scrolling on old iOS, and (phones only) a right-edge
# shadow that shows only while more table is hidden to the right (the `local` cover scrolls with the
# content and hides it at the end; tables that fit never show it).
WRAP_RULES = '''.table-wrap[role=region]:focus-visible{outline:2px solid var(--primary,#0F5A52);outline-offset:2px}
.table-wrap[role=region]{-webkit-overflow-scrolling:touch}
''' + PHONE + '''{.table-wrap[role=region]{background:linear-gradient(to left,var(--bg,#fbfbfa) 30%,rgba(255,255,255,0)) right center/2.5rem 100% no-repeat local,radial-gradient(farthest-side at 100% 50%,rgba(0,0,0,.18),rgba(0,0,0,0)) right center/.9rem 100% no-repeat scroll}}
@media print{.table-wrap[role=region]{background:none}}'''

# Heat-chip row: one line that scrolls sideways; the right edge fades while more chips are hidden
# (a scroll-driven cover, like the table wrappers: the `local` layer scrolls away at the end).
CHIP_ROW = ('flex:1 1 auto;min-width:0;flex-wrap:nowrap;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;'
            '-webkit-mask-image:linear-gradient(to left,transparent 0,#000 1.25rem);mask-image:linear-gradient(to left,transparent 0,#000 1.25rem)')

# The revision-status pill (study-progress.js): visible "Status:" prefix, no triangle, same accessible
# name. `content: "…" / ""` gives the prefix empty alternative text; browsers without that syntax keep
# the first declaration (prefix visible and also read, which is harmless).
STATUS_RULES = '''{sel} .study-item>summary{{list-style:none}}
{sel} .study-item>summary::-webkit-details-marker{{display:none}}
{sel} .study-item>summary::marker{{content:""}}
{sel} .study-item>summary::before{{content:"Status: ";content:"Status: " / "";color:var(--text-2,#45453f)}}'''

CSS = CSS_START + '''
.pq-lead-phone,.pq-lead-extra{display:none}
''' + WRAP_RULES + '''
.pq #unit-table .bands{margin:.3rem 0 .4rem;font-size:.85rem;color:var(--text-2,#45453f)!important}
@media (min-width:601px){
.pq #unit-table .bands{display:none}
}
''' + PHONE + '''{
.pq-flow{display:flex;flex-direction:column;row-gap:1.6rem;margin-top:1rem;reading-flow:flex-visual}
.pq-flow>.pq-sec>:first-child{margin-top:0}
.pq-flow>.pq-sec>:last-child{margin-bottom:0}
.pq-sec.pq-units{order:1}.pq-sec.pq-blocks{order:2}.pq-sec.pq-coverage{order:3}.pq-sec.pq-format{order:4}
.pq .lead{margin-bottom:.6rem}
.pq .pq-lead-desk{display:none}
.pq .pq-lead-phone,.pq .pq-lead-extra{display:block}
.pq .stats{grid-template-columns:repeat(4,minmax(min-content,1fr));gap:0;margin:.6rem 0 .9rem}
.pq .stat{min-width:0;padding:0 6px;border:0;border-left:1px solid var(--line,#e4e4e0);border-radius:0;background:none;font-size:14px}
.pq .stat:first-child{padding-left:0;border-left:0}
.pq .stat:last-child{padding-right:0}
.pq .stats .stat b{font-size:22px!important;line-height:1.15;white-space:nowrap}
.pq .stat span{display:block;margin-top:.15rem;line-height:1.3}
.pq .pq-units>h2{padding-top:.6rem}
.pq-sec.pq-units{display:flex;flex-direction:column}
.pq-units>.pq-units-notes{order:1;margin-top:1rem}
.pq .toolbar{flex-wrap:nowrap;gap:.5rem;margin:.4rem 0 .5rem}
.pq .filters{''' + CHIP_ROW + '''}
.pq .filters button{flex:none;min-height:44px}
.pq .filters button:last-child{margin-right:1rem}
.pq .sort{flex:none}
.pq .sort label{''' + VH + '''}
.pq .sort select{min-height:44px}
.pq #unit-summary{''' + VH + '''}
.pq #unit-table,.pq #unit-table tbody{display:block}
.pq #unit-table caption{''' + VH + '''}
.pq #unit-table thead{''' + VH + '''}
.pq #unit-table th:nth-child(n+4),.pq #unit-table td:nth-child(n+4),.pq #unit-table .bar{display:none}
.pq #unit-table tbody tr{display:grid;grid-template-columns:minmax(0,1fr) auto auto;border-bottom:1px solid var(--line,#e4e4e0)}
.pq #unit-table tbody tr:last-child{border-bottom:0}
.pq #unit-table tbody tr[hidden]{display:none}
.pq #unit-table td{border:0;padding:0;font-size:14px}
.pq #unit-table td:nth-child(2){grid-area:1/2;align-self:start;padding:2px .4rem 0 0;height:18px;box-sizing:content-box;display:flex;align-items:center}
.pq #unit-table .chip{line-height:16px}
.pq #unit-table td:nth-child(3){grid-area:1/3;align-self:start;padding:2px .6rem 0 0;line-height:18px}
.pq #unit-table td:first-child{grid-area:1/1/2/4;display:flex;flex-wrap:wrap;align-items:center;column-gap:.5rem;padding:2px .6rem 0}
.pq #unit-table .unit-code{flex:1 1 100%;line-height:18px}
.pq #unit-table .unit-title{flex:1 1 100%;box-sizing:border-box;min-height:44px;margin-top:-18px;padding-top:18px;line-height:17px}
.pq #unit-table td:first-child>details:not(.study-item),.pq #unit-table td:first-child>.muted{order:1}
.pq #unit-table td:first-child>.muted{display:flex;align-items:center;min-height:44px}
.pq #unit-table .study-item{order:2;margin:0;padding:0 .5rem;border-radius:var(--radius-md,8px)}
.pq #unit-table td:first-child>details[open]{flex-basis:100%}
.pq #unit-table td:first-child>details>summary{padding-block:0;line-height:20px;min-height:44px;box-sizing:border-box;padding-top:12px;padding-bottom:12px}
.pq #unit-table .study-item>summary{font-weight:400}
.pq #unit-table .study-item>summary :is(b,.study-sep){''' + VH + '''}
''' + STATUS_RULES.format(sel='.pq #unit-table') + '''
.pq #unit-table .study-item[open]{padding-bottom:.5rem}
}
''' + CSS_END

# Topic-family pages (MPC-004/005/006, #priority-table). Phone rows: number and topic, with the heat pill
# and hits over the right end of the topic's first line (a float per heat level keeps that space free); under the topic a disclosure named in TF_MORE_LABELS (shows the mark-band and last-column cells, labelled from the
# table header) and, at the right, the revision-status control (study-progress.js appends it to the row). Rows are CSS grid; nothing changes from 601 px up or in print.
TF_CSS = CSS_START + '''
''' + WRAP_RULES + '''
.pq-phone,.pq-more,.pq-lead-phone,.pq-lead-extra{display:none}
''' + PHONE + '''{
.pq-desk{display:none}
.pq-phone{display:block}
.pq-vh{''' + VH + '''}
.lead.pq-lead-desk{display:none}
.lead.pq-lead-phone{display:block}
.lead.pq-lead-extra{display:block;margin:10px 0 0}
.cards{grid-template-columns:repeat(4,minmax(min-content,1fr));gap:0;margin:8px 0 12px}
.cards>.card{min-width:0;padding:0 6px;border:0!important;border-left:1px solid var(--border)!important;border-radius:0!important;background:none!important;font-size:14px}
.cards>.card:first-child{padding-left:0;border-left:0!important}
.cards>.card:last-child{padding-right:0}
.card .card-t{line-height:1.25;letter-spacing:0;text-transform:none}
.card .card-v{font-size:22px;line-height:1.15;white-space:nowrap}
.card .card-s{line-height:1.3}
.priority-meta.pq-phone{border-bottom:0;border-top:1px solid var(--border)}
.analysis-toolbar{flex-wrap:nowrap;align-items:center;gap:8px;padding:6px 12px}
.analysis-toolbar .filters{''' + CHIP_ROW + '''}
.analysis-toolbar .filter-btn{flex:none;min-height:44px}
.analysis-toolbar .filter-btn:last-child{margin-right:1.25rem}
.analysis-toolbar .sort-control{flex:none;width:auto}
.analysis-toolbar .sort-control label{''' + VH + '''}
.analysis-toolbar .sort-control select{max-width:none;min-height:44px}
.priority-shell .filter-summary{''' + VH + '''}
.priority-shell #priority-table{min-width:0;margin:0;display:block}
#priority-table tbody{display:block}
#priority-table thead{''' + VH + '''}
#priority-table tbody tr{display:grid;grid-template-columns:minmax(0,1fr) auto auto;border-top:1px solid var(--border)}
#priority-table tbody tr[hidden]{display:none}
#priority-table tbody td{border:0;padding:0;background:none}
#priority-table td:nth-child(1){grid-area:1/1;justify-self:start;padding:.45rem 0 0 .6rem;line-height:1.3rem;font-size:.8rem;color:var(--muted)}
#priority-table td:nth-child(2){grid-area:1/1/2/-1;display:flex;flex-wrap:wrap;align-items:center;column-gap:.5rem;padding:.45rem .6rem 0 2.2rem}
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
#priority-table .pq-more{display:block;margin-left:-1.6rem}
#priority-table .pq-more>summary{cursor:pointer;font-size:.8rem;line-height:20px;min-height:44px;box-sizing:border-box;padding:12px 0;color:var(--muted);font-weight:500;white-space:nowrap}
#priority-table td:is(:nth-child(4),:nth-child(5),:nth-child(6),:nth-child(8)){display:none}
#priority-table tr:has(.pq-more[open])>td:is(:nth-child(4),:nth-child(5),:nth-child(6)){display:block;grid-column:1/-1;padding:0 .6rem .3rem 2.2rem;line-height:1.5rem}
#priority-table tr:has(.pq-more[open])>td:nth-child(4){grid-row:2}
#priority-table tr:has(.pq-more[open])>td:nth-child(5){grid-row:3}
#priority-table tr:has(.pq-more[open])>td:nth-child(6){grid-row:4}
#priority-table tr:has(.pq-more[open])>td:nth-child(8){display:block;grid-area:5/1/6/-1;padding:.2rem .6rem .5rem 2.2rem;font-size:.8rem}
#priority-table td[data-label]::before{content:attr(data-label) ": ";color:var(--muted);font-size:.75rem}
#priority-table td:nth-child(8)[data-label]::before{content:attr(data-label);display:block;font-weight:700}
#priority-table tr>.study-item{grid-area:1/1/2/-1;align-self:end;justify-self:end;margin:0 .6rem 0 0;padding:0 .5rem;border-radius:var(--radius-md,8px)}
#priority-table tr:has(.pq-more[open])>.study-item,#priority-table tr>.study-item[open]{grid-area:6/1/7/-1;justify-self:stretch;margin:0 .6rem .5rem 2.2rem}
#priority-table .study-item>summary{font-weight:400;font-size:.8rem;line-height:20px;min-height:44px;box-sizing:border-box;padding:12px 0;white-space:nowrap}
#priority-table .study-item>summary :is(b,.study-sep){''' + VH + '''}
''' + STATUS_RULES.format(sel='#priority-table') + '''
#priority-table .study-item[open]{padding-bottom:.5rem}
}
@supports not selector(:has(*)){@media screen and (max-width:600px){#priority-table td:is(:nth-child(4),:nth-child(5),:nth-child(6),:nth-child(8)){display:block;grid-column:1/-1;padding:0 .6rem .3rem}#priority-table .pq-more{display:none}}}
''' + CSS_END

# Phone label of the topic-family row disclosure: it opens the three mark-band cells ("10 marks" …) and the
# page's last column, so it is named after them (keyed by that column's header; a new header fails loudly).
# The rows carry no per-topic question count (the band counts are filled in by the page script) and the
# disclosure does not open questions, so "N questions" would be wrong. Short enough to sit beside
# "Status: Not started" at 360 px.
TF_MORE_LABELS = {
    'PYQ forms and course-specific preparation': 'Marks & PYQ forms',
    'Counting definition and evidence': 'Marks & evidence',
}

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
    """The sections that phones show after the unit section (blocks, coverage, format) must hold nothing
    focusable, or phone Tab would jump back up the page in browsers without `reading-flow`. Their
    wrappers keep role/aria-label but get no tabindex."""
    for cls in ('pq-blocks', 'pq-coverage', 'pq-format'):
        a = page.index(f'<div class="pq-sec {cls}">')
        b = _div_end(page, a)
        sec = re.sub(r'(<div class="table-wrap" role="region" aria-label="[^"]*") tabindex="0"', r'\1', page[a:b])
        assert not FOCUSABLE.search(sec[len(f'<div class="pq-sec {cls}">'):]), f'{cls} has focusable content; CSS order would scramble tab order'
        page = page[:a] + sec + page[b:]
    return page


def _source_order(page):
    """Put the .pq-flow sections in SECTION_IDS (desktop) order. Pages written before this rule had the
    phone order (units, blocks, coverage, format) in the source; this moves them, keeping each section's
    markup as is. Idempotent."""
    a = page.index('<div class="pq-flow">')
    b = _div_end(page, a)
    secs = {}
    for m in re.finditer(r'<div class="pq-sec pq-(\w+)">', page[a:b]):
        start = a + m.start()
        secs[m.group(1)] = page[start:_div_end(page, start)]
    assert sorted(secs) == sorted(SECTION_IDS), sorted(secs)
    flow = '<div class="pq-flow">\n' + '\n'.join(secs[s] for s in SECTION_IDS) + '\n</div>'
    return page[:a] + flow + page[b:]


def _div_end(page, start):
    """Index just past the </div> that closes the <div> opening at `start`."""
    depth = 0
    for m in re.finditer(r'<(/?)div\b[^>]*>', page[start:]):
        depth += -1 if m.group(1) else 1
        if depth == 0:
            return start + m.end()
    raise AssertionError('unclosed div')


def _priority_heads(page):
    t0 = page.index('<table id="priority-table">')
    heads = [_text(h) for h in re.findall(r'<th\b[^>]*>(.*?)</th>', page[t0:page.index('</thead>', t0)], re.S)]
    assert len(heads) == 8 and heads[:3] == ['#', 'Topic / answer section', 'Hits'] and heads[6] == 'Heat', heads
    assert heads[7] in TF_MORE_LABELS, f'no phone disclosure label for the column "{heads[7]}" (add it to TF_MORE_LABELS)'
    return t0, heads


def _more_summary(label, topic_html):
    return f'<summary>{label}<span class="pq-vh"> for {escape(_text(topic_html), quote=False)}</span></summary>'


def _priority_table(heat):
    """Label the cells phones show inside a row's disclosure, and add that disclosure."""
    t0, heads = _priority_heads(heat)
    label = TF_MORE_LABELS[heads[7]]
    moved = (3, 4, 5, 7)  # the three mark bands and the forms / counting-definition column (0-based)

    def row(m):
        tr = m.group(0)
        cells = list(re.finditer(r'<td\b([^>]*)>(.*?)</td>', tr, re.S))
        assert len(cells) == 8, (len(cells), tr[:120])
        out, pos = [], 0
        for i, c in enumerate(cells):
            out.append(tr[pos:c.start()])
            attrs, body = c.group(1), c.group(2)
            if i in moved and 'data-label=' not in attrs:
                attrs += f' data-label="{escape(heads[i])}"'
            if i == 1 and 'class="pq-more"' not in body:
                topic = re.match(r'\s*<b>(.*?)</b>', body, re.S)
                assert topic, body[:80]
                body += f'<details class="pq-more">{_more_summary(label, topic.group(1))}</details>'
            out.append(f'<td{attrs}>{body}</td>')
            pos = c.end()
        return ''.join(out) + tr[pos:]

    return heat[:t0] + re.sub(r'<tr data-heat[^>]*>.*?</tr>', row, heat[t0:], flags=re.S)


def _more_labels(page):
    """(Re)name every topic-family row disclosure: "<label>" visibly, "<label> for <topic>" in full."""
    t0, heads = _priority_heads(page)
    label = TF_MORE_LABELS[heads[7]]
    pattern = re.compile(r'(<td class="topic"><b>(.*?)</b><details class="pq-more">)<summary>.*?</summary>', re.S)
    page, n = pattern.subn(lambda m: m.group(1) + _more_summary(label, m.group(2)), page)
    assert n == len(re.findall(r'<tr data-heat', page[t0:])), 'a topic row has no disclosure'
    return page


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


# ---- Phone first screen (refreshed on every run: removed by _strip_phone, added again after) ----

LEAD_SPLIT = re.compile(r'<p class="lead pq-lead-desk">(.*?)</p>\n?<p class="lead pq-lead-phone">.*?</p>', re.S)
LEAD_EXTRA = re.compile(r'<p class="[a-z ]*pq-lead-extra">.*?</p>\n', re.S)
ORDER_SCRIPT = re.compile(r'<script data-pq-phone-order>.*?</script>\n?', re.S)
SORT_SCRIPT = re.compile(r'<script>(?:(?!</script>).)*?(?:getElementById\(.unit-sort.\)|querySelector\(.#sort-topics.\))', re.S)


def _strip_phone(page):
    page = LEAD_SPLIT.sub(lambda m: f'<p class="lead">{m.group(1)}</p>', page)
    page = LEAD_EXTRA.sub('', page)
    page = ORDER_SCRIPT.sub('', page)
    return re.sub(r'(<tbody\b[^>]*) data-pq-phone-order>', r'\1>', page)


def _phone_lead(page, extra_into, extra_class):
    """Phones show the intro lead's first sentence. The lead itself is kept whole for 601 px up (it only
    gains a class, so its text renders exactly as before); a phone-only copy of sentence one follows it,
    and a phone-only copy of the other sentences goes at the end of `extra_into` (the notes under the
    table). Each width shows, and exposes to screen readers, the lead once."""
    m = re.search(r'<p class="lead">(.*?)</p>', page, re.S)
    assert m, 'no intro lead'
    first = re.match(r'(.+?[.!?])\s+(?=[A-Z])(.+)$', m.group(1), re.S)
    if not first:
        return page
    rest = first.group(2)
    assert '<p' not in rest, rest[:80]
    lead = f'<p class="lead pq-lead-desk">{m.group(1)}</p>\n<p class="lead pq-lead-phone">{first.group(1)}</p>'
    page = page[:m.start()] + lead + page[m.end():]
    a = page.index(extra_into)
    b = _div_end(page, a) - len('</div>')
    return page[:b] + f'<p class="{extra_class} pq-lead-extra">{rest}</p>\n' + page[b:]


def _phone_order_css(page, table_sel, key):
    """Pre-rendered "Most papers first" order for phones: while the table body carries
    data-pq-phone-order (static in the HTML, so from the first paint), each row gets a CSS `order`
    matching the page script's own sort. The page script then moves the rows into that same order; the
    attribute is dropped when the reader picks another order, and on wider screens. `key` mirrors the
    page script's comparator (asserted in the callers)."""
    t0 = page.index(f'<table id="{table_sel[1:]}"')
    trs = re.findall(r'<tr\b[^>]*\bdata-heat="[^"]*"[^>]*>', page[t0:page.index('</table>', t0)])
    attrs = [dict(re.findall(r'data-([a-z]+)="([^"]*)"', tr)) for tr in trs]
    assert attrs and all('order' in a and 'hits' in a for a in attrs)
    on = f'{table_sel} tbody[data-pq-phone-order]'
    rules = ''.join(f'{table_sel} tr[data-order="{a["order"]}"]{{--pq-o:{i}}}' for i, a in enumerate(sorted(attrs, key=key)))
    return f'{PHONE}{{{on}{{display:flex;flex-direction:column}}{on}>tr{{order:var(--pq-o)}}{rules}}}\n'


def _phone_default_order(page, select_id, table_sel):
    """PHONE_DEFAULT_MOST_PAPERS: on phones set the Order select to "Most papers first" just before the
    page's own sort script runs, so that script sorts the rows and words the summary for it on its first
    run; the rows were already painted in that order by _phone_order_css. Plain inline script, runs once:
    no observer, no reordering after load. (It sits next to the sort script, not next to the select: a
    script in the middle of the page changed Chromium's full-page screenshots at 1280 px.)"""
    t0 = page.index(f'<table id="{table_sel[1:]}"')
    b = page.index('<tbody', t0)
    b = page.index('>', b)
    page = page[:b] + ' data-pq-phone-order' + page[b:]
    m = SORT_SCRIPT.search(page)
    assert m and len(SORT_SCRIPT.findall(page)) == 1, 'expected exactly one sort script'
    script = ('<script data-pq-phone-order>(function(){'
              f'var s=document.getElementById("{select_id}"),b=document.querySelector("{table_sel} tbody");'
              'function off(){b.removeAttribute("data-pq-phone-order")}'
              f'if(matchMedia("{PHONE[7:]}").matches){{s.value="hits";s.addEventListener("change",off)}}else off()'
              '})()</script>\n')
    return page[:m.start()] + script + page[m.start():]


RANK = {'very-high': 5, 'high': 4, 'medium': 3, 'low-medium': 2, 'low': 1}
UNIT_HITS_SORT = "if(by==='hits') return (+b.dataset.hits-+a.dataset.hits)||(+b.dataset.questions-+a.dataset.questions)||(+a.dataset.order-+b.dataset.order);"
TF_HITS_SORT = re.compile(r"sort\.value==='hits'\s*(?:\?|\)\s*return)\s*Number\(b\.dataset\.hits\)-Number\(a\.dataset\.hits\)\s*\|\|\s*rank\[b\.dataset\.heat\]-rank\[a\.dataset\.heat\]\s*\|\|\s*Number\(a\.dataset\.order\)-Number\(b\.dataset\.order\)")


def _phone_unit_page(page):
    page = _phone_lead(page, '<div class="pq-units-notes">', 'note')
    css = CSS
    if PHONE_DEFAULT_MOST_PAPERS:
        assert UNIT_HITS_SORT in page, 'the unit sort script changed; update the pre-rendered phone order'
        page = _phone_default_order(page, 'unit-sort', '#unit-table')
        css = css.replace(CSS_END, _phone_order_css(page, '#unit-table',
                          lambda a: (-int(a['hits']), -int(a['questions']), int(a['order']))) + CSS_END)
    return _css(page, css)


def _phone_topic_page(page):
    page = _phone_lead(page, '<div class="priority-meta pq-phone">', 'lead')
    page = _more_labels(page)
    css = TF_CSS
    if PHONE_DEFAULT_MOST_PAPERS:
        assert TF_HITS_SORT.search(page), 'the topic sort script changed; update the pre-rendered phone order'
        page = _phone_default_order(page, 'sort-topics', '#priority-table')
        css = css.replace(CSS_END, _phone_order_css(page, '#priority-table',
                          lambda a: (-int(a['hits']), -RANK[a['heat']], int(a['order']))) + CSS_END)
    return _css(page, css)


def apply(page):
    """Return the page with the phone-first PYQ layout: unit-table pages, or the topic-family pages
    (#priority-table: MPC-004/005/006)."""
    if 'id="unit-table"' not in page:
        if 'id="priority-table"' not in page:
            return page
        page = _strip_phone(page)
        if 'role="region"' not in page:
            page = _wrappers(page)
        if 'class="pq-pre pq-phone"' not in page:
            page = _topic_family(page)
        return _phone_topic_page(page)
    page = _strip_phone(page)
    if 'class="pq-flow"' in page:
        return _phone_unit_page(_untab_moved(_source_order(page)))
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

    sec['units'] = units
    flow = '<div class="pq-flow">\n' + ''.join(f'<div class="pq-sec pq-{s}">\n{sec[s]}\n</div>\n' for s in SECTION_IDS) + '</div>\n\n'
    page = page[:starts['coverage']] + flow + page[starts['unmapped']:]
    page = _wrappers(page)
    return _phone_unit_page(_untab_moved(page))
