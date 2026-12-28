// Static SEO audit over dist: titles, descriptions, canonicals, dups, JSON-LD, sitemap coverage, lang, img alt, disclaimer.
import fs from 'fs'; import path from 'path';
const root = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const ORIGIN = (JSON.parse(fs.readFileSync(new URL('../data/programmes.json', import.meta.url), 'utf8')).site?.canonicalOrigin || 'https://igknow.com').replace(/\/+$/, '') + '/';
const pages=[]; (function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f); if(fs.statSync(p).isDirectory()) walk(p); else if(f.endsWith('.html') && !/ \d\.html$/.test(f)) pages.push(path.relative(root,p));}})(root);
const strip = h => h.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
const crossCanon=new Set();
const robotsNoindex=new Set(); // pages whose <meta name="robots"> says noindex (noindex, follow for thin pages)
const res={pages:pages.length,noTitle:[],noDesc:[],noCanon:[],badCanon:[],noLang:[],imgNoAlt:[],noDisclaimer:[],ldErr:[],noOg:[]}; const titles={},descs={};
let ldCount=0; const ldTypes={};
for(const p of pages){
  const h=fs.readFileSync(path.join(root,p),'utf8'); const head=(h.match(/<head\b[\s\S]*?<\/head>/i)||[''])[0];
  const t=(head.match(/<title>([\s\S]*?)<\/title>/i)||[])[1]?.trim(); if(!t) res.noTitle.push(p); else (titles[t]=titles[t]||[]).push(p);
  const d=(head.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i)||[])[1]?.trim(); if(!d) res.noDesc.push(p); else (descs[d]=descs[d]||[]).push(p);
  const c=(head.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)||[])[1];
  const expect=ORIGIN+(p==='index.html'?'':p.replace(/(^|\/)index\.html$/,'$1').split('/').map(encodeURIComponent).join('/'));
  if(!c) res.noCanon.push(p); else if(c!==expect && p!=='404.html'){ const tgt=decodeURIComponent(c.replace(ORIGIN,''))||'index.html'; if(fs.existsSync(path.join(root,tgt))) crossCanon.add(p); else res.badCanon.push(p+' -> '+c);}
  if(/<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(head)) robotsNoindex.add(p);
  if(!/og:title/.test(head)||!/twitter:card/.test(head)) res.noOg.push(p);
  if(!/<html\b[^>]*\blang=["']en/i.test(h)) res.noLang.push(p);
  for(const m of strip(h).matchAll(/<img\b[^>]*>/gi)) if(!/\balt\s*=/.test(m[0])) {res.imgNoAlt.push(p);break;}
  if(!/Not affiliated with (?:or endorsed by )?IGNOU/i.test(strip(h))) res.noDisclaimer.push(p);
  for(const m of h.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){ try{const j=JSON.parse(m[1]); ldCount++; for(const x of [].concat(j['@graph']||j)) ldTypes[x['@type']]=(ldTypes[x['@type']]||0)+1;}catch(e){res.ldErr.push(p+': '+e.message);} }
}
const dupT=Object.entries(titles).filter(([k,v])=>v.length>1), dupD=Object.entries(descs).filter(([k,v])=>v.length>1);
let sm={}; try{const s=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8'); const locs=[...s.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]); const set=new Set(locs);
 // Pages left out of the sitemap on purpose: noindex pages and the legal pages (scripts/seo.mjs inSitemap).
 const url=p=>ORIGIN+(p==='index.html'?'':p.replace(/(^|\/)index\.html$/,'$1').split('/').map(encodeURIComponent).join('/'));
 const noindexListed=[...robotsNoindex].filter(p=>set.has(url(p)));
 const missing=pages.filter(p=>p!=='404.html'&&!crossCanon.has(p)&&!robotsNoindex.has(p)&&!['privacy.html','terms.html','refunds.html'].includes(p)).filter(p=>!set.has(ORIGIN+(p==='index.html'?'':p.replace(/(^|\/)index\.html$/,'$1').split('/').map(encodeURIComponent).join('/'))));
 sm={urls:locs.length,missing:missing.length,missingList:missing.slice(0,10),noindexPages:robotsNoindex.size,noindexListed:noindexListed.length};}catch(e){sm={error:e.message};}
let robots=''; try{robots=fs.readFileSync(path.join(root,'robots.txt'),'utf8');}catch{}
console.log(JSON.stringify({pages:res.pages, crossCanonical:crossCanon.size, missingTitle:res.noTitle.length, missingDesc:res.noDesc.length, missingCanonical:res.noCanon.length, wrongCanonical:res.badCanon.length, missingOgTwitter:res.noOg.length, dupTitles:dupT.length, dupDescs:dupD.length, noLang:res.noLang.length, imgNoAlt:res.imgNoAlt.length, noDisclaimer:res.noDisclaimer.length, jsonLdBlocks:ldCount, jsonLdTypes:ldTypes, jsonLdErrors:res.ldErr.length, sitemap:sm, robots},null,1));
const show=(n,a)=>a.length&&console.log(n, a.slice(0,8));
show('noTitle',res.noTitle);show('noDesc',res.noDesc);show('noCanon',res.noCanon);show('badCanon',res.badCanon);show('noLang',res.noLang);show('imgNoAlt',res.imgNoAlt);show('noDisclaimer',res.noDisclaimer);show('ldErr',res.ldErr);
dupT.slice(0,8).forEach(([k,v])=>console.log('DUP TITLE',k,v)); dupD.slice(0,8).forEach(([k,v])=>console.log('DUP DESC',k.slice(0,60),v));

// ---------- Discovery checks (fail the run) ----------
// 1. "IGNOU" in the title of every page type that targets IGNOU searches (all but legal pages and 404).
// 2. Title length: at most TITLE_MAX (60, scripts/seo.mjs) for every page, unit pages included.
// 3. Every PYQ page (MAPC *_PYQ_Analysis.html, structure-only <code>-pyq.html) has >= 1 inbound link from a hub (/, /mapc/, /ba-psychology/).
// 4. vercel.json sends X-Robots-Tag: noindex for *.vercel.app hosts (preview/mirror deployments).
const TITLE_MAX = 60, UNIT_TITLE_MAX = 60;
const NO_IGNOU = new Set(['404.html', 'privacy.html', 'terms.html', 'refunds.html', 'my-progress.html']);
const HUBS = ['index.html', 'mapc/index.html', 'ba-psychology/index.html'];
const isPyq = p => /_PYQ_Analysis\.html$|-pyq\.html$/.test(p);
const isUnit = p => /\/block-\d+-unit-\d+\.html$/.test(p);
const decodeEnt = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
const failures = [];
const noIgnou = [], tooLong = [], over65 = [];
for (const [t, ps] of Object.entries(titles)) for (const p of ps) {
  const title = decodeEnt(t);
  if (!NO_IGNOU.has(p) && !/IGNOU/.test(title)) noIgnou.push(`${p}: ${title}`);
  if (title.length > TITLE_MAX) over65.push(`${title.length} ${p}`);
  if (title.length > (isUnit(p) ? UNIT_TITLE_MAX : TITLE_MAX)) tooLong.push(`${title.length} ${p}: ${title}`);
}
// Inbound hub links (real <a href> in the HTML, scripts and styles stripped).
const hubIn = new Map(pages.filter(isPyq).map(p => [p, 0]));
for (const hub of HUBS) {
  if (!fs.existsSync(path.join(root, hub))) { failures.push(`hub ${hub} missing`); continue; }
  const targets = new Set();
  for (const m of strip(fs.readFileSync(path.join(root, hub), 'utf8')).matchAll(/<a\b[^>]*\bhref\s*=\s*"([^"#]*)/gi)) {
    const v = decodeEnt(m[1]); if (!v || /^[a-z][a-z\d+.-]*:|^\/\//i.test(v)) continue;
    try { let t = decodeURIComponent(new URL(v, 'https://x/' + hub).pathname).slice(1) || 'index.html'; if (t.endsWith('/')) t += 'index.html'; targets.add(t); } catch {}
  }
  for (const t of targets) if (hubIn.has(t)) hubIn.set(t, hubIn.get(t) + 1);
}
const pyqCounts = [...hubIn.values()];
const pyqMin = pyqCounts.length ? Math.min(...pyqCounts) : 0;
const orphanPyq = [...hubIn].filter(([, n]) => n < 1).map(([p]) => p);
// vercel.json host rule.
let vercelRule = false;
try {
  const vercel = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  vercelRule = (vercel.headers || []).some(h => (h.has || []).some(c => c.type === 'host' && /vercel\\?\.app/.test(c.value)) && h.headers.some(x => x.key.toLowerCase() === 'x-robots-tag' && /noindex/i.test(x.value)));
} catch (e) { failures.push(`vercel.json: ${e.message}`); }
console.log(JSON.stringify({ titlesMissingIGNOU: noIgnou.length, titlesOver65: over65.length, titlesOverLimit: tooLong.length, pyqPages: hubIn.size, pyqMinHubInboundLinks: pyqMin, vercelAppNoindex: vercelRule }, null, 1));
if (over65.length) console.log(`Titles over ${TITLE_MAX} characters (unit pages allowed to ${UNIT_TITLE_MAX}): ${over65.length}, ${over65.filter(x => !isUnit(x.split(' ').slice(1).join(' '))).length} of them not unit pages`);
if (noIgnou.length) failures.push(`titles without "IGNOU" (${noIgnou.length}): ${noIgnou.slice(0, 8).join(' | ')}`);
if (tooLong.length) failures.push(`titles over the length limit (${tooLong.length}): ${tooLong.slice(0, 8).join(' | ')}`);
if (!hubIn.size) failures.push('no PYQ pages found');
if (orphanPyq.length) failures.push(`PYQ pages without a hub link (${orphanPyq.length}): ${orphanPyq.join(', ')}`);
if (sm.noindexListed) failures.push(`noindex pages listed in sitemap.xml: ${sm.noindexListed}`);
if (!vercelRule) failures.push('vercel.json has no host-based X-Robots-Tag: noindex rule for *.vercel.app');
if (failures.length) { for (const f of failures) console.error('FAIL', f); process.exitCode = 1; }
else console.log('PASS: IGNOU titles, title lengths, PYQ hub links, .vercel.app noindex');
