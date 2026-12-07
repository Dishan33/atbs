// Static SEO audit over dist: titles, descriptions, canonicals, dups, JSON-LD, sitemap coverage, lang, img alt, disclaimer.
import fs from 'fs'; import path from 'path';
const root = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const ORIGIN = (JSON.parse(fs.readFileSync(new URL('../data/programmes.json', import.meta.url), 'utf8')).site?.canonicalOrigin || 'https://igknow.com').replace(/\/+$/, '') + '/';
const pages=[]; (function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f); if(fs.statSync(p).isDirectory()) walk(p); else if(f.endsWith('.html') && !/ \d\.html$/.test(f)) pages.push(path.relative(root,p));}})(root);
const strip = h => h.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
const crossCanon=new Set();
const res={pages:pages.length,noTitle:[],noDesc:[],noCanon:[],badCanon:[],noLang:[],imgNoAlt:[],noDisclaimer:[],ldErr:[],noOg:[]}; const titles={},descs={};
let ldCount=0; const ldTypes={};
for(const p of pages){
  const h=fs.readFileSync(path.join(root,p),'utf8'); const head=(h.match(/<head\b[\s\S]*?<\/head>/i)||[''])[0];
  const t=(head.match(/<title>([\s\S]*?)<\/title>/i)||[])[1]?.trim(); if(!t) res.noTitle.push(p); else (titles[t]=titles[t]||[]).push(p);
  const d=(head.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i)||[])[1]?.trim(); if(!d) res.noDesc.push(p); else (descs[d]=descs[d]||[]).push(p);
  const c=(head.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)||[])[1];
  const expect=ORIGIN+(p==='index.html'?'':p.replace(/(^|\/)index\.html$/,'$1').split('/').map(encodeURIComponent).join('/'));
  if(!c) res.noCanon.push(p); else if(c!==expect && p!=='404.html'){ const tgt=decodeURIComponent(c.replace(ORIGIN,''))||'index.html'; if(fs.existsSync(path.join(root,tgt))) crossCanon.add(p); else res.badCanon.push(p+' -> '+c);}
  if(!/og:title/.test(head)||!/twitter:card/.test(head)) res.noOg.push(p);
  if(!/<html\b[^>]*\blang=["']en/i.test(h)) res.noLang.push(p);
  for(const m of strip(h).matchAll(/<img\b[^>]*>/gi)) if(!/\balt\s*=/.test(m[0])) {res.imgNoAlt.push(p);break;}
  if(!/Not affiliated with (?:or endorsed by )?IGNOU/i.test(strip(h))) res.noDisclaimer.push(p);
  for(const m of h.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){ try{const j=JSON.parse(m[1]); ldCount++; for(const x of [].concat(j['@graph']||j)) ldTypes[x['@type']]=(ldTypes[x['@type']]||0)+1;}catch(e){res.ldErr.push(p+': '+e.message);} }
}
const dupT=Object.entries(titles).filter(([k,v])=>v.length>1), dupD=Object.entries(descs).filter(([k,v])=>v.length>1);
let sm={}; try{const s=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8'); const locs=[...s.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]); const set=new Set(locs);
 const missing=pages.filter(p=>p!=='404.html'&&!crossCanon.has(p)).filter(p=>!set.has(ORIGIN+(p==='index.html'?'':p.replace(/(^|\/)index\.html$/,'$1').split('/').map(encodeURIComponent).join('/'))));
 sm={urls:locs.length,missing:missing.length,missingList:missing.slice(0,10)};}catch(e){sm={error:e.message};}
let robots=''; try{robots=fs.readFileSync(path.join(root,'robots.txt'),'utf8');}catch{}
console.log(JSON.stringify({pages:res.pages, crossCanonical:crossCanon.size, missingTitle:res.noTitle.length, missingDesc:res.noDesc.length, missingCanonical:res.noCanon.length, wrongCanonical:res.badCanon.length, missingOgTwitter:res.noOg.length, dupTitles:dupT.length, dupDescs:dupD.length, noLang:res.noLang.length, imgNoAlt:res.imgNoAlt.length, noDisclaimer:res.noDisclaimer.length, jsonLdBlocks:ldCount, jsonLdTypes:ldTypes, jsonLdErrors:res.ldErr.length, sitemap:sm, robots},null,1));
const show=(n,a)=>a.length&&console.log(n, a.slice(0,8));
show('noTitle',res.noTitle);show('noDesc',res.noDesc);show('noCanon',res.noCanon);show('badCanon',res.badCanon);show('noLang',res.noLang);show('imgNoAlt',res.imgNoAlt);show('noDisclaimer',res.noDisclaimer);show('ldErr',res.ldErr);
dupT.slice(0,8).forEach(([k,v])=>console.log('DUP TITLE',k,v)); dupD.slice(0,8).forEach(([k,v])=>console.log('DUP DESC',k.slice(0,60),v));
