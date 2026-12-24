"""Generate course pages and unit pages from the registry and coursework data.

Run after scripts/build_coursework.py (it reads coursework-data.js, which that
script derives from data/programmes.json + coursework/*.json):

    /tmp/atbs-venv/bin/python scripts/build_course_pages.py

Outputs (stdlib only, no PDF parsing):
- Course page at each registered `dashboard` path for courses with
  `dashboardGenerated: true` (same public URL as before). All 10 MAPC courses
  are generated; MPC-003's mind map now lives in MPC003_Mind_Map.html.
- Unit pages at `<course folder>/units/block-<b>-unit-<n>.html` for every
  catalogued unit (all 10 MAPC courses, including MPC-003).
- docs/COURSE_GAPS.md: which content-model sections have real data per course.

Only data already in the repository is rendered. Sections without data are
omitted. Nothing here writes study content.

`scripts/build_dashboards.py` is superseded; running it restores the legacy
tabbed shells at the same paths.
"""
from pathlib import Path
from html import escape
from urllib.parse import quote, unquote
import json
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pyq_layout  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
REG = json.loads((ROOT / 'data' / 'programmes.json').read_text())
CATALOGUE = json.loads((ROOT / 'coursework-data.js').read_text().split('window.COURSEWORK = ', 1)[1].strip().removesuffix(';'))
ASSIGN_SOURCES = json.loads((ROOT / 'coursework' / 'assignment-sources.json').read_text())
ASSIGN_PLANS = json.loads((ROOT / 'coursework' / 'assignment-plans.json').read_text())
# Verbatim unit objectives extracted from the block PDFs by scripts/extract_objectives.py.
_OBJ_PATH = ROOT / 'data' / 'unit-objectives.json'
OBJECTIVES = json.loads(_OBJ_PATH.read_text()) if _OBJ_PATH.exists() else {}


def unit_objectives(code, unit):
    return OBJECTIVES.get(code, {}).get(str(unit['block']), {}).get(str(unit['unit']))


# Verbatim end sections (Let Us Sum Up, Key Words / Glossary, Unit End Questions, self-assessment
# boxes) extracted from the block PDFs by scripts/extract_unit_sections.py.
_SEC_PATH = ROOT / 'data' / 'unit-sections.json'
SECTIONS = json.loads(_SEC_PATH.read_text()) if _SEC_PATH.exists() else {}


def unit_sections(code, unit):
    return SECTIONS.get(code, {}).get(str(unit['block']), {}).get(str(unit['unit']), {})


def pdf_source(prefix, unit, src, page_no):
    return (f'<p class="ct-note">Source: IGNOU Block {unit["block"]}, Unit {unit["unit"]} '
            f'(<a href="{prefix}{q(quote(src))}#page={page_no}" target="_blank" rel="noopener">PDF p. {page_no}</a>)</p>')


def pdf_sources(prefix, unit, refs):
    """One source line for several (pdf, page) references: "(PDF pp. 41, 48, 52)", each page linked."""
    refs = list(dict.fromkeys(refs))
    if len(refs) == 1:
        return pdf_source(prefix, unit, *refs[0])
    links = ', '.join(f'<a href="{prefix}{q(quote(src))}#page={p}" target="_blank" rel="noopener">{p}</a>' for src, p in refs)
    return f'<p class="ct-note">Source: IGNOU Block {unit["block"]}, Unit {unit["unit"]} (PDF pp. {links})</p>'


def question_items(items, numbers=None):
    """<ol> of verbatim questions. Printed numbers are kept when they are not 1, 2, 3, ...;
    printed answer keys and instruction lines inside the list are shown as plain lines."""
    out, open_ol = '', False
    for k, it in enumerate(items):
        text = it['text'] if isinstance(it, dict) else it
        if isinstance(it, dict) and (it.get('answerKey') or it.get('instruction')):
            if open_ol:
                out += '</ol>'
                open_ol = False
            out += f'<p>{escape(text)}</p>'
            continue
        if not open_ol:
            first = numbers[k] if numbers and numbers[k] else None
            out += f'<ol start="{q(first)}">' if first and first != '1' else '<ol>'
            open_ol = True
        val = f' value="{q(numbers[k])}"' if numbers and numbers[k] else ''
        note = ' <span class="ct-note">(The data table for this question is in the PDF.)</span>' if isinstance(it, dict) and it.get('table') else ''
        out += f'<li{val}>{escape(text)}{note}</li>'
    if open_ol:
        out += '</ol>'
    return out


def render_ignou_sections(prefix, unit, sec):
    """IGNOU summary, key words and self-assessment questions, verbatim from the unit."""
    html = ''
    if sec.get('summary'):
        s = sec['summary']
        inner = ''.join(f'<p>{escape(p)}</p>' for p in s['paragraphs']) + pdf_source(prefix, unit, s['source'], s['page'])
        html += section('ignou-summary', 'IGNOU unit summary', inner)
    if sec.get('keywords'):
        s = sec['keywords']
        lis = ''.join(f'<li><strong>{escape(x["term"])}</strong>: {escape(x["definition"])}</li>' if isinstance(x, dict)
                      else f'<li>{escape(x)}</li>' for x in s['items'])
        inner = f'<ul>{lis}</ul>' + pdf_source(prefix, unit, s['source'], s['page'])
        html += section('ignou-keywords', 'IGNOU key words', inner)
    boxes = sec.get('selfAssessment', [])
    if sec.get('questions') or boxes:
        inner = ''
        if boxes:
            inner += '<h3>Self-assessment questions</h3>'
            if len(boxes) > 1:
                inner += f'<p class="ct-note">The unit prints {len(boxes)} self-assessment boxes in its text, in this order.</p>'
            inner += '<div class="ct-checks">'
            for n, b in enumerate(boxes, 1):
                inner += '<div class="ct-check">'
                if len(boxes) > 1:
                    part = f' (part {b["part"]})' if b.get('part') else ''
                    inner += f'<p class="ct-check-label">In-text check {n}{part}</p>'
                if b.get('intro'):
                    inner += f'<p>{escape(b["intro"])}</p>'
                inner += question_items(b['items'])
                if b.get('answers'):
                    inner += '<details><summary>Answers</summary>' + question_items(b['answers']) + '</details>'
                elif b.get('answerKey'):
                    inner += f'<details><summary>Answers</summary><p>{escape(b["answerKey"])}</p></details>'
                inner += '</div>'
            inner += '</div>' + pdf_sources(prefix, unit, [(b['source'], b['page']) for b in boxes])
        if sec.get('questions'):
            s = sec['questions']
            inner += '<h3>Unit end questions</h3>'
            if s.get('intro'):
                inner += f'<p>{escape(s["intro"])}</p>'
            inner += question_items(s['items'], s.get('numbers'))
            inner += pdf_source(prefix, unit, s['source'], s['page'])
        html += section('ignou-questions', 'IGNOU questions', inner)
    return html
SITE = REG['site']['name']
CSS_VERSION = '4'


def q(value):
    return escape(str(value), quote=True)


def unit_href(unit):
    return f'units/block-{unit["block"]}-unit-{unit["unit"]}.html'


def page(prefix, title, description, body, crumbs, extra_head='', main_class='ct-main'):
    crumb_html = ' <span aria-hidden="true">/</span> '.join(
        f'<a href="{q(h)}">{escape(t)}</a>' if h else f'<span aria-current="page">{escape(t)}</span>' for t, h in crumbs)
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{q(title)}</title>
<meta name="description" content="{q(description)}">
<link rel="icon" href="{prefix}favicon.svg" type="image/svg+xml">
<link rel="preload" href="{prefix}assets/fonts/bricolage-grotesque-var-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{prefix}assets/css/tokens.css"><link rel="stylesheet" href="{prefix}assets/css/components.css">
<link rel="stylesheet" href="{prefix}assets/css/course-template.css?v={CSS_VERSION}">{extra_head}
</head><body class="course-template">
<main id="content" class="{main_class}">
<nav class="ct-crumbs" aria-label="Breadcrumb">{crumb_html}</nav>
{body}
</main>
</body></html>
'''


def section(sid, heading, inner):
    return f'<section class="ct-section" id="{sid}" aria-labelledby="{sid}-h"><h2 id="{sid}-h">{escape(heading)}</h2>{inner}</section>\n'


def link_list(items):
    """items: (label, href, note, external)"""
    lis = []
    for label, href, note, external in items:
        ext = ' target="_blank" rel="noopener"' if external else ''
        mark = ' <span class="ct-ext" aria-label="(opens in a new tab)">↗</span>' if external else ''
        n = f' <span class="ct-note">{escape(note)}</span>' if note else ''
        lis.append(f'<li><a href="{q(href)}"{ext}>{escape(label)}</a>{mark}{n}</li>')
    return f'<ul class="ct-links">{"".join(lis)}</ul>'


def folder_file(folder, name):
    return (ROOT / folder / name).exists()


def course_context(reg, cat):
    """Collect every real data point for one course, keyed by content-model section."""
    code, folder = reg['code'], reg['folder']
    slug = code.replace('-', '')
    res = reg.get('resources', {})
    ctx = {'reg': reg, 'cat': cat, 'code': code, 'slug': slug, 'folder': folder}
    # Existing study tools (root-relative, URL-quoted).
    tools = []
    if res.get('flashcards'):
        # Every registered deck is question/answer cards on the course's key terms and concepts
        # (MPC-006's deck covers statistical concepts and tests, not theories).
        tools.append(('Flashcards', quote(res['flashcards']), 'Revise key terms and concepts', False))
    elif any(u.get('points') for u in cat['units']):
        tools.append(('Flashcards', f'coursework.html?course={code}&view=flashcards&embedded=1', 'Built from the unit notes', False))
    if res.get('themes'):
        tools.append(('Themes and timeline', quote(res['themes']), '', False))
    if res.get('mindmap'):
        tools.append(('Mind map', quote(res['mindmap']), '', False))
    elif folder_file(folder, f'{slug}_Mind_Map.html'):
        tools.append(('Mind map', quote(f'{folder}/{slug}_Mind_Map.html'), '', False))
    if res.get('writingTemplates'):
        tools.append(('Writing templates', quote(res['writingTemplates']), '', False))
    for name, label in [(f'{slug}_Unit_Index.html', 'Unit index'), (f'{slug}_Block_Library.html', 'Block library'), (f'{slug}_Blocks.html', 'Block library')]:
        if folder_file(folder, name):
            tools.append((label, quote(f'{folder}/{name}'), '', False))
    for x in reg.get('dashboardExtras', []):
        src = x['src'].split('?')[0]
        target = (ROOT / folder / src).resolve().relative_to(ROOT)
        tools.append((x['label'], quote(str(target)), '', False))
    ctx['tools'] = tools
    ctx['sheets'] = {s['block']: s for s in cat.get('sheets', [])}
    # PYQs: verified paper records, existing analysis/answer pages, PYQ compilations in the folder.
    ctx['papers'] = cat.get('papers', [])
    pyq_pages = []
    if res.get('analysis'):
        pyq_pages.append(('PYQ analysis', quote(res['analysis']), '', False))
    if res.get('answers'):
        pyq_pages.append(('PYQ answer bank', quote(res['answers']), '', False))
    if cat.get('paperPractice'):
        pp = cat['paperPractice']
        pyq_pages.append((f'{pp["session"]} question-by-question revision plans', f'coursework.html?course={code}&view=analysis&embedded=1', 'Planning prompts, not model answers', False))
    for pdf in [p for p in sorted((ROOT / folder).glob(f'PYQ_{code}_*.pdf')) + sorted((ROOT / folder).glob(f'PYQ_{slug}_*.pdf')) if not re.search(r' \d+\.[a-z0-9]+$', p.name, re.I)]:
        pyq_pages.append((f'Past papers compilation ({pdf.stem.split("_")[-1]})', quote(str(pdf.relative_to(ROOT))), 'PDF', False))
    ctx['pyq_pages'] = pyq_pages
    # Exam pattern: only duration/marks stated on verified paper records.
    pattern = {}
    for p in ctx['papers']:
        if p.get('duration') and p.get('maximumMarks'):
            pattern.setdefault((p['duration'], p['maximumMarks']), []).append(p['session'])
    ctx['pattern'] = pattern
    # Assignments: newest verified booklet + guide.
    items = sorted([i for i in ASSIGN_SOURCES['items'] if i['code'] == code], key=lambda i: i['session'], reverse=True)
    ctx['assignment'] = items[0] if items else None
    ctx['older_assignments'] = items[1:]
    guide = next((g for g in ASSIGN_PLANS['guides'] if ctx['assignment'] and g['code'] == code and g['session'] == ctx['assignment']['session']), None)
    ctx['assignment_guide'] = guide
    # Per-unit cross references.
    ctx['unit_pyqs'], ctx['unit_assign'] = {}, {}
    for p in ctx['papers']:
        for row in p.get('topics', []):
            if len(row) >= 3:
                ctx['unit_pyqs'].setdefault(row[2], []).append((p['session'], row[0], row[1], p.get('url')))
    if guide:
        for qn in guide['questions']:
            for uid in qn.get('units', []):
                ctx['unit_assign'].setdefault(uid, []).append(qn)
    return ctx


def home_url(programme):
    """Programme course list as a folder URL (mapc/index.html -> mapc/), like build-registry.mjs pageUrl."""
    return re.sub(r'(^|/)index\.html$', r'\1', programme['homePage'])


def render_course(ctx, programme):
    reg, cat, code = ctx['reg'], ctx['cat'], ctx['code']
    prefix = '../'
    home = prefix + home_url(programme)
    title = reg['title']
    intro = reg.get('dashboardCopy', {}).get('intro', '')
    facts = [f'Year {reg["year"]}'] if reg.get('year') else []
    if reg.get('specialisation'):
        facts.append(reg['specialisation'])
    facts.append(f'{len(cat["blocks"])} blocks · {len(cat["units"])} units')
    if reg.get('credits'):
        facts.append(f'{reg["credits"]} credits')
    head = f'<header class="ct-head"><p class="ct-kicker">{escape(programme["code"])} · {escape(code)}</p><h1>{escape(title)}</h1>'
    if intro:
        head += f'<p class="ct-lede">{escape(intro)}</p>'
    head += f'<p class="ct-facts">{escape(" · ".join(facts))}</p>'
    toc = [('overview', 'Overview')]
    body = ''
    # Overview / syllabus: the block-unit structure is the syllabus we hold.
    ov = '<p>The syllabus below follows the prescribed blocks and units in the official course material. Each unit links to its own page and to the exact page of the prescribed block.</p>'
    body += section('overview', 'Overview', ov)
    # Study tools: one plain list of every existing tool page (replaces the old tabbed panels).
    study = [t for t in ctx['tools'] if t[0] == 'Flashcards']
    study += [t for t in ctx['pyq_pages'] if t[0] in ('PYQ analysis', 'PYQ answer bank')]
    study += [(f'Block {n} revision sheet', ctx['sheets'][n]['path'], '', False) for n in sorted(ctx['sheets'])]
    study += [t for t in ctx['tools'] if t[0] != 'Flashcards']
    if study:
        toc.append(('study-tools', 'Study tools'))
        items = ''.join(f'<li><a href="{q(prefix + h)}">{escape(l)}</a>' + (f' <span class="ct-note">{escape(n)}</span>' if n else '') + '</li>' for l, h, n, e in study)
        body += section('study-tools', 'Study tools', f'<ul class="ct-tools">{items}</ul>')
    toc.append(('blocks', 'Blocks and units'))
    # Block & unit map with block anchors.
    blocks_html = ''
    for b in cat['blocks']:
        n = b['number']
        units = [u for u in cat['units'] if u['block'] == n]
        rows = ''.join(f'<li><a href="{q(unit_href(u))}"><span class="ct-unit-no">Unit {u["unit"]}</span> {escape(u["title"])}</a></li>' for u in units)
        meta = [f'<a href="{prefix}{q(b["source"])}" target="_blank" rel="noopener">Prescribed block PDF</a> <span class="ct-note">{b["pages"]} pages{(" · " + str(round(b["bytes"] / 1048576)) + " MB") if b.get("bytes", 0) > 10 * 1048576 else ""}</span>']
        if n in ctx['sheets']:
            meta.append(f'<a href="{prefix}{q(ctx["sheets"][n]["path"])}">Revision sheet</a>')
        blocks_html += f'<section class="ct-block" id="block-{n}" aria-labelledby="block-{n}-h"><h3 id="block-{n}-h">Block {n}</h3><p class="ct-block-meta">{" · ".join(meta)}</p><ol class="ct-units">{rows}</ol></section>'
    body += section('blocks', 'Blocks and units', blocks_html)
    # Current assignment.
    a = ctx['assignment']
    if a:
        toc.append(('assignment', 'Assignment'))
        items = []
        if a.get('guide'):
            items.append((f'Assignment guide · {a["sessionLabel"]}', prefix + quote(a['guide']), 'Planning prompts, not model answers', False))
        items.append((f'Assignment booklet · {a["sessionLabel"]}', prefix + quote(a['path']), f'PDF, {a["pages"]} pages', False))
        items.append(('Official source on ignou.ac.in', a['source'], '', True))
        inner = f'<p>Latest verified booklet: {escape(a["sessionLabel"])}. Submission deadlines are not listed here; check the official IGNOU notice.</p>' + link_list(items)
        if ctx['older_assignments']:
            inner += '<p class="ct-note">Earlier booklets: ' + ', '.join(f'<a href="{prefix}{q(quote(o["guide"] if o.get("guide") else o["path"]))}">{escape(o["sessionLabel"])}</a>' for o in ctx['older_assignments']) + '</p>'
        body += section('assignment', 'Current assignment', inner)
    # PYQs.
    if ctx['papers'] or ctx['pyq_pages']:
        toc.append(('pyqs', 'Past papers'))
        inner = ''
        if ctx['papers']:
            def paper_link(p):
                return f'<a href="{q(p["url"])}" target="_blank" rel="noopener">Paper <span class="ct-ext" aria-label="(opens in a new tab)">↗</span></a>' if p.get('url') else '—'
            rows = ''.join(f'<tr><th scope="row">{escape(p["session"])}</th><td>{escape(str(p.get("duration") or "—"))}</td><td>{escape(str(p.get("maximumMarks", "—")))}</td><td>{len(p.get("topics", []))}</td><td>{paper_link(p)}</td></tr>' for p in ctx['papers'])
            inner += f'<div class="ct-table-wrap"><table class="ct-table"><caption>Verified question papers mapped to units</caption><thead><tr><th scope="col">Session</th><th scope="col">Duration</th><th scope="col">Max. marks</th><th scope="col">Questions mapped</th><th scope="col">Official PDF</th></tr></thead><tbody>{rows}</tbody></table></div>'
        others = [t for t in ctx['pyq_pages'] if t[0] not in ('PYQ analysis', 'PYQ answer bank')]
        if len(others) < len(ctx['pyq_pages']):
            inner += '<p>PYQ analysis and the answer bank are listed under <a href="#study-tools">Study tools</a>.</p>'
        if others:
            inner += link_list([(l, prefix + h if not h.startswith('http') else h, n, e) for l, h, n, e in others])
        body += section('pyqs', 'Previous year questions', inner)
    # Exam pattern: only if stated on verified papers.
    if ctx['pattern']:
        toc.append(('exam', 'Exam pattern'))
        lis = ''.join(f'<li>{escape(str(d))}, maximum {escape(str(m))} marks <span class="ct-note">({escape(", ".join(s))} paper{"s" if len(s) > 1 else ""})</span></li>' for (d, m), s in ctx['pattern'].items())
        body += section('exam', 'Exam pattern', f'<p>As stated on the verified question papers above. Check the current paper for the exact pattern.</p><ul>{lis}</ul>')
    toc_html = '<nav class="ct-toc" aria-label="On this page"><ul>' + ''.join(f'<li><a href="#{i}">{escape(t)}</a></li>' for i, t in toc) + '</ul></nav>'
    head += toc_html + '</header>'
    # Old tabbed-dashboard deep links (?view=…, used by coursework.html and saved bookmarks).
    # Includes MPC-003's former tab ids (pyq-analysis, pyq-answers, cheatsheets, home) and coursework.html mode names.
    routes = {'units': f'{prefix}coursework.html?course={code}&view=desk&embedded=1',
              'cheatsheets': '#study-tools' if ctx['sheets'] else '#blocks', 'resources': '#study-tools'}
    routes['sheets'] = routes['cheatsheets']
    for key, label in [('flashcards', 'Flashcards'), ('themes', 'Themes and timeline'), ('mindmap', 'Mind map')]:
        hit = next((h for l, h, n, e in ctx['tools'] if l == label), None)
        routes[key] = prefix + hit if hit else f'{prefix}coursework.html?course={code}&view={key}&embedded=1'
    for key, label in [('analysis', 'PYQ analysis'), ('answers', 'PYQ answer bank')]:
        hit = next((h for l, h, n, e in ctx['pyq_pages'] if l == label), None)
        routes[key] = prefix + hit if hit else f'{prefix}coursework.html?course={code}&view={key}&embedded=1'
    routes['pyq-analysis'], routes['pyq-answers'] = routes['analysis'], routes['answers']
    for x in reg.get('dashboardExtras', []):
        hit = next((h for l, h, n, e in ctx['tools'] if l == x['label']), None)
        if hit:
            routes[x['mode']] = prefix + hit
    unit_ids = {u['id']: unit_href(u) for u in cat['units']}
    # Before any ?view= redirect, persist first-touch attribution (mirroring usage.js) and carry every
    # non-routing query parameter (ref, utm_*, internal, session, tag, etc.) onto the destination URL.
    script = ('<script>(()=>{const p=new URLSearchParams(location.search),v=p.get("view");if(!v)return;'
              f'const r={json.dumps(routes)},u={json.dumps(unit_ids)},h=location.hash.slice(1);'
              'const save=()=>{try{'
              'const dnt=[navigator.doNotTrack,window.doNotTrack,navigator.msDoNotTrack].some(x=>["1","yes"].includes(String(x??"").toLowerCase()));'
              'if(dnt||navigator.globalPrivacyControl===true||localStorage.getItem("igknow-usage-optout")==="1")return;'
              'const i=p.get("internal");if(i==="1")localStorage.setItem("igknow-internal","1");else if(i==="0")localStorage.removeItem("igknow-internal");'
              'if(sessionStorage.getItem("igknow-utm-v1")!==null)return;'
              'const tag=k=>{const x=(p.get(k)||"").trim();return x?x.slice(0,60):null};'
              'let rh=null;try{const host=document.referrer?new URL(document.referrer).hostname.toLowerCase().slice(0,60):"";'
              'if(host&&host!==String(location.hostname||"").toLowerCase()&&host!=="igknow.com"&&host!=="www.igknow.com")rh=host}catch{}'
              'sessionStorage.setItem("igknow-utm-v1",JSON.stringify({ref:tag("ref"),utm_source:tag("utm_source"),utm_medium:tag("utm_medium"),utm_campaign:tag("utm_campaign"),referrer_host:rh,referrer_sent:false}));'
              '}catch{}};'
              'const go=(dest,kh)=>{save();const d=new URL(dest,location.href),fixed=new Set(["view",...d.searchParams.keys()]);'
              'p.forEach((val,k)=>{if(!fixed.has(k))d.searchParams.append(k,val)});'
              'if(kh)d.hash="#"+kh;location.replace(d.href)};'
              'if(v==="units"&&u[h]){go(u[h],"");return}const t=r[v];if(!t)return;'
              'if(t[0]==="#"){location.hash=t;return}go(t,h&&!u[h]?h:"")})();</script>')
    desc = f'{code} {title}: blocks and units, assignment, past papers and study tools.'
    return page(prefix, f'{code} · {title} · {SITE}', desc, head + body + script,
                [(programme['code'], home), (code, None)], main_class='ct-main ct-wide')


def render_unit(ctx, unit, programme, course_href):
    reg, cat, code = ctx['reg'], ctx['cat'], ctx['code']
    prefix = '../../'
    uid = unit['id']
    title = unit['title']
    block = next(b for b in cat['blocks'] if b['number'] == unit['block'])
    body = f'<header class="ct-head"><p class="ct-kicker">{escape(code)} · Block {unit["block"]} · Unit {unit["unit"]}</p><h1>{escape(title)}</h1></header>\n'
    has_notes = bool(unit.get('points'))
    obj = unit_objectives(code, unit)
    if obj:
        inner = f'<p>{escape(obj["intro"])}</p>' if obj.get('intro') else ''
        inner += '<ul>' + ''.join(f'<li>{escape(i)}</li>' for i in obj['items']) + '</ul>'
        inner += (f'<p class="ct-note">Source: IGNOU Block {unit["block"]}, Unit {unit["unit"]} '
                  f'(<a href="{prefix}{q(quote(obj["source"]))}#page={obj["page"]}" target="_blank" rel="noopener">PDF p. {obj["page"]}</a>)</p>')
        body += section('objectives', 'Objectives', inner)
    sec = unit_sections(code, unit)
    body += render_ignou_sections(prefix, unit, sec)
    if unit.get('points'):
        body += section('summary', 'Summary', ''.join(f'<p>{escape(p)}</p>' for p in unit['points']))
    if unit.get('terms'):
        body += section('terms', 'Key terms', '<ul class="ct-terms">' + ''.join(f'<li>{escape(t)}</li>' for t in unit['terms']) + '</ul>')
    if unit.get('example'):
        body += section('example', 'Worked example', f'<p>{escape(unit["example"])}</p>')
    if unit.get('pitfall'):
        body += section('pitfall', 'Common mistake', f'<p>{escape(unit["pitfall"])}</p>')
    if unit['block'] in ctx['sheets']:
        s = ctx['sheets'][unit['block']]
        body += section('sheet', 'Revision sheet', f'<p class="ct-go"><a href="{prefix}{q(s["path"])}">Block {unit["block"]} revision sheet</a></p>')
    practice = ''
    if unit.get('question'):
        practice += f'<h3>Self-test</h3><p>{escape(unit["question"])}</p>'
    pyqs = ctx['unit_pyqs'].get(uid, [])
    if pyqs:
        lis = ''.join(f'<li>{escape(s)} · Q{n}: {escape(t)}' + (f' <a href="{q(url)}" target="_blank" rel="noopener">Paper <span class="ct-ext" aria-label="(opens in a new tab)">↗</span></a>' if url else '') + '</li>' for s, n, t, url in pyqs)
        practice += f'<h3>Past paper questions mapped to this unit</h3><ul>{lis}</ul><p class="ct-note">Topic labels paraphrase the paper; read the official PDF for exact wording.</p>'
    asg = ctx['unit_assign'].get(uid, [])
    if asg and ctx['assignment']:
        a = ctx['assignment']
        lis = ''.join(f'<li>Q{escape(str(x.get("id") or x.get("number", "")))}: {escape(x["topic"])}' + (f' <span class="ct-note">{x["marks"]} marks</span>' if x.get('marks') else '') + '</li>' for x in asg)
        practice += f'<h3>Assignment {escape(a["sessionLabel"])}</h3><ul>{lis}</ul><p class="ct-go"><a href="{prefix}{q(quote(a.get("guide") or a["path"]))}">Open the assignment guide</a></p>'
    if practice:
        body += section('practice', 'Practice questions', practice)
    # Course-wide past papers: the PYQ analysis page and, where one exists, the PYQ answer bank.
    pyq_links = [(h, f'{code} previous year question papers' if l == 'PYQ analysis' else f'{code} PYQ answer bank')
                 for l, h, n, e in ctx['pyq_pages'] if l in ('PYQ analysis', 'PYQ answer bank')]
    if pyq_links:
        body += section('past-papers', 'Past papers', ''.join(f'<p class="ct-go"><a href="{prefix}{q(h)}">{escape(t)}</a></p>' for h, t in pyq_links))
    flash = next((h for l, h, n, e in ctx['tools'] if l == 'Flashcards'), None)
    if flash:
        body += section('flashcards', 'Flashcards', f'<p class="ct-go"><a href="{prefix}{q(flash)}">Open the {escape(code)} flashcards</a></p>')
    if not has_notes:
        body += '<p class="ct-empty">Unit notes are not yet available. Read the prescribed unit below.</p>\n'
    cite = f'<p>IGNOU {escape(code)} {escape(reg["title"])}, Block {unit["block"]}, Unit {unit["unit"]} (“{escape(unit.get("sourceTitle") or title)}”), starting on page {unit.get("page", 1)} of the {block["pages"]}-page prescribed block.</p><p class="ct-go"><a href="{prefix}{q(unit["source"])}" target="_blank" rel="noopener">Open the prescribed unit (PDF)</a></p>'
    if has_notes:
        cite += ('<p class="ct-note">The Summary, Key terms and other notes above are original study notes based on this unit, not official text.'
                 + (' Objectives, the IGNOU summary and key words, and the self-assessment questions are quoted from the unit.' if sec or obj else '') + '</p>')
    body += section('source', 'Source', cite)
    # Prev / next within the course.
    units = cat['units']
    i = units.index(unit)
    pn = []
    if i > 0:
        pn.append(f'<a rel="prev" href="{q(Path(unit_href(units[i - 1])).name)}">← Unit {units[i - 1]["unit"]}: {escape(units[i - 1]["title"])}</a>')
    if i < len(units) - 1:
        pn.append(f'<a rel="next" href="{q(Path(unit_href(units[i + 1])).name)}">Unit {units[i + 1]["unit"]}: {escape(units[i + 1]["title"])} →</a>')
    if pn:
        body += f'<nav class="ct-pager" aria-label="Units">{"".join(pn)}</nav>'
    desc = f'{code} Block {unit["block"]} Unit {unit["unit"]}: {title}. ' + ('Summary, key terms, practice and source.' if has_notes else 'Source link and related study tools.')
    return page(prefix, f'{code} · Unit {unit["unit"]}: {title} · {SITE}', desc, body,
                [(programme['code'], prefix + home_url(programme)), (code, f'../{course_href}#block-{unit["block"]}'), (f'Unit {unit["unit"]}', None)])


GAP_SECTIONS = [
    ('Overview copy', lambda c: bool(c['reg'].get('dashboardCopy'))),
    ('Block PDFs', lambda c: bool(c['cat']['blocks'])),
    ('Unit objectives', lambda c: f'{sum(1 for u in c["cat"]["units"] if unit_objectives(c["code"], u))}/{len(c["cat"]["units"])}'),
    ('IGNOU summary', lambda c: f'{sum(1 for u in c["cat"]["units"] if unit_sections(c["code"], u).get("summary"))}/{len(c["cat"]["units"])}'),
    ('IGNOU key words', lambda c: f'{sum(1 for u in c["cat"]["units"] if unit_sections(c["code"], u).get("keywords"))}/{len(c["cat"]["units"])}'),
    ('IGNOU unit end questions (units)', lambda c: f'{sum(1 for u in c["cat"]["units"] if unit_sections(c["code"], u).get("questions"))}/{len(c["cat"]["units"])}'),
    ('IGNOU self-assessment boxes (units; boxes)', lambda c: (lambda n, b: f'{n}/{len(c["cat"]["units"])}; {b} boxes')(
        sum(1 for u in c['cat']['units'] if unit_sections(c['code'], u).get('selfAssessment')),
        sum(len(unit_sections(c['code'], u).get('selfAssessment', [])) for u in c['cat']['units']))),
    ('Unit summaries', lambda c: f'{sum(1 for u in c["cat"]["units"] if u.get("points"))}/{len(c["cat"]["units"])}'),
    ('Key terms', lambda c: f'{sum(1 for u in c["cat"]["units"] if u.get("terms"))}/{len(c["cat"]["units"])}'),
    ('Self-test question', lambda c: f'{sum(1 for u in c["cat"]["units"] if u.get("question"))}/{len(c["cat"]["units"])}'),
    ('Revision sheets', lambda c: f'{len(c["sheets"])}/{len(c["cat"]["blocks"])}'),
    ('Flashcards', lambda c: any(l == 'Flashcards' for l, *_ in c['tools'])),
    ('Verified papers (unit-mapped)', lambda c: len(c['papers']) or False),
    ('PYQ analysis / answers pages', lambda c: len(c['pyq_pages']) or False),
    ('Exam pattern (from papers)', lambda c: bool(c['pattern'])),
    ('Current assignment', lambda c: c['assignment']['sessionLabel'] if c['assignment'] else False),
    ('Assignment guide', lambda c: bool(c['assignment'] and c['assignment'].get('guide'))),
    ('eGyanKosh link', lambda c: False),
    ('Course page generated', lambda c: bool(c['reg'].get('dashboardGenerated'))),
]


def cell(v):
    if v is True:
        return 'yes'
    if v is False or v == 0:
        return '**missing**'
    s = str(v)
    if re.fullmatch(r'0/\d+', s):
        return f'**missing** ({s})'
    return s


def main():
    written, unit_count, contexts = 0, 0, []
    cat_by_code = {c['code']: c for c in CATALOGUE['courses']}
    for programme in REG['programmes']:
        for reg in programme['courses']:
            cat = cat_by_code.get(reg['code'])
            if not cat or not reg.get('dashboard'):
                continue
            ctx = course_context(reg, cat)
            contexts.append(ctx)
            course_file = Path(unquote(cat['dashboard']))
            if reg.get('dashboardGenerated'):
                (ROOT / course_file).write_text(render_course(ctx, programme))
                written += 1
            out_dir = ROOT / reg['folder'] / 'units'
            out_dir.mkdir(exist_ok=True)
            for unit in cat['units']:
                (ROOT / reg['folder'] / unit_href(unit)).write_text(render_unit(ctx, unit, programme, quote(course_file.name)))
                unit_count += 1
    # These PYQ analysis pages are legacy hand-built pages, outside the course
    # page renderer above. Keep their revision controls wired after content
    # regeneration so the study-progress initializer is not lost.
    legacy_pyq_pages = {
        'MPC 001 - Cognitive Psychology/MPC001_PYQ_Analysis.html': 'm001',
        'MPCE 046 - Applied Positive Psychology/MPCE046_PYQ_Analysis.html': 'mpce046',
    }
    for bapch_pyq in sorted((ROOT / 'ba-psychology').glob('bpcc-*-pyq.html')):
        legacy_pyq_pages[bapch_pyq.relative_to(ROOT).as_posix()] = bapch_pyq.stem.replace('-pyq', '').replace('-', '')
    for relative, course_key in legacy_pyq_pages.items():
        legacy_pyq = ROOT / relative
        if not legacy_pyq.exists():
            continue
        page = legacy_pyq.read_text()
        if f'window.initStudyProgress?.({{course:"{course_key}"' in page:
            continue
        progress = f'''<script defer src="../supabase-client.js"></script>
<script defer src="../app-auth.js"></script>
<script defer src="../study-progress.js"></script>
<script>(window.mapcInit = window.mapcInit || []).push(function () {{
var rows=[].slice.call(document.querySelectorAll("#unit-table tbody tr")).sort(function(a,b){{return a.dataset.order-b.dataset.order;}});
window.initStudyProgress?.({{course:"{course_key}",keys:rows.map(function(r){{return "pyq-unit-"+r.dataset.order;}}),targets:function(){{return rows.map(function(r){{return r.cells[0];}});}}}});
}});</script>'''
        page = page.replace('</body>', progress + '\n</body>')
        legacy_pyq.write_text(page)
    # Phone-first layout of every PYQ analysis page with a unit table (unit table first on phones,
    # desktop order kept); see scripts/pyq_layout.py. Idempotent. Also the structure-only programmes'
    # PYQ pages (ba-psychology/bpcc-101-pyq.html ...), so a layout change reaches them without
    # rebuilding them from the git-ignored _lane_papers inputs.
    for analysis in sorted(ROOT.glob('*/*_PYQ_Analysis.html')) + sorted(ROOT.glob('*/*-pyq.html')):
        page = analysis.read_text()
        laid_out = pyq_layout.apply(page)
        if laid_out != page:
            analysis.write_text(laid_out)
    # Gap report.
    lines = ['# Course gaps', '', 'Generated by `scripts/build_course_pages.py` from `data/programmes.json` and `coursework-data.js`. Do not edit by hand.',
             '', '"missing" means no data in the repository. Fill gaps only from official sources present in the repo, never by inventing content (see docs/CONTENT_CHECKLIST.md).', '']
    header = ['Section'] + [c['code'] for c in contexts]
    lines.append('| ' + ' | '.join(header) + ' |')
    lines.append('|' + '---|' * len(header))
    for name, fn in GAP_SECTIONS:
        lines.append('| ' + ' | '.join([name] + [cell(fn(c)) for c in contexts]) + ' |')
    missing = [f'{c["code"]} Block {u["block"]} Unit {u["unit"]}' for c in contexts for u in c['cat']['units'] if not unit_objectives(c['code'], u)]
    reasons = {f'{g["course"]} Block {g["block"]} Unit {g["unit"]}': g['reason'] for g in OBJECTIVES.get('gaps', [])}
    obj_note = ('- **Unit objectives**: extracted verbatim from the prescribed block PDFs into `data/unit-objectives.json` by `scripts/extract_objectives.py`. '
                + ('Missing: ' + '; '.join(f'{m} ({reasons.get(m, "not extracted")})' for m in missing) + '.' if missing else 'Every catalogued unit has objectives.'))
    # IGNOU end sections: remaining gaps, grouped by section and course.
    sec_gaps = SECTIONS.get('gaps', [])
    sec_lines = []
    for key, label in [('summary', 'IGNOU summary'), ('keywords', 'IGNOU key words'), ('questions', 'IGNOU unit end questions')]:
        # Whole-section gaps, grouped by their recorded reason (never a generic phrase).
        by_reason = {}
        for g in sec_gaps:
            if g['section'] == key and not g.get('partial'):
                by_reason.setdefault(g['reason'], {}).setdefault(g['course'], []).append(f'B{g["block"]} U{g["unit"]}')
        for reason, by_course in by_reason.items():
            sec_lines.append(f'  - {label}: ' + '; '.join(f'{c} ({", ".join(v)})' for c, v in by_course.items())
                             + f' — {reason.rstrip(".")}.')
    for g in sec_gaps:
        if g.get('partial'):
            sec_lines.append(f'  - {g["course"]} Block {g["block"]} Unit {g["unit"]} ({g["section"]}, partial): {g["reason"].rstrip(".")}.')
    sec_note = ['- **IGNOU summary / key words / questions**: quoted verbatim from each unit\'s "Let Us Sum Up", "Key Words"/"Glossary", '
                '"Unit End Questions" and in-text self-assessment boxes by `scripts/extract_unit_sections.py` into `data/unit-sections.json`. '
                'The "IGNOU unit end questions" row counts units with a Unit End Questions section; the "IGNOU self-assessment boxes" row counts '
                'units with at least one in-text box, then the number of boxes. Answers are shown only where the unit '
                'prints them and they match a box.' + (' Remaining gaps:' if sec_lines else '')] if SECTIONS else []
    lines += ['', '## Notes', '',
              obj_note] + sec_note + (sec_lines if SECTIONS else []) + [
              '- **eGyanKosh**: the repo only has eGyanKosh records for practical handbooks (`coursework/handbook-sources.json`), none for these ten courses.',
              '- **Exam pattern** is shown only as stated on verified paper records (duration, maximum marks). Courses without verified paper records have none.',
              '- **MPC-003**: course page generated since Milestone 3b; its mind map was extracted to `MPC003_Mind_Map.html`.', '']
    (ROOT / 'docs' / 'COURSE_GAPS.md').write_text('\n'.join(lines))
    print(f'Built {written} course pages and {unit_count} unit pages; wrote docs/COURSE_GAPS.md ({len(contexts)} courses).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
