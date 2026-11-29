"""Generate course shells using MPC-003's study-desk structure; preserve its original dashboard."""
from pathlib import Path
from html import escape
from urllib.parse import unquote
import json

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / 'coursework-data.js').read_text().split('window.COURSEWORK = ', 1)[1].strip().removesuffix(';'))
MODES = [('home', '✦', 'Study Desk'), ('mindmap', '◇', 'Mind Map'), ('flashcards', '▶', 'Flashcards'), ('themes', '☷', 'Themes'), ('cheatsheets', '☰', 'Cheat Sheets'), ('analysis', '★', 'Analysis'), ('answers', '✎', 'Answers')]
COPY = {
 'MPC-001': ('Understand how we <em>think.</em>', 'Connect attention, learning and memory. Recall the ideas, trace the theories, then practise explaining them.'),
 'MPC-002': ('Follow a lifetime of <em>change.</em>', 'Connect development across the lifespan. Move between the theories, their evidence and the questions they help answer.'),
 'MPC-004': ('See the <em>social</em> pattern.', 'Move from a concept to its evidence, then practise explaining social behaviour in context.'),
 'MPC-005': ('Build a study you can <em>defend.</em>', 'Connect the research question, design decisions and evidence. Practise explaining why a method fits.'),
 'MPC-006': ('Make the numbers <em>mean</em> something.', 'Connect the data, the test and its assumptions. Keep each calculation tied to the conclusion it permits.'),
 'MPCE-031': ('Understand people <em>at work.</em>', 'Connect motivation, leadership and organisational life. Recall the concepts, apply them to a workplace, then build your answer.'),
 'MPCE-032': ('Help people <em>develop.</em>', 'Connect learning, performance and human resource development. Use the theory to explain practical choices at work.'),
 'MPCE-033': ('Make sense of <em>change.</em>', 'Connect diagnosis, intervention and evaluation. Follow how organisations learn and how planned change can be assessed.'),
 'MPCE-046': ('Understand what helps people <em>flourish.</em>', 'Connect strengths, wellbeing and their applications. Compare the evidence, practise the distinctions, then build your answer.'),
}

def q(value): return escape(str(value), quote=True)
def workbook(code, view): return f'../coursework.html?course={code}&view={view}&embedded=1'
def frame(mode, src, label):
 return f'<section class="tab-panel" id="panel-{mode}" role="tabpanel" aria-label="{q(label)}" hidden><iframe class="iframe-full" data-src="{q(src)}" title="{q(label)}"></iframe></section>'

for c in DATA['courses']:
 code = c['code']
 if code == 'MPC-003': continue
 path = ROOT / unquote(c['dashboard'])
 slug = code.replace('-', '')
 heading, intro = COPY[code]
 nav = ''.join(f'<button class="tab-btn{(" active" if mode == "home" else "")}" id="tab-{mode}" role="tab" aria-selected="{str(mode == "home").lower()}" aria-controls="panel-{mode}" tabindex="{0 if mode == "home" else -1}" data-tab="{mode}"><span class="ni" aria-hidden="true">{icon}</span>{label}</button>' for mode, icon, label in MODES)
 routes = [
 ('flashcards','recall','Recall it',f'{len(c["units"])*2} explanation and application cards, linked to prescribed units.' if code.startswith('MPCE') else 'Focused flashcards for active recall and quick review.','Start flashcards'),
 ('answers','exam','Write for marks','Build an explanation, apply an example and check its limitations.','Open answer bank'),
 ('mindmap','map','See the links','Explore the course structure and return to the prescribed reading.','Explore map'),
 ('themes','notes','Trace the themes','Follow ideas and connections across the course blocks.','View themes'),
 ('cheatsheets','sheets','Condense it',f'{len(c["sheets"])} printable block sheets for a shorter revision pass.','Open sheets'),
 ]
 cards=''.join(f'<button class="study-card study-card--{kind}" data-tab="{mode}"><span class="study-card__number">{i:02}</span><span><span class="study-card__title">{title}</span><span class="study-card__copy">{q(copy)}</span></span><span class="study-card__go">{cta}</span></button>' for i,(mode,kind,title,copy,cta) in enumerate(routes,1))
 source_links = ''.join(f'<a href="../{q(b["source"])}" target="_blank" rel="noopener">Block {b["number"]} <span>{b["pages"]} pages{(' · ' + str(round(b['bytes']/1024/1024)) + ' MB') if b.get('bytes',0)>10*1024*1024 else ''} ↗</span></a>' for b in c['blocks'])
 extras='<button data-tab="units">Browse all units →</button><button data-tab="analysis">Explore past papers →</button>'
 if code == 'MPC-006': extras += '<button data-tab="tests">Statistical test guide →</button><button data-tab="worked">Worked calculations →</button>'
 frames=''
 for mode,_,label in MODES[1:]:
  key={'flashcards':'existingFlashcards','themes':'existingThemes','analysis':'existingAnalysis','answers':'existingAnswers'}.get(mode)
  if mode=='cheatsheets': continue
  if mode=='mindmap' and (path.parent / f'{slug}_Mind_Map.html').exists(): src=f'{slug}_Mind_Map.html'
  elif key and c.get(key): src='../'+c[key]+'?embedded=1'
  else: src=workbook(code, mode)
  frames += frame(mode,src,f'{code} · {label}')
 frames += frame('units',workbook(code,'desk'),f'{code} · Prescribed units')
 if code=='MPC-006': frames += frame('worked','../statistics-worked.html',f'{code} · Worked calculations')
 if code=='MPC-006': frames += frame('tests','MPC006_Statistical_Tests_Comparison.html?embedded=1',f'{code} · Statistical test guide')
 sheet_buttons=''.join(f'<button class="sheet-tab{(" active" if i==0 else "")}" data-sheet="../{q(s["path"])}" aria-pressed="{str(i==0).lower()}">Block {s["block"]}</button>' for i,s in enumerate(c['sheets']))
 frames += f'<section class="tab-panel" id="panel-cheatsheets" role="tabpanel" aria-labelledby="tab-cheatsheets" hidden><div class="sheet-toolbar"><div class="sheet-tabs" aria-label="Choose revision sheet">{sheet_buttons}</div><a id="open-sheet" href="../{q(c["sheets"][0]["path"])}" target="_blank" rel="noopener">Open / print sheet ↗</a></div><iframe class="iframe-full sheet-frame" id="sheet-frame" data-src="../{q(c["sheets"][0]["path"])}" title="{code} · Printable revision sheet"></iframe></section>'
 html=f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{code} · {q(c['title'])} · Study Dashboard</title>
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Crimson+Pro:ital,wght@0,400;0,600;0,700;1,400&amp;family=Inter:wght@400;500;600;700&amp;display=swap" rel="stylesheet">
<link rel="stylesheet" href="../course-dashboard.css">

</head><body class="course-dashboard" data-course="{code}">
<a class="dashboard-skip" href="#panel-home">Skip to study desk</a>
<nav class="topbar" aria-label="{code} study modes"><div class="topbar-brand">{code} <span>{q(c['title'])}</span></div><div class="dashboard-tabs" role="tablist" aria-label="Study modes">{nav}</div></nav>
<div class="content-area"><section class="tab-panel active" id="panel-home" role="tabpanel" aria-labelledby="tab-home"><main class="study-home"><div class="desk-shell"><p class="desk-kicker">{code} · {q(c['title'])}</p><h1 class="desk-title">{heading}</h1><p class="desk-copy">{q(intro)}</p><p class="route-label">Choose a study route</p><div class="study-grid">{cards}</div><div class="desk-links">{extras}</div><section class="desk-sources" aria-label="Prescribed reading"><div><h2>Read the prescribed material</h2><p>{len(c['blocks'])} blocks · {len(c['units'])} units</p></div><div class="source-links">{source_links}</div></section><p class="desk-footnote">Use the tabs to switch modes. Your place in each study panel stays available while this dashboard is open.</p></div></main></section>{frames}</div>
<noscript><p class="no-script">Enable JavaScript for study panels, or <a href="../coursework.html">open the coursework catalogue</a>.</p></noscript>
<script src="../course-nav.js?v=3"></script><script src="../course-dashboard.js"></script>

</body></html>'''
 path.write_text(html)
print(f'Built {len(DATA["courses"])-1} dashboards; preserved original MPC-003 dashboard.')
