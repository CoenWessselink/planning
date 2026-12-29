import {EXAMPLE_ASSET_VERSION} from '../../website/example-project.mjs'
import {addCollaboration} from './collaboration.mjs'
import {addPlanningTools} from './planning-tools.mjs'
import {addReading} from './library.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {content} from './content.mjs'
const src=import.meta.dirname,read=f=>fs.readFileSync(f,'utf8'),sources=JSON.parse(read(path.join(src,'sources.json')))
export function growth(out,p){
const videoVersion=p===0?'?v='+JSON.parse(read(path.join(src,'../../website/product-video.json'))).cacheVersion:''
const names=['CWS Planning','CWS Materiaal','WeldInspect Pro'],hosts=['https://www.cws-planning.com','https://www.cws-material.nl','https://weldinspectpro.com'],name=names[p],host=hosts[p],langs=['nl','en','de'],root=l=>l===(p===2?'en':'nl')?'/':'/'+l+'/',dir='/assets/cws-growth/',abs=url=>path.join(out,url),write=(url,s)=>{fs.mkdirSync(path.dirname(abs(url)),{recursive:true});fs.writeFileSync(abs(url),s)}
const map=read(abs('sitemap.xml')),index=map.includes('<loc>'+host+'/</loc>'),extra=[],defaultLang=p===2?'en':'nl'
for(let f of ['tools.js','style.css','zip.js','LICENSE.txt',...(p===1?['qr.js']:[])])write(dir+f,read(path.join(src,f)))
const urls=(l,k)=>root(l)+(p===0?'functies/':'')+[
['balkenplanning-capaciteit','gantt-capacity','balkenplan-kapazitaet'],
['materieellijst-qr','equipment-register-qr','geraeteliste-qr'],
['lasregister-checklist','weld-log-checklist','nahtliste-checkliste']][p][langs.indexOf(l)]+(k?['-vergelijken','-compare','-vergleich'][langs.indexOf(l)]:'')+'/'
const useCases=[
'Capaciteit op basis van resterende uren|Capacity by remaining hours|Kapazität nach Reststunden',
'Projecttijdlijn en afhankelijkheden in Planner Premium|Timeline and dependencies in Planner Premium|Zeitachse und Abhängigkeiten in Planner Premium',
'Gantt-weergave voor teamtaken|Gantt view for team tasks|Gantt-Ansicht für Teamaufgaben',
'Planning van medewerkers en projecten|Team and project scheduling|Team- und Projektplanung',
'Balken met een gestapelde grafiek|Stacked bar chart|Gestapeltes Balkendiagramm',
'Onderhoudschecklists voor machines|Machine maintenance checklists|Wartungslisten für Maschinen',
'Beheer van gereedschap en materieel|Tool and equipment tracking|Werkzeug- und Geräteverwaltung',
'Beschikbaarheid van verhuurmaterieel|Rental equipment availability|Verfügbarkeit von Mietmaterial',
'Mobiel reserveren van apparatuur|Mobile equipment reservations|Mobile Gerätereservierung',
'Zelf ingerichte voorraadlijst|Custom inventory sheet|Eigene Bestandsliste',
'Kwaliteitsbeheer voor laswerk|Welding quality management|Schweißqualitätsmanagement',
'Gegevens van lasapparatuur|Welding machine data|Schweißgerätedaten',
'Lasbeheer en traceerbaarheid|Weld management and traceability|Schweißmanagement und Rückverfolgung',
'Productiviteit van lasapparatuur|Welding equipment productivity|Produktivität der Schweißgeräte',
'Zelf ingericht lasregister|Custom weld register|Eigene Nahtliste']
for(let [i,l] of langs.entries()){
 const t=s=>s.split('|')[i],home=root(l),demo=home+['demo/','demos/','demo'][p],price=home+['tarieven/',t('tarieven/|pricing/|preise/'),t('prijzen|pricing|pricing')][p],suffix=l==='nl'?'':'-'+l
 const image=['/assets/website/planning-gantt-'+l+'.webp'+EXAMPLE_ASSET_VERSION,'/assets/product-overview'+suffix+'.webp','/assets/images/screenshots/r01-projects-demo.png'][p],video=['/assets/website/product-demo.mp4'+videoVersion,'/assets/videos/cws-materiaal-tour'+suffix+'.mp4','/assets/product-demo.mp4'][p]
 const guideRoot = v=>root(v)+'functies/'+['praktijkgids','field-guide','praxiswissen'][langs.indexOf(v)]+'/'
 const newTools = p===0?addPlanningTools({l,root,host,index,defaultLang,name,image,dir,price,demo,write,extra,t,readingURL:guideRoot(l),guideURL:(v,slug)=>guideRoot(v)+slug+'/'}):null
 const collaboration=p===0?addCollaboration({l,root,host,index,defaultLang,name,image,dir,price,demo,write,extra,t,readingURL:guideRoot(l),comparisonURL:urls(l,1)}):null
 const reading = addReading({p,l,root,host,index,defaultLang,name,image,dir,urls,price,demo,write,extra,t,toolLinks:(newTools?.list||'')+(collaboration?.list||'')})
 const label=t(['Gratis balkenplanning en capaciteitsberekening|Free Gantt chart and capacity calculator|Kostenloser Balkenplan und Kapazitätsrechner','Gratis materieellijst, QR-code en keuringskalender|Free equipment register, QR code and inspection calendar|Kostenlose Geräteliste, QR-Code und Prüfkalender','Gratis lasregister en dossierchecklists|Free weld log and dossier checklists|Kostenlose Nahtliste und Dokumentenchecklisten'][p])
 const intro=t(['Maak een Gantt-planning voor productie en montage, controleer de personeelsuren en download de taken in Excel.|Schedule fabrication and assembly, check staffing hours and download the tasks in Excel.|Fertigung und Montage planen, Personalstunden prüfen und Aufgaben als Excel-Datei herunterladen.','Plan de inzet van gereedschap, maak QR-labels en vergelijk de kosten van huren en kopen voor je bouwproject.|Plan tool use, create QR labels and compare rental and purchase costs for a construction project.|Werkzeuge planen, QR-Etiketten erstellen und Miet- und Kaufkosten für Bauprojekte vergleichen.','Leg een lasinspectie vast en orden de bewijsstukken voor EN 1090 en ISO 3834 in een Excel-dossier.|Log an inspection and organise EN 1090 and ISO 3834 records in an Excel workbook.|Schweißprüfung dokumentieren und Nachweise zu EN 1090 und ISO 3834 in Excel ordnen.'][p])
 const compare=t(['Planningssoftware vergelijken|Compare planning software|Planungssoftware vergleichen','Materieelbeheer vergelijken|Compare equipment software|Geräteverwaltung vergleichen','Lasinspectiesoftware vergelijken|Compare weld inspection software|Schweißprüfsoftware vergleichen'][p])
 const test=t(['Schuif de montage twee werkdagen op. Controleer of de ploeg ook bij het volgende project beschikbaar is.|Delay installation by two working days. Check whether the crew is available for the next project.|Montage um zwei Arbeitstage verschieben. Ist das Team für das nächste Projekt verfügbar?','Reserveer dezelfde boor voor twee projecten en controleer bij retour wie de volgende gebruiker is.|Reserve one drill for two jobs and check the next user on return.|Einen Bohrer für zwei Projekte reservieren. Wer erhält ihn nach der Rückgabe?','Zoek vanuit lasnummer W-014 het inspectierapport en de opvolging van een open bevinding.|Use weld ID W-014 to find its inspection report and follow-up for an open finding.|Über Naht W-014 den Prüfbericht und die Bearbeitung eines offenen Befunds suchen.'][p])
 const choices=sources.slice(p*5,p*5+5),short=choices.map(r=>r[0]).join(', '),desc=t('Vergelijk de aanpak van |Compare the workflows of |Arbeitsweisen vergleichen mit ')+name+', '+short+'.'
 const links='<div class="links"><a class="cta" href="'+demo+'">'+t('Bekijk de demo|View demo|Demo ansehen')+'</a><a href="'+price+'">'+t('Actuele tarieven|Current pricing|Aktuelle Preise')+'</a></div>'
 const cost='<section><h2>'+t('Kosten in het eerste jaar|First-year cost|Kosten im ersten Jahr')+'</h2><p>'+t('Vul per offerte het maandbedrag voor het hele team en de eenmalige kosten in, exclusief btw. Deel een jaarbedrag eerst door twaalf. Lege velden blijven onbekend.|Enter the monthly team total and one-time fees from each quote, excluding VAT. Divide annual fees by twelve first. Blank amounts remain unknown.|Monatliche Teamkosten und einmalige Kosten je Angebot ohne MwSt. eintragen. Jahresbeträge vorher durch zwölf teilen. Leere Felder bleiben unbekannt.')+'</p>'+[name,...choices.map(a=>a[0])].map((n,j)=>'<h3>'+n+'</h3><form id="cost'+j+'"><label>'+t('Per maand €|Per month €|Monatlich €')+'<input type="number" step="any" min="0" required></label><label>'+t('Eenmalig €|One-time €|Einmalig €')+'<input type="number" min="0" step="any" required></label><output aria-live="polite">—</output></form>').join('')+'</section>'
 const guide=t(['Een afhankelijkheid legt de volgorde van taken vast. Een capaciteitscontrole kijkt ook of de benodigde mensen beschikbaar zijn. Controleer bij een verschuiving beide afzonderlijk. De gratis balken hierboven werken onafhankelijk.|A dependency defines task order. Capacity checks whether the people required are available. Review both after a delay. The free bars above move independently.|Eine Abhängigkeit bestimmt die Reihenfolge. Die Kapazitätsprüfung zeigt, ob die benötigten Personen verfügbar sind. Nach Verschiebungen beides prüfen. Die kostenlosen Balken sind unabhängig.','Een reservering beschrijft de geplande inzet. Een uitgifte registreert de feitelijke overdracht. Neem bij retour de code van het label over en noteer eventuele schade apart van de keuringsdatum.|A reservation plans use. Check-out records actual handover. On return, copy the label code and record any damage separately from the inspection date.|Eine Reservierung plant den Einsatz. Die Ausgabe dokumentiert die Übergabe. Bei der Rückgabe den Etikettencode übernehmen und Schäden getrennt vom Prüftermin erfassen.','Een las-ID identificeert de verbinding. Een rapportnummer verwijst naar de inspectie. Geef een herinspectie een eigen rapportverwijzing en behoud de las-ID zodat beide bevindingen terug te vinden zijn.|A weld ID identifies the joint. A report number identifies the inspection. Give a reinspection its own report reference and keep the weld ID so both findings can be retrieved.|Die Naht-ID kennzeichnet die Verbindung. Die Berichtsnummer verweist auf die Prüfung. Für Nachprüfungen eine eigene Berichtsnummer vergeben und die Naht-ID beibehalten.'][p])
 const table='<section><h2>'+t('Praktijkproef|Practical test|Praxistest')+'</h2><p>'+test+'</p><p>'+t('Gebruik dezelfde opdracht in elk pakket. Noteer de tijd, het aantal handelingen en of je collega het resultaat kan terugvinden.|Run the same task in each product. Record time, number of steps and whether a colleague can find the result.|Gleiche Aufgabe in jedem Produkt durchführen. Zeit, Schritte und Auffindbarkeit für Kollegen festhalten.')+'</p><table class="compare"><thead><tr><th>'+t('Pakket en bron|Product and source|Produkt und Quelle')+'</th><th>'+t('Aandachtspunt|Focus|Schwerpunkt')+'</th></tr></thead><tbody><tr><td><a href="'+demo+'">'+name+'</a></td><td>'+intro+'</td></tr>'+choices.map(([n,u],j)=>'<tr><td><a href="'+u+'">'+n+' ↗</a></td><td>'+t(useCases[5*p+j])+'</td></tr>').join('')+'</tbody></table><p>'+t('Vergelijk voor hetzelfde aantal gebruikers de licenties, inrichting, opleiding en exportkosten. Vraag elk tarief inclusief de benodigde modules op. De koppelingen verwijzen naar de aanbieders.|Compare licences, setup, training and export costs for equal user counts. Request prices including required modules. Links lead to suppliers.|Lizenzen, Einrichtung, Schulung und Export bei gleicher Nutzerzahl vergleichen. Preise inklusive benötigter Module erfragen. Links führen zu den Anbietern.')+'</p>'+links+'</section>'
 for(let k of [0,1]){
 const url=urls(l,k),title=k?compare:label,summary=k?desc:intro,canonical=host+url
 const schema={'@context':'https://schema.org','@type':k?'Article':'WebApplication',name:title,headline:title,url:canonical,inLanguage:l,description:summary,image:host+image,...(k?{}:{applicationCategory:'BusinessApplication',operatingSystem:'Web',offers:{'@type':'Offer',price:'0',priceCurrency:'EUR',url:canonical}})}
 let html='<!doctype html><html lang="'+l+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+' | '+name+'</title><meta name="description" content="'+summary+'"><meta name="robots" content="'+(index?'index,follow,max-image-preview:large':'noindex,follow')+'"><link rel="canonical" href="'+canonical+'">'+[...langs,'x-default'].map(a=>'<link rel="alternate" hreflang="'+a+'" href="'+host+urls(a==='x-default'?defaultLang:a,k)+'">').join('')+'<meta property="og:image" content="'+host+image+'"><meta property="og:title" content="'+title+'"><meta property="og:url" content="'+canonical+'"><meta property="og:description" content="'+summary+'"><link rel="stylesheet" href="'+dir+'style.css?v=20261215-seo-r01"><script type="application/ld+json">'+JSON.stringify(schema)+'</script>'+(k?'<script defer src="'+dir+'tools.js?v=20261215-seo-r01"></script>':['zip',...(p===1?['qr']:[]),'tools'].map(n=>'<script defer src="'+dir+n+'.js?v=20261215-seo-r01"></script>').join(''))+'</head><body data-file="'+['gantt','equipment','weld'][p]+'"><header><nav><a href="'+home+'">'+name+'</a><a href="'+urls(l,1-k)+'">'+(k?label:compare)+'</a>'+langs.map(a=>'<a lang="'+a+'" href="'+urls(a,k)+'">'+a.toUpperCase()+'</a>').join('')+'</nav></header><main><div class="hero"><div><small>'+name.toUpperCase()+'</small><h1>'+title+'</h1><p>'+summary+'</p>'+links+'</div><video controls playsinline preload="none" poster="'+image+'" src="'+video+'" aria-label="'+name+' demo"></video></div>'+(k?table+cost:'<p>'+t('Zonder account. Je invoer blijft in dit tabblad. Download vóór het sluiten.|No account needed. Entries stay in this tab. Download before closing.|Ohne Konto. Eingaben bleiben in diesem Tab. Vor dem Schließen herunterladen.')+'</p>'+content(p,t))+'<section><h2>'+t('Praktische uitleg|Field guide|Praxishilfe')+'</h2><p>'+guide+'</p><h3>'+t('Verder lezen|Explore|Mehr erfahren')+'</h3><a href="'+urls(l,1-k)+'">'+(k?label:compare)+'</a><details><summary>'+t('Hoe test ik dit met mijn team?|How do I test this with my team?|Wie teste ich das im Team?')+'</summary><p>'+test+'</p></details>'+links+'</section></main><footer><div class="links">'+names.map((n,j)=>'<a href="'+hosts[j]+(l===(j===2?'en':'nl')?'/':'/'+l+'/')+'">'+n+'</a>').join('')+'</div></footer></body></html>'
 html=html.replace('</main>',(newTools?.list||'')+(collaboration?.list||'')+reading.listing(k)+'</main>')
 if(k&&collaboration)html=html.replace('<main>','<main><p><a class="cta" href="'+collaboration.links[0].url+'">'+t('Open de Top 10 softwarevergelijking|Open the Top 10 software comparison|Top 10 Softwarevergleich öffnen')+'</a></p>')
 write(url+'index.html',html)
 if(index)extra.push({loc:canonical,alternates:Object.fromEntries([...langs,'x-default'].map(a=>[a,host+urls(a==='x-default'?defaultLang:a,k)]))})
 if(!fs.existsSync(abs(url+'index.html'))||JSON.parse(html.match(/application\/ld\+json\x22>([^<]+)/)[1]).url!==canonical)throw Error('Schema '+url)
 if(/undefined|NaN/.test(html)||!html.includes('<h1>')||!html.includes('hreflang="x-default"'))throw Error(url)
 for(let [,link] of html.matchAll(/(?:src|poster|href)="(\/[^"]*)"/g))if(!link.includes(urls(l,1-k))&&!langs.some(a=>link===urls(a,k))&&!fs.existsSync(abs(link.split(/[?#]/)[0]))&&!fs.existsSync(abs(link.split(/[?#]/)[0]+'.html')))throw Error('Missing '+link)
 }
 const file=home+'index.html',original=read(abs(file)),block='<aside data-cws-growth="1" style="padding:24px 5%;background:#102b42;color:white;text-align:center"><a style="color:white;font-weight:700" href="'+urls(l,0)+'">'+label+' →</a> &nbsp; · &nbsp; <a style="color:white" href="'+urls(l,1)+'">'+compare+'</a> &nbsp; · &nbsp; <a style="color:white" href="'+reading.url+'">'+reading.hub+'</a></aside>'
 if(!original.includes('</main>'))throw Error(file)
 if(p!==0)write(file,original.replace('</main>','</main>'+block))
 else {
 const headline=t('Kennisbank en gratis planningstools|Guides and free planning tools|Wissen und kostenlose Planungstools')
 const copy=t('Maak zelf een planning, bereken capaciteit of download een Excel-sjabloon. Leer met twintig praktijkgidsen hoe je projecten, medewerkers en afdelingen op elkaar afstemt.|Build a schedule, calculate capacity or download an Excel template. Explore twenty practical guides on coordinating projects, staff and departments.|Einen Plan erstellen, Kapazität berechnen oder eine Excel-Vorlage herunterladen. Zwanzig Praxisleitfäden zeigen, wie Projekte, Personal und Abteilungen abgestimmt werden.')
 const links=[{url:reading.url,title:reading.hub},...newTools.pages,{url:urls(l,1),title:compare}]
 const focusGuides = [
  [['projectplanning-software-kiezen','Projectplanningsoftware kiezen'],['capaciteitsplanning-berekenen','Capaciteitsplanning berekenen'],['weekplanning-maken','Een weekplanning maken']],
  [['construction-scheduling-contractor','Construction scheduling for contractors'],['backward-scheduling-installation','Backward scheduling for installation'],['estimate-planning-hours','Estimate planning hours']],
  [['projektplanungssoftware-auswaehlen','Projektplanungssoftware auswählen'],['kapazitaetsplanung-berechnen','Kapazitätsplanung berechnen'],['wochenplanung-erstellen','Wochenplanung erstellen']]
 ][i].map(([slug,title])=>({url:guideRoot(l)+slug+'/',title}))
 for(const item of focusGuides){if(!fs.existsSync(abs(item.url+'index.html')))throw Error('Missing focus guide '+item.url)}
 const resources=(focus=false)=>'<section data-cws-growth="1" class="section"><div class="container"><h2>'+headline+'</h2><p>'+copy+'</p><div style="display:flex;flex-wrap:wrap;gap:12px 24px">'+(focus?[...links,...focusGuides]:links).map(a=>'<a class="text-link" href="'+a.url+'">'+a.title+'</a>').join('')+'</div></div></section>'
 const featurePaths=['','functies/','functies/projectplanning/','functies/capaciteitsplanning/','voor-wie/','voor-wie/staalbouwer/','voor-wie/aannemer/','voor-wie/productie-montage/','voor-wie/installateur/','voor-wie/machinebouwer/','voor-wie/engineering/']
 const shareHeadline=t('Samen plannen met andere bedrijven|Schedule work with other companies|Mit anderen Unternehmen planen')
 const shareLinks='<section data-cws-sharing="1" class="section tight"><div class="container"><h2>'+shareHeadline+'</h2><p>'+t('Deel taken met een onderaannemer en zie welke data nog openstaan. Gasten kunnen gratis akkoord geven of een tegenvoorstel doen. Voor overname in hun eigen planning hebben ze een abonnement nodig.|Share tasks with subcontractors and see which dates still need an answer. Guests can accept or suggest new dates for free. They need a subscription to import tasks into their own schedule.|Teilen Sie Vorgänge mit Nachunternehmen und prüfen Sie offene Termine. Gäste können kostenlos zusagen oder Gegenvorschläge machen. Für die Übernahme in den eigenen Plan brauchen sie ein Abo.')+'</p><div style="display:flex;flex-wrap:wrap;gap:12px 24px">'+collaboration.links.map((a,j)=>'<a class="'+(j===1?'button':'text-link')+'" href="'+a.url+'">'+a.title+'</a>').join('')+'</div></div></section>'
 const nav='<a class="cws-seo-nav" href="'+collaboration.links[0].url+'">'+t('Vergelijken|Compare|Vergleich')+'</a><a class="cws-seo-nav" href="'+collaboration.links[1].url+'">'+t('Planning delen|Share schedule|Planung teilen')+'</a>'
 // Keep five main destinations in the header. Discovery links live alongside
 // pricing and demos in the footer, also on generated guides.
 for(const suffix of featurePaths){
  const route=home+suffix+'index.html'
  let page=read(abs(route))
  if(!page.includes('</main>'))throw Error(route)
  const anchor='<a href="'+home+'tarieven/"'
  page=page.replace(/<footer\b[\s\S]*?<\/footer>/,footer=>{
   if(!footer.includes(anchor))throw Error('Missing footer pricing link '+route)
   return footer.replace(anchor,nav+anchor)
  })
  if(suffix==='')page=page.replace('</section>','</section>'+shareLinks);else page=page.replace('</main>',shareLinks+'</main>')
  write(route,page.replace('</main>',resources(suffix===''||suffix==='functies/')+'</main>'))
 }
 }
}
if(index){
 for(let f of ['sitemap.xml',...(p===2?['sitemap-nl.xml']:[])]){
 let s=read(abs(f));if(!s.includes('</urlset>'))throw Error(f)
 let list=extra.filter(u=>f==='sitemap.xml'||u.loc.startsWith(host+'/nl/'))
 write(f,s.replace('</urlset>',list.map(u=>'<url><loc>'+u.loc+'</loc>'+(u.lastmod?'<lastmod>'+u.lastmod+'</lastmod>':'')+Object.entries(u.alternates).map(([v,href])=>'<xhtml:link rel="alternate" hreflang="'+v+'" href="'+href+'"/>').join('')+'</url>').join('\n')+'\n</urlset>'))
 }
 if(extra.length!==(p===0?111:33)||!read(abs('robots.txt')).includes(host+'/sitemap.xml'))throw Error('Discovery failed: '+name)
}
if(index){let urls=[...fs.readFileSync(out+'/sitemap.xml','utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]),issues=[],titles=new Set()
for(let url of urls){
 if(new URL(url).origin!==host)issues.push("host "+url);let file=path.join(out,new URL(url).pathname),f=[path.join(file,'index.html'),file+'.html'].find(f=>fs.existsSync(f))
 if(!f){issues.push('missing '+url);continue}
 let s=fs.readFileSync(f,'utf8'),title=s.match(/<title[^>]*>([^<]*)/i)?.[1],canonical=s.match(/<link[^>]*rel="canonical"[^>]*>/i)?.[0]
 if(!title||titles.has(title))issues.push('title '+url);titles.add(title)
 if(!canonical?.includes('"'+url+'"'))issues.push('canonical '+url+' '+canonical)
 if(!/<meta[^>]*name="description"[^>]+>/i.test(s)||/<meta[^>]*name="robots"[^>]+noindex/i.test(s))issues.push('robots/description '+url)
 if((s.match(/<h1\b/gi)||[]).length!==1)issues.push('h1 '+url)
}
if(p===0){for(const x of extra){const file=path.join(out,new URL(x.loc).pathname,'index.html'),page=read(file);for(const [v,href] of Object.entries(x.alternates)){if(!page.includes('hreflang="'+v+'" href="'+href+'"'))issues.push('alternate '+x.loc+' '+v);if(!urls.includes(href))issues.push('missing alternate '+href)}}}
if(!urls.length||new Set(urls).size!==urls.length||issues.length)throw Error('Sitemap audit '+JSON.stringify(issues.slice(0,8)))
console.log('SEO validated: '+urls.length+' unique pages, titles, canonical URLs, H1 and description')
}
console.log(name+' growth: '+(p===0?111:33)+' pages; sitemap additions '+extra.length)
}
