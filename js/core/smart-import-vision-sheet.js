/* Approved image rows become ordinary reviewable source cells. No bitmap,
   coordinates, OCR payload, links or external identifiers cross this boundary. */
(function(root){
  'use strict';
  const columns=['hierarchyType','nr','name','hierarchyCode','task','start','end','actualStart','actualEnd','progress','notes'];
  const labels=[
    ['Regeltype','Projectnummer','Projectnaam','WBS','Taak','Geplande start','Gepland einde','Werkelijke start','Werkelijk gereed','Percentage gereed','Notitie'],
    ['Row type','Project number','Project name','WBS','Task','Planned start','Planned finish','Actual start','Actual finish','Percent complete','Notes'],
    ['Zeilentyp','Projektnummer','Projektname','WBS','Aufgabe','Geplanter Anfang','Geplantes Ende','Tatsächlicher Anfang','Tatsächliches Ende','Fortschritt Prozent','Bemerkung']
  ];
  const text=(value,max=512)=>{
    if(value==null)return '';
    if(!['string','number'].includes(typeof value)||String(value).length>max)throw Error('SOURCE_LIMIT');
    return String(value).trim();
  };
  function date(value){
    const s=text(value,10);
    if(!s)return '';
    const n=Date.parse(s+'T00:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s)throw Error('DATE_INVALID');
    return s;
  }
  function make({name,project,projectNr,rows}){
    const lang=Math.max(0,['nl','en','de'].indexOf(root.CWSLocale?.get?.()));
    const t=(...values)=>values[lang];
    const title=text(project),nr=text(projectNr,128),file=text(name);
    if(!title)throw Error('PROJECT_REQUIRED');
    if(!Array.isArray(rows)||!rows.length||rows.length>4999)throw Error('SOURCE_LIMIT');
    const headers=labels[lang],output=[{rowNo:1,values:[...headers]},{rowNo:2,values:['project',nr,title,'1','','','','','','','']}];
    const levels=[],notices=[t(
      'Controleer de fasen en taken. De geplande datums bepalen de werkdagen volgens de bedrijfskalender. Werkelijke datums blijven apart.',
      'Check phases and tasks. Planned dates determine workdays using the company calendar. Actual dates stay separate.',
      'Prüfen Sie Phasen und Aufgaben. Die geplanten Termine bestimmen die Arbeitstage im Betriebskalender. Ist-Termine bleiben getrennt.'
    )];
    let groups=false,converted=false;
    for(const [index,r] of rows.entries()){
      const level=r?.level??0, label=text(r?.name);
      if(!label)throw Error('TASK_REQUIRED');
      if(!Number.isInteger(level)||level<0||level>20||level>levels.length)throw Error('HIERARCHY_PARENT_REQUIRED');
      levels.length=level+1;levels[level]=(levels[level]||0)+1;
      const group=r.group===true||rows[index+1]?.level>level;
      if(group&&!r.group)converted=true;
      const start=date(r.start),end=date(r.end),actualStart=date(r.actualStart),actualEnd=date(r.actualEnd);
      if(start&&end&&start>end||actualStart&&actualEnd&&actualStart>actualEnd)throw Error('END_BEFORE_START');
      const p=r.progress;
      if(p!=null&&(!Number.isFinite(p)||p<0||p>100))throw Error('DERIVED_NUMBER_INVALID');
      const notes=[];
      for(const [col,day] of [[5,group&&start],[6,group&&end],[7,actualStart],[8,actualEnd]]){
        if(day)notes.push(headers[col]+' · '+day);
      }
      if(group&&(start||end))groups=true;
      output.push({rowNo:index+3,visionLevel:level,values:[group?'phase':'task','','','1.'+levels.join('.'),label,
        group?'':start,group?'':end,actualStart,actualEnd,p==null?'':p+'%',notes.join('\n')]});
    }
    if(groups||converted)notices.push(t(
      'Regels met onderliggende taken worden fasen. Hun planning volgt de taken. De oorspronkelijke fasedatums staan in de notitie.',
      'Rows with children become phases. Their schedule follows the tasks. Original phase dates are in the note.',
      'Zeilen mit Unteraufgaben werden zu Phasen. Die Planung folgt den Aufgaben. Ursprüngliche Phasentermine stehen in der Notiz.'
    ));
    return {name:t('Beeldplanning','Image schedule','Bildplanung'),sourceFile:file,sourceType:'image',visionHierarchy:true,
      visionMapping:Object.fromEntries(columns.map((field,i)=>[i,field])),rows:output,notices};
  }
  root.CWSVisionSheet=Object.freeze({make});
})(typeof window==='undefined'?globalThis:window);
