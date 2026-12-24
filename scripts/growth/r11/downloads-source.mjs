// CWS Planning. Rebuild source for the public workbooks. Use Node and @oai/artifact-tool.
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = process.argv[2] || './sheets';
await fs.mkdir(out,{recursive:true});
const data={
 gantt:['Bouwplanning in weken|Bauzeitenplan in Wochen|Construction schedule in weeks',
 'Ontwerp afronden,Inkoop,Grondwerk,Fundering,Staalconstructie,Dak en gevel,Installaties,Afbouw,Oplevering|Entwurf abschließen,Einkauf,Erdarbeiten,Fundament,Stahlbau,Dach und Fassade,Haustechnik,Ausbau,Übergabe|Complete design,Procurement,Earthworks,Foundation,Steel frame,Roof and walls,Building services,Interiors,Handover',
 [[0,4],[2,12],[7,10],[11,22],[24,29],[30,39],[35,43],[45,60],[64,65]]],
 montage:['Montageplanning in dagen|Montageplan in Tagen|Installation schedule in days',
 'Ankers inmeten,Levering hal A,Kolommen hal A,Liggers hal A,Verbanden hal A,Levering hal B,Montage hal B,Controle,Restpunten|Anker einmessen,Anlieferung Halle A,Stützen Halle A,Träger Halle A,Verbände Halle A,Anlieferung Halle B,Montage Halle B,Prüfung,Restarbeiten|Survey anchors,Hall A delivery,Hall A columns,Hall A beams,Hall A bracing,Hall B delivery,Hall B assembly,Inspection,Remaining work',
 [[0,0],[1,1],[1,2],[2,3],[3,4],[4,4],[7,9],[9,9],[10,10]]],
 events:['Evenementenplanning in dagen|Veranstaltungsplan in Tagen|Event schedule in days',
 'Locatieoverleg,Leveringen afstemmen,Bemanning indelen,Podium opbouwen,Techniek opbouwen,Repetitie,Publieksdag,Afbouw en retour,Evaluatie|Ortsbesprechung,Lieferungen abstimmen,Personal einteilen,Bühne aufbauen,Technik aufbauen,Probe,Publikumstag,Abbau und Rückgabe,Auswertung|Venue meeting,Confirm deliveries,Assign staff,Stage build,Technical setup,Rehearsal,Public event,Breakdown and returns,Debrief',
 [[0,0],[0,2],[2,3],[3,4],[4,4],[4,4],[5,5],[6,7],[8,8]]],
 personnel:['Personeelsplanning in uren|Personaleinsatz in Stunden|Staff schedule in hours','Sam,Alex,Robin,Jamie,Kim,Toni',[[32,8,8,8,8,0,0,0],[40,8,8,8,8,8,0,0],[24,8,8,0,8,4,0,0],[32,0,0,8,8,8,8,0],[16,0,0,0,0,0,8,8],[40,8,8,8,8,4,0,0]]],
 capacity:['Capaciteitsplanning in uren|Kapazitätsplanung in Stunden|Capacity plan in hours',
 'Engineering,Werkvoorbereiding,Zagerij,Lasserij,Transport,Montage|Konstruktion,Arbeitsvorbereitung,Sägerei,Schweißerei,Transport,Montage|Engineering,Work preparation,Sawing,Welding,Transport,Installation',
 [[80,16,16,12,16,16,0,0],[64,16,16,16,12,12,0,0],[40,8,8,8,8,8,0,0],[160,32,28,32,32,24,0,0],[40,8,4,8,8,8,0,0],[120,24,32,24,24,24,0,0]]],
 production:['Productieplanning in stuks|Produktionsplan in Stück|Production plan in units',
 'Frame A,Frame B,Plaat C,Steun D,Kap E,Basis F|Rahmen A,Rahmen B,Platte C,Stütze D,Haube E,Sockel F|Frame A,Frame B,Panel C,Support D,Cover E,Base F',
 [[120,20,20,20,20,20,0,0],[90,30,30,30,0,0,0,0],[80,40,40,0,0,0,0,0],[35,0,0,0,20,20,0,0],[30,0,0,15,0,15,0,0],[50,10,10,10,10,10,0,0]]]
};
const col=n=>String.fromCharCode(65+n);
const sky='#DCF0FA',navy='#102338',amber='#FFF3D1',alert={fill:'#FFDCC6',font:{color:'#872900',bold:true}};
const date=()=>new Date('2027-01-11T00:00:00Z');
const day=n=>new Date(+date()+86400000*n);
for(const [id,[title,names,rows]] of Object.entries(data)) for(const [lang,idx] of [['nl',0],['de',1],['en',2]]){
 const t=s=>s.split('|')[idx]||s, tasks=t(names).split(','),timeline=rows[0].length===2,weekly=id==='gantt',prod=id==='production';
 const file=out+'/'+id+'-'+lang;
 const book=Workbook.create({defaultFont:'Helvetica Neue'});
 const sh=book.worksheets.add('Plan'), r=a=>sh.getRange(a), v=(a,x)=>r(a).values=[[x]], f=(a,x)=>r(a).formulas=[['='+x]];
 const end=timeline?'S':'L',height=timeline?30:28;
 sh.showGridLines=false;
 sh.freezePanes.freezeRows(9);sh.freezePanes.freezeColumns(2);
 sh.printLayout={orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0};
 sh.tabColor=navy;
 const all=r('A2:'+end+height);
 all.format.font={name:'Helvetica Neue',size:10,color:navy};
 all.format.rowHeight=14;all.format.verticalAlignment='center';
 for(const [i,w] of (timeline?[2.83203125,31,16,16,16,17,18,...Array(12).fill(8.7)]:[2.83203125,29,18,...Array(7).fill(12),17,17]).entries()) r(col(i)+'2').format.columnWidth=w;
 v('B2',t(title));v('B3','Plan');v('B5',t('Eerste datum in beeld|Erster Anzeigetag|First date in view'));v('C5',date());r('C5').setNumberFormat('dd-mm-yyyy');r('C5').format.fill=amber;
 const head=r('B2:'+end+'2');head.format.font={size:14,bold:true,color:navy};head.format.rowHeight=22;
 head.format.borders={bottom:{style:'thin',color:'#87B7DA'}};
 v('D3','CWS Planning');r('D3').format.font={size:10,color:'#076BA3',bold:true};
 v('B6',t('Vervang de fictieve voorbeeldgegevens. |Ersetzen Sie die Beispieldaten. |Replace the sample data. ')+(timeline?t('Vul de taak, het team, de datums en de status in. Wijzig C5 om andere datums te zien.|Aufgabe, Team, Termine und Status eintragen. C5 ändert den sichtbaren Zeitraum.|Enter task, team, dates and status. Edit C5 to change the dates in view.'):prod?t('Vul het doel en de productie per dag in. Een negatief saldo betekent een tekort.|Ziel und Tagesmengen eintragen. Ein negativer Saldo zeigt einen Rückstand.|Enter target and daily output. A negative balance indicates a shortfall.'):t('Vul de beschikbare uren en de inzet per dag in. Een negatief saldo betekent overbezetting.|Verfügbare Stunden und Tageseinsatz eintragen. Ein negativer Saldo zeigt eine Überlastung.|Enter available hours and daily bookings. A negative balance shows overbooking.')));
 r('B6').format.font.italic=true;
 const headers=r('B9:'+end+'9');headers.format.fill='#F2F2F2';headers.format.horizontalAlignment='center';headers.format.font.bold=true;
 v('A9','x');r('A9').format.font.color='#BDCBDB';
 const dates=(start,num,step)=>{
  for(let n=0;n<num;n++) {
   const adr=col(start+n)+'9';
   if(n===0) f(adr,'IF(COUNT($C$5)=0,"",'+(weekly?'$C$5-WEEKDAY($C$5,2)+1':'$C$5')+')');
   else f(adr,'IF(COUNT($C$5)=0,"",$'+col(start)+'$9+'+step*n+')');
   r(adr).setNumberFormat('dd-mm');
  }
 };
 if(timeline){
  const statuses=t('Gepland,Bezig,Gereed|Geplant,In Arbeit,Erledigt|Planned,Active,Complete').split(',');
  const fills=['#B6D7F3','#FFCD7B','#91D9C6'];
  r('B9:G9').values=[t('Taak,Team,Start,Einde,Status,Datums|Aufgabe,Team,Start,Ende,Status,Termine|Task,Team,Start,Finish,Status,Dates').split(',')];
  dates(7,12,weekly?7:1);r('B10:F30').format.fill=amber;r('D10:E30').setNumberFormat('dd-mm-yyyy');
  r('F10:F30').dataValidation={rule:{type:'list',values:statuses}};
  r('B10:F18').values=rows.map(([a,b],n)=>[tasks[n],['A','B','A','A','C','B','B','C','A'][n],day(a),day(b),statuses[n<2?2:n===2?1:0]]);
  for(const [n,state] of statuses.entries()){
   const a=col(n*2+1),b=col(n*2+2);
   v(a+'8',state);f(b+'8','COUNTIFS($B$10:$B$30,"<>",$F$10:$F$30,'+a+'8)');
   r(a+'8:'+b+'8').format.fill=fills[n];
   r('H10:S30').conditionalFormats.addCustom('=AND(H10=1,$F10=$'+a+'$8)',{fill:fills[n]});
   r('F10:F30').conditionalFormats.addCustom('=$F10=$'+a+'$8',{fill:fills[n]});
  }
  r('H10:S30').setNumberFormat(';;;');
  r('H10:S30').conditionalFormats.addCustom('=AND(H10=1,$F10="")',{fill:'#C6CEDD'});
  r('G10:G30').conditionalFormats.addCustom('=AND($B10<>"",$G10<>1)',alert);
  r('G10:G30').setNumberFormat(';;;@');
  for(let i=10;i<=30;i++){
   const last=weekly?'$S$9+6':'$S$9';
   f('G'+i,`IF(B${i}="","",IF(OR(COUNT(D${i}:E${i})<2,E${i}<D${i}),"${t('Controleer|Prüfen|Check')}",IF($H$9="","C5",IF(OR(D${i}>${last},E${i}<$H$9),"${t('Buiten beeld|Außerhalb|Out of view')}",1))))`);
   for(let j=7;j<=18;j++){const h=col(j)+'$9';f(col(j)+i,`IF($G${i}=1,IF(AND($D${i}<=${h}${weekly?'+6':''},$E${i}>=${h}),1,""),"")`)}
  }
  if(idx===0){
   v('E10',day(-1));v('F10',statuses[0]);book.recalculate();
   assert.equal(r('H10').values[0][0],'');assert.equal(r('C8').values[0][0],7);
   v('F10',statuses[2]);v('E10',day(rows[0][1]));v('C5',null);book.recalculate();assert.equal(r('S9').values[0][0],'');v('C5',date());
  }
 }else{
  v('B9',id==='personnel'?t('Medewerker|Mitarbeiter|Employee'):prod?t('Product|Produkt|Product'):t('Afdeling|Abteilung|Department'));
  v('C9',prod?t('Doel|Soll|Target'):t('Beschikbaar|Verfügbar|Available'));dates(3,7,1);
  v('K9',prod?t('Gemaakt|Ist|Produced'):t('Gepland|Geplant|Booked'));v('L9',t('Saldo|Saldo|Balance'));
  r('B10:J27').format.fill=amber;r('B10:J15').values=rows.map((row,n)=>[tasks[n],...row]);
  r('C10:J27').dataValidation={rule:{type:prod?'whole':'decimal',operator:'greaterThanOrEqual',formula1:0}};
  r('C10:L28').setNumberFormat(prod?'#,##0':'#,##0.0');
  r('C10:J27').conditionalFormats.addCustom('=AND($B10<>"",COUNT(C10)=0)',alert);
  for(let i=10;i<=27;i++){
   f('K'+i,`IF(B${i}="","",IF(COUNT(D${i}:J${i})<7,"?",SUM(D${i}:J${i})))`);
   f('L'+i,`IF(B${i}="","",IF(COUNT(C${i},K${i})<2,"?",${prod?'K'+i+'-C'+i:'C'+i+'-K'+i}))`);
  }
  v('B28',t('Totaal|Gesamt|Total'));r('B28:L28').format.fill=sky;r('B28:L28').format.font.bold=true;
  for(let j=2;j<=11;j++){
   const a=col(j)+'10:'+col(j)+'27';
   f(col(j)+'28','IF(COUNTIF($L10:$L27,"~?")>0,"?",SUMIFS('+a+',$B10:$B27,"<>"))');
  }
  r('L10:L28').conditionalFormats.add('cellIs',{operator:'lessThan',formula:0,format:alert});
  v('B8',t('Gebruik 0 voor een vrije dag. Bij ontbrekende invoer verschijnt een vraagteken.|An freien Tagen 0 eintragen. Ein Fragezeichen bedeutet, dass eine Eingabe fehlt.|Enter 0 for days off. A question mark means an input is missing.'));
  if(idx===0){
   v('C10',0);book.recalculate();assert.equal(r('L10').values[0][0],(prod?1:-1)*rows[0].slice(1).reduce((a,b)=>a+b));v('C10',rows[0][0]);
  }
 }
 book.recalculate();
 if(timeline){assert.equal(r('H10').values[0][0],1);assert.equal(r('G8').values[0][0],2);}
 else assert.equal(r('L28').values[0][0],0+(prod?1:-1)*rows.reduce((s,[x,...days])=>s+days.reduce((a,b)=>a+b)-x,0));
 console.log(id,lang,(await book.inspect({kind:'table',range:'Plan!B9:G10',maxChars:250})).ndjson);
 const bad=(await book.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!',options:{useRegex:true,maxResults:3}})).ndjson;
 assert(!bad.includes('"address"'),bad);
 if(process.env.PREVIEW){
 const preview=await book.render({sheetName:'Plan',range:'A1:'+end+height,scale:1,format:'png'});
 await fs.writeFile(file+'.png',new Uint8Array(await preview.arrayBuffer()));
 }
 await (await SpreadsheetFile.exportXlsx(book)).save(file+'.xlsx');
}
