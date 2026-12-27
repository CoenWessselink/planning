(()=>{
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],lang=document.documentElement.lang,i=['nl','en','de'].indexOf(lang),t=s=>s.split('|')[i],num=n=>n.toLocaleString(lang,{maximumFractionDigits:2}),day=86400000,el=(tag,s)=>{let a=document.createElement(tag);a.textContent=s;return a}
function save(file,blob){let a=el('a','');a.href=URL.createObjectURL(blob);a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
function excel(file,rows,numericColumns=[]){
 const xml=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const base='http://schemas.openxmlformats.org/',ns=base+'spreadsheetml/2006/main',rel=base+'officeDocument/2006/relationships',type='application/vnd.openxmlformats-officedocument.spreadsheetml.',links=(what,path)=>'<Relationships xmlns="'+base+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+what+'" Target="'+path+'"/></Relationships>'
 let entries={'[Content_Types].xml':'<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+type+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+type+'worksheet+xml"/></Types>','_rels/.rels':links('officeDocument','xl/workbook.xml'),'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="CWS" sheetId="1" r:id="rId1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':links('worksheet','worksheets/sheet1.xml'),'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+rows[0].length+'" width="25" customWidth="1"/></cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{
   const cell='<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="'
   return i>0&&numericColumns.includes(j)&&v!==''&&Number.isFinite(Number(v))?cell+'n"><v>'+Number(v)+'</v></c>':cell+'inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'
 }).join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:'+String.fromCharCode(64+rows[0].length)+Math.max(2,rows.length)+'"/></worksheet>'}
 save(file+'.xlsx',new Blob([fflate.zipSync(Object.fromEntries(Object.entries(entries).map(([k,v])=>[k,fflate.strToU8(v)])))],{type:type+'sheet'}))
}
const invalid=t('Controleer de invoer en datums.|Check values and dates.|Werte und Daten prüfen.')
function calc(f){
 const a=[...f.querySelectorAll('input')],v=a.map(x=>x.valueAsNumber),[x,y,z,u,w]=v,o=f.querySelector('output')
 if(f.id.startsWith('cost')){o.textContent=a.every(x=>x.validity.valid)&&Number.isFinite(12*x+y)?'€ '+num(12*x+y):'—';return}
 o.textContent=invalid
 if(a.some(x=>!x.validity.valid))return
 switch(f.id){
 case 'hours-net':{const gross=x*y*z,net=gross-u,balance=net-w;if(net<0)return;o.textContent=t('Bruto|Gross|Brutto')+' '+num(gross)+' h · '+t('Beschikbaar|Available|Verfügbar')+' '+num(net)+' h · '+t('Saldo|Balance|Saldo')+' '+num(balance)+' h · '+t('Bezetting|Utilisation|Auslastung')+' '+(net>0?num(w/net*100)+'%':'—');break}
 case 'hours':o.textContent=num(x*y*z)+' h · '+t('Saldo|Balance|Saldo')+' '+num(x*y*z-u)+' h';break
 case 'days':if(y<x||y-x>day*3660)return
 let n=0;for(let d=x;d<=y;d+=day)if(new Date(d).getUTCDay()%6)n++
 const week=d=>{let b=new Date(d);b.setUTCDate(b.getUTCDate()+4-(b.getUTCDay()||7));return b.getUTCFullYear()+' W'+Math.ceil(((+b-Date.UTC(b.getUTCFullYear(),0,1))/day+1)/7)}
 o.textContent=n+' '+t('werkdagen|working days|Arbeitstage')+' · '+week(x)+' → '+week(y);break
 case 'buy':if(y>x)return
 o.textContent=t('Koop|Buy|Kauf')+' € '+num(x-y+z)+' · '+t('Huur|Rent|Miete')+' € '+num(u*w)+' · '+t('Verschil huur − koop|Rent − buy|Miete − Kauf')+' € '+num(u*w-x+y-z);break
 case 'save':o.textContent='€ '+num(x*y*z*w/60-u)+' / '+t('maand|month|Monat');break
 }
}
all('form:not(#issue)').forEach(f=>{f.onsubmit=e=>e.preventDefault();f.oninput=()=>calc(f);calc(f)})
const today=new Date(),weekDate=n=>date(-((today.getDay()+6)%7)+n),date=n=>new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()+n)).toISOString().slice(0,10)
if($('#days')){const dates=all('#days input');dates[0].value=date(0);dates[1].value=date(13);calc($('#days'))}
function rows(){return all('#entries tr').map(row=>[...row.querySelectorAll('input,select')].map(a=>a.value))}
function render(){
 const view=$('#view');if(!view)return;view.replaceChildren()
 let data=rows(),g=$('#gantt')
 if($('#week-plan')){const totals=new Map();for(const [date,person,project,task,hours] of data){if(!date||!person.trim()||!task.trim()||hours===''||!Number.isFinite(Number(hours))||Number(hours)<0||Number(hours)>24){view.textContent=invalid;return}totals.set(date,(totals.get(date)||0)+Number(hours))}for(const [d,h] of [...totals].sort(([a],[b])=>a.localeCompare(b)))view.append(el('p',d+' · '+num(h)+' h'));return}
 if(g){
 if(data.some(([label,a,b])=>!label.trim()||!a||!b||a>b)){view.textContent=invalid;return}
 const start=Math.min(...data.map(r=>Date.parse(r[1]))),end=Math.max(...data.map(r=>Date.parse(r[2])))+day
 for(let [label,a,b] of data){view.append(el('strong',label+' · '+a+' → '+b));let track=el('div',''),bar=el('b',Math.round((Date.parse(b)-Date.parse(a))/day+1)+' d');track.className='track';bar.style.marginLeft=(Date.parse(a)-start)*100/(end-start)+'%';bar.style.width=(Date.parse(b)+day-Date.parse(a))*100/(end-start)+'%';track.append(bar);view.append(track)}
 }else if($('#equipment')){
 for(let [id,label,location,due] of data.sort((a,b)=>a[3].localeCompare(b[3]))){let p=el('p',(due||'—')+' · '+id+' '+label+' · '+location+' · '+(!due?'?':due<date(0)?t('Datum verstreken|Overdue|Überfällig'):due===date(0)?t('Vandaag|Today|Heute'):t('Gepland|Scheduled|Geplant')));view.append(p)}
 }
}
function add(values){
 const row=$('#entries').insertRow()
 all('thead th[data-type]').forEach((th,j)=>{let a=el('input','');a.type=th.dataset.type;a.maxLength=180;if(a.type==='number'){a.min='0';a.max=$('#week-plan')?'24':'1000000';a.step='0.25'}a.setAttribute('aria-label',th.textContent);a.value=values[j]||'';let cell=row.insertCell();cell.dataset.label=th.textContent;cell.append(a)})
 let b=el('button','×');b.setAttribute('aria-label',t('Verwijder regel|Delete row|Zeile löschen'));b.onclick=()=>{row.remove();render()};row.insertCell().append(b);render()
}
if($('#entries')){
 let seed=$('#week-plan')?[[weekDate(0),'A',t('Project A|Project A|Projekt A'),t('Voorbereiding|Preparation|Vorbereitung'),'4'],[weekDate(0),'B',t('Project B|Project B|Projekt B'),t('Montage|Assembly|Montage'),'6'],[weekDate(1),'A',t('Project A|Project A|Projekt A'),t('Productie|Fabrication|Fertigung'),'8']]:$('#excel-template')?[[t('Project A|Project A|Projekt A'),t('Werkvoorbereiding|Preparation|Vorbereitung'),'A',date(0),date(2),'12'],[t('Project A|Project A|Projekt A'),t('Productie|Fabrication|Fertigung'),'B',date(3),date(6),'24'],[t('Project B|Project B|Projekt B'),t('Montage|Assembly|Montage'),'A',date(7),date(9),'16']]:$('#gantt')?[[t('Werkvoorbereiding|Preparation|Vorbereitung'),date(0),date(2)],[t('Productie|Fabrication|Fertigung'),date(2),date(6)],[t('Montage|Assembly|Montage'),date(7),date(9)]]:$('#equipment')?[['M-012',t('Boor|Drill|Bohrer'),'A1',date(7)],['M-018',t('Laser|Laser|Laser'),'B3',date(2)]]:[['P-01','W-014',date(0),'VT','A-21','',t('Open|Open|Offen'),'']]
 seed.forEach(add);$('#entries').oninput=render;$('#add').onclick=()=>add([]);$('#clear').onclick=()=>{$('#entries').replaceChildren();add([])}
 $('#xlsx').onclick=()=>{const bad=all('#entries input').find(a=>!a.validity.valid);if(bad){bad.reportValidity();return}const cols=all('thead th[data-type]');excel(document.body.dataset.file,[cols.map(a=>a.textContent),...rows()],cols.flatMap((a,i)=>a.dataset.type==='number'?[i]:[]))}
}
if($('#practice-data')){
 const examples=JSON.parse($('#practice-data').textContent),select=$('#practice-example'),kind=Number($('.practice-picker').dataset.exampleKind)
 // A fragment keeps all trade presets on one canonical tool page. Legacy bookmarks still work.
 const readPreset=()=>{
  const requested=new URLSearchParams(location.hash.slice(1)).get('voorbeeld') || new URLSearchParams(location.search).get('voorbeeld')
  if(examples.some(c=>c.id===requested))select.value=requested
 }
 readPreset()
 const selected=()=>examples.find(c=>c.id===select.value)
 const updateLink=()=>{$('#practice-link').href=selected().href}
 select.addEventListener('change',updateLink);updateLink()
 window.addEventListener('hashchange',()=>{readPreset();updateLink()})
 $('#practice-load').onclick=()=>{
  const c=selected()
  if(kind===1){const f=$('#hours-net');[...f.querySelectorAll('input')].forEach((a,j)=>a.value=c.capacity[j]);calc(f)}
  else{$('#entries').replaceChildren();c[kind===0?'gantt':kind===2?'excel':'week'].forEach(add);render()}
  $('#practice-result').textContent=c.project+' · '+t('Fictief voorbeeld geladen.|Fictional example loaded.|Fiktives Beispiel geladen.')+' '+(kind===1?t('Netto beschikbaar|Net availability|Netto verfügbar')+' '+num(c.available)+' h · '+t('Benodigd|Required|Bedarf')+' '+num(c.required)+' h · '+t('Saldo|Balance|Saldo')+' '+num(c.balance)+' h':kind===3?t('Alleen dit project in week 1|Only this project in week 1|Nur dieses Projekt in Woche 1')+': '+num(c.firstWeekHours)+' h. '+t('Ander werk is alleen in de calculator meegenomen.|Other work is included only in the calculator.|Andere Arbeit ist nur im Rechner enthalten.'):t('Vier projecttaken van 1–12 februari 2027. Gantt-balken tellen kalenderdagen; de urenberekening gebruikt werkdagen.|Four project tasks from 1–12 February 2027. Gantt bars count calendar days; the capacity calculation uses working days.|Vier Projektvorgänge vom 1.–12. Februar 2027. Gantt-Balken zählen Kalendertage; die Kapazitätsrechnung nutzt Arbeitstage.'))
 }
}
if($('#qr')){
 let draw=()=>{let value=$('#qr').value.trim(),target=$('#symbol');target.replaceChildren();$('#svg').disabled=!value;if(!value)return
 let q=qrcode(0,'M');qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];q.addData(value);q.make();target.innerHTML=q.createSvgTag(5,20)}
 $('#qr').oninput=draw;draw();$('#svg').onclick=()=>save('CWS-QR.svg',new Blob([$('#symbol').innerHTML],{type:'image/svg+xml'}))
}
if($('#issue')){$('#issue').onsubmit=e=>e.preventDefault();$('#issuefile').onclick=()=>excel('CWS-loan',[all('#issue label').map(l=>l.textContent),all('#issue input').map(a=>a.value)])}
if($('#print'))$('#print').onclick=()=>window.print()
if($('#dossier'))$('#dossier').onclick=()=>excel('CWS-dossier',[[t('Controlepunt|Check|Prüfpunkt'),t('Status|Status|Status'),t('Bewijs|Evidence|Nachweis')],...all('.checks label').map(l=>[l.parentNode.querySelector('h3').textContent+' / '+l.textContent,l.querySelector('input').checked?'✓':'—','']),...rows().map(r=>[r[0]+' / '+r[1],r[6],r[7]])])
})();
