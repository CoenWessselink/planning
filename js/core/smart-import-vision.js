/* Local Gantt review. The only output is a checked sheet for the existing
   import wizard. No project is written here. */
((W)=>{
  'use strict';
  const t=(nl,en,de)=>({en,de})[W.CWSLocale?.get?.()]||nl;
  const D=()=>W.CWSVisionDates;
  const task=()=>t('Taak','Task','Vorgang'),phase=()=>t('Fase','Phase','Phase');
  const units=()=>[['',t('Kies eenheid','Choose scale','Einheit wählen')],['day',t('Dag','Day','Tag')],['week',t('Week','Week','Woche')],['month',t('Maand','Month','Monat')]];
  function el(parent,tag,cls,label){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(label!=null)node.textContent=label;
    parent.append(node);return node;
  }
  function button(parent,title,key,action,cls){
    const b=el(parent,'button',cls,title);b.type='button';b.dataset.visionAction=key;b.onclick=action;return b;
  }
  function field(parent,label,key,type='text',opts){
    const host=el(parent,'label','sv-field');el(host,'span','',label);
    const input=el(host,type==='select'?'select':'input');input.dataset.vision=key;
    if(type==='select')for(const [v,s] of opts)input.add(new Option(s,v));
    else input.type=type;
    return input;
  }
  function toggle(parent,title,key,checked=false){
    const host=el(parent,'label','sv-toggle'),input=el(host,'input');
    input.type='checkbox';input.dataset.vision=key;input.checked=checked;
    el(host,'span','',title);return input;
  }
  function inspect(source,pdfPage=false){
    if(!W.CWSVisionGeometry)return null;
    const scale=Math.min(1,2200/Math.max(source.width,source.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(source.width*scale);canvas.height=Math.round(source.height*scale);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const chart=pdfPage&&W.CWSVisionGeometry.detectPrint?.(pixels,canvas.width,canvas.height)||
      W.CWSVisionGeometry.detect(pixels,canvas.width,canvas.height);
    if(!chart?.crop||!chart.axis?.step||chart.rows.length>1000||chart.rows.filter(r=>!r.group&&Number.isInteger(r.from)).length<2)return null;
    if(pdfPage)for(const row of chart.rows){
      if(row.segments?.length>1){row.from=null;row.to=null;row.uncertain=true;}
    }
    return {canvas,chart};
  }
  function suggest(host,item,source){
    host.replaceChildren();host.hidden=true;item.vision=null;
    if(item.handwriting||item.fullImage||item.markCorners||item.corners.length)return;
    const c=item.crop;
    if(c.left||c.top||c.right!==100||c.bottom!==100){
      const cut=document.createElement('canvas');
      const w=source.width*(c.right-c.left)/100,h=source.height*(c.bottom-c.top)/100;
      if(w<30||h<20)return;
      cut.width=Math.round(w);cut.height=Math.round(h);
      cut.getContext('2d').drawImage(source,source.width*c.left/100,source.height*c.top/100,w,h,0,0,cut.width,cut.height);
      source=cut;
    }
    const result=inspect(source,/\.pdf · (?:pagina|page|Seite) \d+\.png$/i.test(item.fileName));if(!result)return;
    const {crop,rows}=result.chart;
    host.hidden=false;
    const sample=el(host,'canvas');sample.width=Math.min(760,Math.round(crop.w));
    sample.height=Math.round(sample.width*crop.h/crop.w);
    sample.getContext('2d').drawImage(result.canvas,crop.x,crop.y,crop.w,crop.h,0,0,sample.width,sample.height);
    sample.setAttribute('aria-label',t('Automatische uitsnede','Automatic crop','Automatischer Ausschnitt'));
    const info=el(host,'div');
    const count=rows.filter(r=>!r.group).length;
    el(info,'strong','',t('Strokenplanning gevonden','Gantt chart detected','Balkenplan erkannt')+' · '+count+' '+t('mogelijke taken','possible tasks','mögliche Vorgänge'));
    const choice=toggle(info,t('Balken en tekst herkennen','Read bars and text','Balken und Text erkennen'),'bars',item.bars!==false);
    el(info,'small','',t('Controleer straks de tijdas en vergelijk beide planningen. Vink uit om alleen tekst te lezen.','Check the scale and compare both schedules next. Uncheck for text only.','Anschließend Zeitachse prüfen und Pläne vergleichen. Für reine Texterkennung abwählen.'));
    choice.onchange=()=>{item.bars=choice.checked;};
    item.vision=result;
  }
  const problem=key=>({
    axis:t('Kies de eenheid en vul de datum van de eerste kolom in. Kies voor maanden de eerste dag van de maand.','Choose the scale and enter the date of the first column. Use the first day for months.','Einheit und Datum der ersten Spalte wählen. Bei Monaten den Monatsersten angeben.'),
    none:t('Neem minstens één taak op.','Include at least one task.','Mindestens einen Vorgang aufnehmen.'),
    name:t('Vul de ontbrekende naam in of sla de regel over.','Enter a name or skip this row.','Namen eingeben oder Zeile überspringen.'),
    level:t('Zet eerst een fase boven deze regel of kies een lager inspringniveau.','Add a parent phase or reduce the indentation.','Übergeordnete Phase einfügen oder Einzug verringern.'),
    empty:t('Deze fase heeft nog geen ingesprongen taak.','This phase needs an indented task.','Dieser Phase fehlt ein eingerückter Vorgang.'),
    planned:t('Controleer de geplande begin- en einddatum.','Check the planned start and finish.','Geplanten Anfang und Abschluss prüfen.'),
    closed:t('Geen werkdag in deze taak. Controleer de tijdas of pas de datums aan.','No working day in this task. Check the scale or change the dates.','Kein Arbeitstag im Vorgang. Zeitachse oder Termine prüfen.'),
    actual:t('Controleer de werkelijke datums.','Check the actual dates.','Tatsächliche Termine prüfen.'),
    progress:t('Gebruik 0 tot 100 procent.','Use 0 to 100 percent.','0 bis 100 Prozent angeben.')
  })[key];
  function review(item,ocrResult,token){
    return new Promise((resolve,reject)=>{
      const {canvas,chart}=item.vision;
      const data=ocrResult||{},sourceRows=data.rows?.length===chart.rows.length?data.rows:chart.rows;
      const rows=sourceRows.map((r,i)=>D().normalize({...chart.rows[i],...r}));
      const calendar=W.CWS?.getState?.()?.settings?.calendar||{};
      const closed=p=>D().valid(p.start)&&D().valid(p.end)&&p.start<=p.end&&!D().workdayInRange(p.start,p.end,calendar);
      let selected=0,zoom=1,finished=false;
      const dialog=el(document.body,'dialog','sv-dialog');
      dialog.setAttribute('aria-label',t('Visuele planning controleren','Review visual schedule','Visuellen Terminplan prüfen'));
      const finish=value=>{
        if(finished)return;
        finished=true;token.dismiss=null;dialog.close();dialog.remove();resolve(value);
      };
      token.dismiss=()=>finish(null);
      dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
      const header=el(dialog,'header');
      el(header,'h2','',t('Planning controleren','Check schedule','Plan prüfen'));
      const stats=el(header,'span','sv-stats');
      button(header,'×','close',()=>finish(null)).setAttribute('aria-label',t('Terug','Back','Zurück'));
      const main=el(dialog,'main');
      const toolbar=el(main,'div','sv-tools');
      const project=field(toolbar,t('Projectnaam','Project name','Projektname'),'project');
      project.maxLength=140;project.value=item.fileName.replace(/\.[^.]+$/,'').slice(0,140);
      const projectNr=field(toolbar,t('Projectnr. (optioneel)','Project no. (optional)','Projektnr. (optional)'),'number');
      projectNr.maxLength=64;
      const unit=field(toolbar,t('Per kolom','Each column','Je Spalte'),'unit','select',units());
      unit.value=data.unit||chart.axis.unit||'';
      const first=field(toolbar,t('Start eerste kolom','First column starts','Beginn erste Spalte'),'first','date');
      if(D().valid(data.first))first.value=data.first;
      const note=el(main,'div','sv-note');
      const info=el(note,'span');
      // The visible end of a chart may cut a longer bar short. The source
      // image alone cannot supply its missing duration, so keep it editable.
      const lastBar=Math.max(-1,...chart.rows.map(r=>Number.isInteger(r.to)&&!r.group?r.to:-1));
      const edgeAt=chart.axis.x+(lastBar+1)*chart.axis.step;
      const clipped=lastBar>=0 && chart.crop.x+chart.crop.w-edgeAt<=chart.axis.step*2.25;
      const touchesEdge=r=>clipped&&!r.group&&r.to===lastBar;
      const edge=button(note,'','edge',()=>{
        const idx=rows.findIndex((r,i)=>i>selected&&r.include&&touchesEdge(r));
        choose(idx<0?rows.findIndex(r=>r.include&&touchesEdge(r)):idx,true);
      });
      edge.classList.add('sv-edge');
      button(note,t('Lege taken nummeren','Number unnamed tasks','Leere Vorgänge nummerieren'),'number',()=>{
        let n=0;
        rows.forEach(r=>{if(!r.group)n++;if(!r.group&&!r.name.trim())r.name=task()+' '+n;});
        reset();edit();paint();
      });
      const panes=el(main,'div','sv-panes');
      const left=el(panes,'section','sv-source'),a=el(left,'div','sv-cap');
      el(a,'strong','',t('Origineel','Original','Original'));
      const zoomButton=button(a,t('Vergroten','Zoom in','Vergrößern'),'zoom',()=>{
        zoom=zoom===1?2:zoom===2?3:1;
        wrap.style.width=zoom*100+'%';zoomButton.textContent=zoom+'×';mark(true);
      });
      const source=el(left,'div','sv-source-scroll'),wrap=el(source,'div','sv-canvas');
      const picture=el(wrap,'canvas'),c=chart.crop;
      picture.width=Math.round(c.w);picture.height=Math.round(c.h);
      picture.getContext('2d').drawImage(canvas,c.x,c.y,c.w,c.h,0,0,picture.width,picture.height);
      picture.setAttribute('aria-label',t('Selecteer een regel in het origineel','Select a row in the original','Zeile im Original auswählen'));
      const highlight=el(wrap,'div','sv-marker');
      const axis=el(wrap,'div','sv-origin');axis.style.left=Math.max(0,Math.min(99.9,(chart.axis.x-c.x)/c.w*100))+'%';
      const right=el(panes,'section','sv-result'),b=el(right,'div','sv-cap');
      el(b,'strong','','CWS Gantt');
      el(b,'span','sv-key',t('Blauw gepland · groen werkelijk','Blue planned · green actual','Blau geplant · grün tatsächlich'));
      const scale=el(right,'div','sv-scale');
      const list=el(right,'div','sv-list');
      const editor=el(main,'section','sv-edit'),editHead=el(editor,'div','sv-cap');
      const rowNo=el(editHead,'strong');
      const include=toggle(editHead,t('Meenemen','Include','Übernehmen'),'include');
      button(editHead,t('+ Regel','+ Row','+ Zeile'),'add',()=>{
        if(rows.length>=1000)return;
        const ref=rows[selected];
        rows.splice(selected+1,0,D().normalize({name:'',level:ref.level+(ref.group?1:0),from:null,to:null,y:ref.y,h:ref.h,uncertain:true}));
        reset();choose(selected+1,true);name.focus();
      });
      const prev=button(editHead,'‹','previous',()=>choose(selected-1,true));
      const next=button(editHead,'›','next',()=>choose(selected+1,true));
      prev.setAttribute('aria-label',t('Vorige regel','Previous row','Vorige Zeile'));
      next.setAttribute('aria-label',t('Volgende regel','Next row','Nächste Zeile'));
      const fields=el(editor,'div','sv-fields');
      const name=field(fields,t('Naam','Name','Name'),'name');name.maxLength=240;
      const kind=field(fields,t('Type','Type','Typ'),'type','select',[['task',task()],['phase',phase()]]);
      const level=field(fields,t('Niveau','Level','Ebene'),'level','number');level.min=0;level.max=20;
      const pct=field(fields,t('Gereed %','Done %','Fertig %'),'progress','number');pct.min=0;pct.max=100;
      const dateFields=[
        ['start',t('Geplande start','Planned start','Geplanter Start')],
        ['end',t('Gepland einde','Planned finish','Geplantes Ende')],
        ['realStart',t('Werkelijke start','Actual start','Tatsächlicher Start')],
        ['realEnd',t('Werkelijk einde','Actual finish','Tatsächliches Ende')]
      ].map(([key,title])=>field(fields,title,key,'date'));
      const hint=el(editor,'div','sv-rowhint');
      const origin=button(editor,t('Datums opnieuw uit balk bepalen','Restore dates from bar','Termine aus Balken übernehmen'),'restore',()=>{
        const r=rows[selected];delete r.start;delete r.end;delete r.realStart;delete r.realEnd;
        reset();edit();paint();
      });
      const foot=el(dialog,'footer');
      const checked=toggle(foot,t('Tijdas, namen, balken en realisatie gecontroleerd','Scale, names, bars and actuals checked','Zeitachse, Namen, Balken und Ist-Daten geprüft'),'checked');
      const error=el(foot,'span','sv-error');error.setAttribute('role','alert');
      const buttons=el(foot,'div','sv-actions');
      button(buttons,t('Terug','Back','Zurück'),'back',()=>finish(null));
      button(buttons,t('Naar importvoorbeeld','Continue to preview','Zur Vorschau'),'accept',()=>{
        const result=D().collect(first.value,unit.value,rows,calendar);
        if(!project.value.trim()){error.textContent=t('Geef het project een naam.','Enter a project name.','Projekt benennen.');project.focus();return;}
        if(result.error){
          error.textContent=problem(result.error);
          if(result.index!=null){choose(result.index,true);(result.error==='closed'||result.error==='planned'?dateFields[0]:name).focus();}
          else if(result.error==='axis')(!unit.value?unit:first).focus();
          return;
        }
        if(!checked.checked){error.textContent=t('Bevestig eerst de controle.','Confirm your review first.','Prüfung bestätigen.');checked.focus();return;}
        try{
          finish(W.CWSVisionSheet.make({name:item.fileName,project:project.value.trim(),projectNr:projectNr.value.trim(),rows:result.rows,unit:unit.value}));
        }catch(e){error.textContent=problem(e.message==='DATE_INVALID'?'planned':'level');}
      },'sv-primary');
      function reset(){
        checked.checked=false;error.textContent='';
      }
      function mark(scroll){
        const r=rows[selected];
        highlight.style.top=(r.y-c.y)/c.h*100+'%';
        highlight.style.height=r.h/c.h*100+'%';
        if(scroll)source.scrollTop=(r.y+r.h/2-c.y)/c.h*picture.clientHeight-source.clientHeight/2;
      }
      function edit(){
        const r=rows[selected],p=D().projection(first.value,unit.value,r);
        rowNo.textContent=(selected+1)+' / '+rows.length;
        include.checked=r.include;
        name.value=r.name;
        kind.value=r.group?'phase':'task';
        level.value=r.level;
        pct.value=r.progress??'';
        prev.disabled=!selected;next.disabled=selected===rows.length-1;
        const values=[p.start,p.end,p.actualStart,p.actualEnd];
        dateFields.forEach((f,i)=>{f.value=values[i];f.disabled=r.group;});
        pct.disabled=r.group;origin.hidden=r.group||r.from==null;
        const pieces=[];
        if(!r.group&&closed(p))pieces.push(problem('closed'));
        if(!r.group&&Number.isInteger(r.from))pieces.push(t('Kolom','Column','Spalte')+' '+(r.from+1)+'–'+(r.to+1));
        if(r.segments?.length>1)pieces.push(t('Onderbroken balk. Controleer de tussenliggende dagen.','Interrupted bar. Check the gap.','Unterbrochener Balken. Lücke prüfen.'));
        if(r.conflict)pieces.push(t('Tabel en balk verschillen. Controleer de planning.','Table and bar differ. Verify the dates.','Tabelle und Balken weichen ab. Termine prüfen.'));
        if(touchesEdge(r))pieces.push(t('De balk kan buiten beeld doorlopen. Vergelijk de einddatum met de duur in de tabel.','The bar may continue off screen. Compare the finish with the duration in the table.','Der Balken kann weiterlaufen. Enddatum mit der Dauer in der Tabelle vergleichen.'));
        if(!r.group&&r.actualStart!=null&&r.actualStart!==''&&r.actualDuration!=null&&r.actualDuration!=='')
          pieces.push(t('Realisatie in bron','Actuals in source','Ist-Werte der Quelle')+' · '+r.actualStart+' / '+r.actualDuration);
        if(r.uncertain)pieces.push(t('Controle nodig','Review needed','Prüfen'));
        hint.textContent=pieces.join(' · ');
      }
      function paint(){
        const seen=rows.filter(r=>r.include&&!r.group).length;
        stats.textContent=seen+' '+t('taken','tasks','Vorgänge');
        const edgeCount=rows.filter(r=>r.include&&touchesEdge(r)).length;
        edge.hidden=!edgeCount;
        edge.textContent=t('Controleer laatste kolom','Check last column','Letzte Spalte prüfen')+' ('+edgeCount+')';
        const ready=!!D().shift(first.value,unit.value,0);
        const firstHint=data.anchorLabel&&!first.value?' '+t('Mogelijke start','Possible start','Möglicher Beginn')+' '+String(data.anchorLabel).slice(0,40)+'.':'';
        info.textContent=(ready?t('Controleer de schaal bij de verticale lijn. Oranje markeert onzekere regels.','Check the scale at the vertical line. Orange marks uncertain rows.','Skala an der senkrechten Linie prüfen. Orange markiert unsichere Zeilen.'):problem('axis')+firstHint);
        if(data.textFailed)info.textContent+=' '+t('Tekstherkenning is niet gelukt. Vul namen in en controleer de balken.','Text recognition failed. Add names and check the bars.','Texterkennung fehlgeschlagen. Namen eintragen und Balken prüfen.');
        if(rows.some(r=>r.start!=null||r.end!=null||r.realStart!=null||r.realEnd!=null))
          info.textContent+=' '+t('Handmatig ingevulde datums blijven vast.','Manual dates stay fixed.','Manuelle Termine bleiben fest.');
        const y=list.scrollTop,selectedButton=list.contains(document.activeElement);
        const dates=rows.map(r=>D().projection(first.value,unit.value,r));
        const slots=dates.map((p,i)=>{
          const r=rows[i];
          const index=date=>D().position(first.value,unit.value,date);
          return [index(p.start)??r.from,index(p.end)??r.to,index(p.actualStart),index(p.actualEnd)];
        });
        const min=Math.min(0,...slots.flat().filter(Number.isInteger));
        const count=Math.max(1,...slots.flat().filter(Number.isInteger))+1-min;
        const projected=slots.flat().filter(Number.isInteger);
        const firstSlot=Math.min(0,...projected),lastSlot=Math.max(0,...projected);
        const tick=i=>{
          const date=ready&&i>=0?D().shift(first.value,unit.value,i):'';
          return date?date.split('-').reverse().join('-'):t('Kolom','Column','Spalte')+' '+(i+1);
        };
        scale.textContent=ready&&firstSlot<0?first.value.split('-').reverse().join('-')+' · '+t('Eerdere datums links','Earlier dates on left','Frühere Termine links'):tick(firstSlot)+' – '+tick(lastSlot);
        const all=document.createDocumentFragment();
        rows.forEach((r,i)=>{
          const line=button(all,'','choose',()=>choose(i,false),'sv-line');
          line.dataset.visionRow=i;line.setAttribute('aria-pressed',String(selected===i));
          line.classList.toggle('sv-phase',!!r.group);line.classList.toggle('sv-omit',!r.include);
          const issue=!r.group&&closed(dates[i]);
          line.classList.toggle('sv-check',r.uncertain||!r.name.trim()||issue||touchesEdge(r));
          if(issue){line.title=problem('closed');line.classList.add('sv-closed');}
          const label=el(line,'span','sv-label',r.name||t('Naam invullen','Enter name','Name fehlt'));
          label.style.paddingLeft=Math.min(r.level*9,55)+'px';
          const track=el(line,'span','sv-track');
          track.style.backgroundSize=100/Math.min(count,36)+'% 100%';
          function bar(start,end,cls){
            if(r.group||!Number.isInteger(start)||!Number.isInteger(end)||end<start)return;
            const rect=el(track,'span',cls);
            rect.style.left=100*(start-min)/count+'%';rect.style.width=100*(end+1-start)/count+'%';
          }
          const [a,b,x,z]=slots[i];
          bar(a,b,'sv-plan');bar(x,z??x,'sv-real');
          el(line,'span','sv-percent',r.progress!=null&&!r.group?r.progress+'%':'');
        });
        list.replaceChildren(all);list.scrollTop=y;
        if(selectedButton)list.children[selected]?.focus({preventScroll:true});
      }
      function choose(i,scroll){
        if(!rows[i])return;
        selected=i;
        if(rows.length!==list.children.length)paint();
        for(const [j,l] of Array.from(list.children).entries())l.setAttribute('aria-pressed',String(j===i));
        const active=list.children[i];
        if(scroll)list.scrollTop=active.offsetTop-list.offsetTop-list.clientHeight/2+active.offsetHeight/2;
        mark(true);edit();
      }
      picture.onclick=e=>{
        const rect=picture.getBoundingClientRect(),at=c.y+c.h*(e.clientY-rect.top)/rect.height;
        const distance=r=>Math.abs(at-r.y-r.h/2);
        choose(rows.reduce((best,r,i)=>distance(r)<distance(rows[best])?i:best,0),true);
      };
      for(const field of [first,unit])field.onchange=()=>{reset();edit();paint();};
      for(const field of [project,projectNr])field.oninput=reset;
      include.onchange=()=>{rows[selected].include=include.checked;reset();paint();};
      name.oninput=()=>{rows[selected].name=name.value;reset();paint();};
      level.oninput=()=>{rows[selected].level=level.value===''?0:Number(level.value);reset();paint();};
      pct.oninput=()=>{rows[selected].progress=pct.value===''?null:Number(pct.value);reset();paint();};
      kind.onchange=()=>{
        const r=rows[selected];r.group=kind.value==='phase';
        reset();edit();paint();
      };
      for(const f of dateFields)f.onchange=()=>{rows[selected][f.dataset.vision]=f.value;reset();paint();};
      dialog.showModal();edit();paint();mark(false);
      if(!unit.value)unit.focus({preventScroll:true});else if(!first.value)first.focus({preventScroll:true});
    });
  }
  async function read(item,ocr,token,progress){
    const {canvas,chart}=item.vision;
    let data;
    try{if(!ocr)throw Error('OCR_UNAVAILABLE');data=await W.CWSVisionOCR.read(canvas,chart,ocr,token,progress);}
    catch(e){if(token.cancelled)throw e;data={textFailed:true,rows:chart.rows.map(r=>({...r,uncertain:true}))};}
    if(token.cancelled)return null;
    return review(item,data,token);
  }
  W.CWSVision=Object.freeze({inspect,suggest,read,review});
})(window);
