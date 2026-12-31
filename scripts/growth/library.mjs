import {planningCases, renderCase} from './planning-cases/render.mjs'
import {readFileSync} from 'node:fs'

const questions = JSON.parse(readFileSync(new URL('./questions.json',import.meta.url), 'utf8'))
const baseArticles = JSON.parse(readFileSync(new URL('./articles.json', import.meta.url), 'utf8'))
const planningArticles = JSON.parse(readFileSync(new URL('./planning-guides.json',import.meta.url), 'utf8'))
const css = readFileSync(new URL('./reading.css', import.meta.url), 'utf8')
const langs = ['nl','en','de']
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const json = value => JSON.stringify(value).replaceAll('<','\\u003c')

function validate(articles,p) {
  if (articles.length !== (p===0?25:8) || articles.filter(a => a.source).length !== 5) throw Error('Unexpected guide or comparison count')
  const seen = new Set()
  for (const a of articles) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug) || seen.has(a.slug)) throw Error('Invalid slug '+a.slug)
    seen.add(a.slug)
    if (a.source && new URL(a.source).protocol !== 'https:') throw Error('Source must use HTTPS')
    for (const lang of langs) {
      const row = a[lang]
      if (!row?.title || !row.description || row.sections.length < 4 || row.steps.length < 3 ||
        row.sections.some(pair => !Array.isArray(pair) || pair.length !== 2 || !pair.every(s => typeof s === 'string' && s.trim())) ||
        row.steps.some(s => typeof s !== 'string' || !s.trim())) throw Error('Missing copy '+a.slug+' '+lang)
    }
  }
}

export function addReading({p,l,root,host,index,defaultLang,name,image,dir,urls,price,demo,write,extra,t,toolLinks=''}) {
  const articles=p===0?[...baseArticles,...planningArticles]:baseArticles
  validate(articles,p)
  const cases=p===0?planningCases:[]
  const catalogue=[...cases,...articles]
  const guide = t('Praktijkgidsen|Practical guides|Praxisleitfäden')
  const comparisons = t('Software vergelijken|Compare software|Softwarevergleich')
  const hub = t(['Kennisbank voor projectplanning|Project planning guides|Wissen zur Projektplanung',
    'Kennisbank voor materieelbeheer|Equipment management guides|Wissen zur Geräteverwaltung',
    'Kennisbank voor lasinspectie|Weld inspection guides|Wissen zur Schweißprüfung'][p])
  const intro = t([
    'Leer projectplanning, Gantt, digitaal planbord en capaciteitsplanning met praktijkgidsen, rekenvoorbeelden en gratis hulpmiddelen voor bouw, techniek en productie.|Learn project planning, Gantt charts, digital planning boards and capacity planning with practical guides, worked examples and free tools for construction, engineering and fabrication.|Lernen Sie Projektplanung, Gantt, digitale Plantafeln und Kapazitätsplanung anhand von Praxisleitfäden, Rechenbeispielen und kostenlosen Werkzeugen für Bau, Technik und Fertigung.',
    'Volg gereedschap van uitgifte tot retour, plan keuringen en vergelijk vijf oplossingen voor de werkplaats en bouwplaats.|Track tools from issue to return, schedule inspections and compare five options for the workshop and construction site.|Verfolgen Sie Werkzeuge von der Ausgabe bis zur Rückgabe, planen Sie Prüfungen und vergleichen Sie fünf Lösungen für Werkstatt und Baustelle.',
    'Volg een las van tekening tot rapport en vergelijk vijf manieren om inspecties, bevindingen en bewijsstukken vast te leggen.|Follow a weld from drawing to report and compare five ways to document inspections, findings and supporting records.|Verfolgen Sie eine Schweißnaht von der Zeichnung bis zum Bericht und vergleichen Sie fünf Möglichkeiten zur Dokumentation von Prüfungen, Befunden und Nachweisen.'
  ][p])
  const prefixes = ['praktijkgids','field-guide','praxiswissen']
  const translated = {
    'dag-en-weekcapaciteit':['dag-en-weekcapaciteit','daily-weekly-capacity','tages-und-wochenkapazitaet'],
    'terugplannen-montagedatum':['terugplannen-montagedatum','backward-scheduling-installation','rueckwaertsplanung-montage'],
    'excel-naar-gedeelde-planning':['excel-naar-gedeelde-planning','excel-to-shared-schedule','von-excel-zum-teamplan'],
    'qr-labels':['qr-labels','qr-labels','qr-etiketten'],
    'huur-of-koop':['huur-of-koop','rent-or-buy','miete-oder-kauf'],
    'keuringskalender':['keuringskalender','inspection-calendar','pruefkalender'],
    'weld-id':['lasnummers','weld-id','nahtnummern'],
    'photo-log':['fotobewijs','photo-log','fotodokumentation'],
    'dossier-index':['lasdossier','weld-dossier','schweissakte']
  }
  const pathFor = (language, article) => {
    const n = langs.indexOf(language)
    const slug = article && (article.localizedSlugs?.[n] || translated[article.slug]?.[n] || article.slug)
    return root(language)+(p===0?'functies/':'')+prefixes[n]+'/'+(slug?slug+'/':'')
  }
  const tool = t(['Balkenplanning maken|Create a Gantt chart|Balkenplan erstellen','Materieellijst maken|Create an equipment list|Geräteliste erstellen','Lasregister maken|Create a weld log|Nahtliste erstellen'][p])
  const prices = t('Tarieven|Pricing|Preise')
  const cost = t('Offertes vergelijken|Compare quotes|Angebote vergleichen')
  const link = (href,label,cls='') => '<a class="'+cls+'" href="'+esc(href)+'">'+esc(label)+'</a>'
  const mainLink = link(pathFor(l),hub)
  const groups = [articles.filter(a=>!a.source),articles.filter(a=>a.source)]
  const featureByTopic = {project:'/functies/projectplanning/',capacity:'/functies/capaciteitsplanning/',steel:'/voor-wie/staalbouwer/',construction:'/voor-wie/aannemer/',production:'/voor-wie/productie-montage/',installation:'/voor-wie/installateur/',engineering:'/voor-wie/engineering/'}
  const list = (items) => '<div class="guide-list">'+items.map(a=>'<a href="'+pathFor(l,a)+'"><strong>'+esc(a[l].title)+'</strong><span>'+esc(a[l].description)+'</span></a>').join('')+'</div>'
  const {items,sample:[caption,example,hint]}=questions[l]
  const rows=example.split('\n').map(line=>line.split(';'))
  if(rows.length!==4 || rows.some(r=>r.length!==rows[0].length || r.some(v=>/^[=+@-]/.test(v)))) throw Error('Invalid example '+l)
  const filename=dir+['capacity','equipment','weld-index'][p]+'-'+l+'.csv'
  const csv=rows.map(r=>r.map(v=>'"'+v.replaceAll('"','""')+'"').join(l==='en'?',':';')).join('\r\n')
  write(filename,'\uFEFF'+csv+'\r\n')
  const download='<section id="example"><small>'+t('Fictief praktijkvoorbeeld|Fictional example|Fiktives Beispiel')+'</small><h2>'+esc(caption)+'</h2><p>'+esc(hint)+'</p><div class="links"><a class="cta" href="'+filename+'" download>'+t('Voorbeeld downloaden|Download example|Beispiel herunterladen')+' (CSV)</a></div></section>'
  const help='<section id="questions"><h2>'+t('Veelgestelde praktijkvragen|Practical questions|Fragen aus der Praxis')+'</h2>'+items.map(([q,answer,label,href])=>
    '<details><summary>'+esc(q)+'</summary><p>'+esc(answer)+'</p>'+link(href,label)+'</details>').join('')+'</section>'
  const highlights = cases.length ? '<section id="cases"><h2>'+t('Uitgewerkte planningen met download|Worked schedules with downloads|Planungsbeispiele zum Herunterladen')+'</h2>'+list(cases)+'</section>' : ''
  const directory = groups.map((items,j)=>'<section id="'+(j?'compare':'guides')+'"><h2>'+(j?comparisons:guide)+'</h2>'+list(items)+'</section>').join('')
  const imageLabel = t(['Gantt-weergave|Gantt view|Gantt-Ansicht','Materieeloverzicht|Equipment overview|Geräteübersicht','Projectoverzicht|Projects view|Projektübersicht'][p])
  const actions = '<div class="links">'+link(urls(l,0),tool,'cta')+link(urls(l,1)+'#cost0',cost)+link(demo,'Demo')+link(price,prices)+'</div>'
  const absolute = (language,a) => host+pathFor(language,a)
  write(dir+'reading.css',css)
  for(const a of [null,...catalogue]){
    const page = a?.[l]
    const title = page?.title || hub
    const description = page?.description || intro
    const canonical = absolute(l,a)
    const category = a?.source ? comparisons : guide
    const headings = page?.sections?.map(([heading],i)=>link('#s'+i,heading)).join('') || ''
    const crumb = [ [name,host+root(l)], [hub,absolute(l)] ]
    if(a)crumb.push([title,canonical])
    const schema = {
      '@context':'https://schema.org','@graph':[
        {'@type':'BreadcrumbList',itemListElement:crumb.map(([n,u],i)=>({'@type':'ListItem',position:i+1,name:n,item:u}))},
        {'@type':a?'Article':'CollectionPage',name:title,headline:title,description,url:canonical,inLanguage:l,
          mainEntityOfPage:canonical,image:host+image,author:{'@type':'Organization',name,url:host+root(l)},
          ...(a?.source?{citation:a.source}:{}),
          ...(!a?{hasPart:catalogue.map(item=>({'@type':'Article',url:absolute(l,item),name:item[l].title}))}:{})}
      ]
    }
    const alternates=[...langs,'x-default'].map(lang=>'<link rel="alternate" hreflang="'+lang+'" href="'+absolute(lang==='x-default'?defaultLang:lang,a)+'">').join('\n')
    let body
    if(a?.caseId){
      body=renderCase({a,page,esc,l,t,dir,write,demo,price,home:root(l),mainLink,related:list(cases.filter(item=>item!==a))})
    } else if(a){
      const sections = page.sections.map(([h,text],i)=>'<section id="s'+i+'"><h2>'+esc(h)+'</h2>'+text.split(/\n+/).map(v=>'<p>'+esc(v)+'</p>').join('')+'</section>').join('')
      const steps = page.steps.map(step=>'<li>'+esc(step)+'</li>').join('')
      const source = a.source ? '<p class="reference">'+t('Bron van de leverancier|Vendor source|Quelle des Anbieters')+' · '+link(a.source,new URL(a.source).hostname.replace(/^www\./,''))+'</p>' : ''
      const caution = p===2?'<p>'+t('Ter ondersteuning van de administratie. Volg voor keuring en vrijgave het goedgekeurde projectplan.|For record keeping. Follow the approved project plan for inspections and release.|Zur Dokumentation. Für Prüfung und Freigabe gilt der genehmigte Projektplan.')+'</p>':''
      const next = groups[a.source?1:0].filter(item=>item!==a)
      const sameTopic=next.filter(item=>a.topic && item.topic===a.topic)
      const related = [sameTopic[0] || next[articles.indexOf(a)%next.length],groups[a.source?0:1][articles.indexOf(a)%groups[a.source?0:1].length]]
      const feature = p===0 && a.topic && featureByTopic[a.topic] ? '<p>'+link(root(l)+featureByTopic[a.topic].slice(1),t('Bekijk hoe CWS Planning dit ondersteunt|See how CWS Planning supports this work|So unterstützt CWS Planning diese Arbeit'))+'</p>' : ''
      body = `<div class="reading-grid"><article><small>${category}</small><h1>${esc(title)}</h1><p class="lead">${esc(description)}</p>
      ${sections}
      <section id="steps"><h2>${t('Zelf proberen|Try it yourself|Selbst ausprobieren')}</h2><ol>${steps}</ol>${caution}${source}${feature}${actions}</section></article>
      <aside><h2>${t('In dit artikel|In this article|In diesem Beitrag')}</h2>${headings}
      <a href="#steps">${t('Stappenplan|Steps|Schritte')}</a>
      <a href="${demo}"><img width="720" height="405" loading="lazy" decoding="async" src="${image}" alt="${esc(imageLabel)}">Demo →</a></aside></div>
      <section><h2>${t('Verder lezen|Related guides|Weiterlesen')}</h2>${list(related)}</section>`
    } else {
      body = `<div class="hero"><div><small>${name}</small><h1>${hub}</h1><p class="lead">${intro}</p>${actions}</div>
      <img width="720" height="405" decoding="async" src="${image}" alt="${esc(imageLabel)}"></div>${highlights}${toolLinks}${directory}${download}${help}`
    }
    const html = `<!doctype html>
<html lang="${l}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | ${name}</title><meta name="description" content="${esc(description)}">
<meta name="robots" content="${index?'index,follow,max-image-preview:large':'noindex,follow'}">
<link rel="canonical" href="${canonical}">
${alternates}
<meta property="og:url" content="${canonical}"><meta property="og:type" content="${a?'article':'website'}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${host+image}"><meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="${dir}style.css?v=20261215-seo-r01"><link rel="stylesheet" href="${dir}reading.css?v=20261215-seo-r01">
${a?.caseId?'<link rel="stylesheet" href="'+dir+'cases.css?v=20261231"><script src="'+dir+'cases.js?v=20261231" defer></script>':''}
<script type="application/ld+json">${json(schema)}</script></head>
<body class="reading" data-file="${['gantt','equipment','weld'][p]}">
<header><nav>${link(root(l),name)}${mainLink}${langs.map(v=>'<a lang="'+v+'" href="'+pathFor(v,a)+'"'+(l===v?' aria-current="page"':'')+'>'+v.toUpperCase()+'</a>').join('')}</nav></header>
<main>${body}</main>
<footer><div class="links">${link(root(l),name)}${mainLink}${link(urls(l,0),tool)}${link(urls(l,1),comparisons)}${link(price,prices)}</div></footer>
</body></html>`
    write(pathFor(l,a)+'index.html',html)
    if(index)extra.push({loc:canonical,...(a?.caseId?{lastmod:'2026-12-31'}:{}),alternates:Object.fromEntries([...langs,'x-default'].map(lang=>[lang,absolute(lang==='x-default'?defaultLang:lang,a)]))})
  }
  return {hub,url:pathFor(l),listing:k=>'<section class="reading"><h2>'+mainLink+'</h2><ul>'+groups[k].slice(0,6).map(a=>'<li>'+link(pathFor(l,a),a[l].title)+'</li>').join('')+'</ul></section>'}
}
