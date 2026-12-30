import {profile,bounds,selectIds,betweenAxes,compareModels} from './analysis.js';
import {parts,steps,processLinks,colorFor,midpoint,setTask,entityType,progressState} from './process.js';
import {effort,totals,csv} from './planning.js';
import {documentPanel,exportsPanel,save} from './records.js';
import {library,pickedFile} from './store-panel.js';
const icons={
  pointer:'M4 3l15 10-7 1-4 6z', box:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5M9 9l8 5-5 1-2 4z',
  search:'M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 5 6',
  slice:'M3 9l9-5 9 5-9 5zM3 13l9 5 9-5M4 17l8 4 8-4',
  measure:'M2 16L16 2l6 6L8 22zM6 12l3 3m0-6 2 2m1-5 3 3',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v6m0-10v1',
  menu:'M4 6h16M4 12h16M4 18h16',focus:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
  reset:'M4 10a8 8 0 1 1 2 8M4 4v6h6',eye:'M2 12Q12 -2 22 12 12 26 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
  tag:'M4 4h9l8 8-9 9-8-8zM9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0z',
  exit:'M6 6l12 12M6 18L18 6'
};
const names={schedule:['Bouwstand','Construction','Bauzustand'],phase:['Bronfasen','Model phases','Modellphasen'],material:['Materiaal','Material','Material'],steel:['Technisch','Technical','Technisch'],checks:['Eigen controle','My checks','Eigene Prüfung'],production:['Productie','Fabrication','Fertigung'],coating:['Conservering','Coating','Beschichtung'],transport:['Transport','Transport','Transport'],assembly:['Montage','Assembly','Montage'],revision:['Revisie','Revision','Revision']};
const titleMap={mark:['Merk','Mark','Position'],position:['Positie','Part number','Teilenummer'],profile:['Profiel','Profile','Profil'],phase:['Fase','Phase','Phase'],grid:['Stramien','Grid','Achse'],material:['Materiaal','Material','Material'],name:['Naam','Name','Name'],kg:['Gewicht','Weight','Gewicht'],length:['Lengte','Length','Länge'],id:['GUID / ID','GUID / ID','GUID / ID']};
const statuses={built:['Gereed','Done','Fertig'],active:['In uitvoering','In progress','In Arbeit'],soon:['Binnen 7 dagen','Within 7 days','Binnen 7 Tagen'],late:['Te laat','Late','Verspätet'],future:['Later','Later','Später'],review:['Ongekoppeld','Unlinked','Offen']};
const changes={added:['Toegevoegd','Added','Neu'],changed:['Gewijzigd','Changed','Geändert'],same:['Gelijk','Unchanged','Gleich'],removed:['Vervallen','Removed','Entfallen'],ambiguous:['Onzeker','Uncertain','Unklar']};
const changeColor={added:0x15936c,changed:0xee951f,same:0xb5c4d2,ambiguous:0x9a57dc,removed:0xd43a4d};
const ordered=arr=>[...new Set(arr.filter(Boolean))].sort((a,b)=>(''+a).localeCompare(''+b,'nl',{numeric:true}));
export function studio(env){
  const {host,body,canvas,node,btn,check,t,fmt,modal,paint,persist,api}=env;
  const message=(k,m=names)=>t(...m[k]);
  const keyName=k=>message(k,titleMap);
  const fields=o=>({...o,profile:profile(o),position:o.position||o.partMark,id:o.globalId||o.id,kg:o.kg==null?'':fmt(o.kg)+' kg',length:o.length==null?'':fmt(o.length*1000)+' mm'});
  let helper=false,outlines=false,sourceKey='';
  const reviewColors={checked:0x16865b,attention:0xd75421,open:0x2674cc};
  const checkNames={checked:['Gecontroleerd','Checked','Geprüft'],attention:['Aandacht nodig','Needs attention','Zu prüfen'],open:['Open','Open','Offen']};
  const sourceRows=o=>(o.sourceSets||[]).flat();
  function layers(grid,edges){
    helper=grid;outlines=edges;
    env.viewer.setHelperGrid(helper);env.viewer.setOutlines(outlines);
  }
  let chosen=new Set(),only=null,hidden=new Set(),tool='orbit',mode='schedule',panel,focusTask=false,stageLinks;
  let phases=[],phase='',phaseMode='free',groups=null,loop,clip=null,camera={},locked=false,modelBox,delta=null;
  let lastStates=new Map(),lastColors=new Map(),drawing=new Map(),currentAxes=[],rowsCache,items=new Map(),partView=false,subid='',layer='all';
  let labelFields=['mark'],scope='none',obscure=false,labelPoints=new Map(),raf=0,labelsQueued=false;
  const hud=node('div',body,null,'fs-hud'),strip=node('div',hud,null,'fs-strip');
  const labelLayer=node('div',canvas,null,'fs-labels');
  const status=node('div',hud,null,'fs-status');status.hidden=true;status.setAttribute('role','status');
  const scene=node('div',hud,null,'fs-scene'),cube=node('div',scene,null,'fs-cube');
  const rail=node('div',hud,null,'fs-rail');
  const modeSelect=node('select',strip,null,'fs-mode');modeSelect.setAttribute('aria-label',t('Kleurweergave','Display mode','Farbmodus'));
  for(const key of Object.keys(names))if(key!=='revision')node('option',modeSelect,message(key)).value=key;
  const phaseControls=node('div',hud,null,'fs-phases');phaseControls.hidden=true;
  const selection=node('div',hud,null,'fs-selection');selection.hidden=true;
  const summary=btn(selection,'',()=>properties());
  const toolButtons={};
  function icon(parent,k,label,handler,shortcut=''){
    const b=btn(parent,'',handler,'fs-icon');b.title=label+(shortcut?' · '+shortcut:'');b.setAttribute('aria-label',label);
    b.dataset.tool=k;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[k]);svg.append(path);b.append(svg);return b;
  }
  function field(parent,label,type,value,entries){
    const wrapper=node('label',parent,label,'fs-field'),input=node(type==='select'?'select':'input',wrapper);
    if(type==='select')for(const [id,title] of entries)node('option',input,title).value=id;
    else input.type=type;
    input.value=value;return input;
  }
  function stop(){clearInterval(loop);loop=null;phasePlay.textContent='▶';}
  function dismiss(){panel?.remove();panel=null;}
  function popup(title,anchor){
    dismiss();env.pause();
    const p=panel=node('section',hud,null,'fs-panel');
    const h=node('header',p);node('b',h,title);icon(h,'exit',t('Sluiten','Close','Schließen'),dismiss);
    const inner=node('div',p,null,'fs-inner');
    if(anchor&&body.clientWidth>760&&body.clientHeight>300){
      const r=body.getBoundingClientRect();
      p.style.left=Math.max(8,Math.min(canvas.clientWidth-274,anchor.x-r.left))+'px';
      p.style.top=Math.max(8,Math.min(body.clientHeight-305,anchor.y-r.top))+'px';
    }
    return inner;
  }
  function hint(txt){status.textContent=txt;status.hidden=!txt;}
  function setTool(key){
    tool=key;env.viewer?.mode(key);
    for(const [k,b] of Object.entries(toolButtons))b.setAttribute('aria-pressed',String(key===k));
    hint(key==='box'?t('Sleep een selectiekader','Drag a selection box','Auswahlrahmen ziehen'):key==='measure'?t('Kies twee meetpunten · indicatief','Choose two points · indicative','Zwei Punkte wählen · Richtwert'):'');
  }
  function showMode(key){
    stop();mode=key;modeSelect.value=key;
    phaseControls.hidden=key!=='phase';
    if(steps.includes(key)&&![...stageLinks(key).values()].some(x=>x.row))env.reveal();
    if(key==='phase'&&!phase)phase=phases[0]||'';
    phasePick.value=phase;
    paint();
  }
  modeSelect.onchange=()=>{dismiss();showMode(modeSelect.value);};
  function changePhase(step){
    if(!phases.length)return;
    const i=phases.indexOf(phase);
    phase=phases[(i+step+phases.length)%phases.length];phasePick.value=phase;
    if(phaseMode==='free'){phaseMode='single';phaseStyle.value=phaseMode;}
    paint();
  }
  btn(phaseControls,'‹',()=>changePhase(-1));
  const phasePlay=btn(phaseControls,'▶',()=>{
    if(loop){stop();return;}
    env.pause();phasePlay.textContent='Ⅱ';loop=setInterval(()=>{changePhase(1);if(phase===phases.at(-1))stop();},1350);
  });
  btn(phaseControls,'›',()=>changePhase(1));
  const phasePick=node('select',phaseControls);phasePick.setAttribute('aria-label',keyName('phase'));
  phasePick.onchange=()=>{phase=phasePick.value;changePhase(0);};
  const phaseStyle=node('select',phaseControls);
  for(const [key,text] of [['free',t('Vrij','Free','Frei')],['single',t('Huidige','Current','Aktuell')],['through',t('Tot en met','Through','Bis')]])node('option',phaseStyle,text).value=key;
  phaseStyle.onchange=()=>{phaseMode=phaseStyle.value;paint();};
  const overview=btn(phaseControls,'…',()=>phasePanel());overview.title=t('Fasen en groepen','Phases and groups','Phasen und Gruppen');
  function phaseOf(o){return env.data.proposals.get(o.id)||o.phase||'';}
  function setupPhases(){
    phases=ordered(env.data.objects.map(phaseOf));
    if(!phases.includes(phase))phase=phases[0]||'';
    phasePick.replaceChildren();
    for(const p of phases)node('option',phasePick,keyName('phase')+' '+p).value=p;
    phasePick.value=phase;phasePick.disabled=phasePlay.disabled=!phases.length;
  }
  function phasePanel(){
    const {body,foot,d}=modal(message('phase'));
    node('p',body,t('Bronvolgorde is geen montagevrijgave. Eigen groepen wijzigen de IFC niet.','Model order is not erection approval. Custom groups leave IFC unchanged.','Modellreihenfolge ist keine Montagefreigabe. Eigene Gruppen ändern die IFC nicht.'));
    const grouped=new Map();
    for(const o of env.data.objects){const key=phaseOf(o);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(o);}
    const list=node('div',body,null,'fs-list');
    const chosenPhases=new Set(groups||grouped.keys());
    const inputs=[];
    for(const p of [...phases,...(grouped.has('')?['']:[])]){
      const items=grouped.get(p),sum=totals(items,env.data.rate,env.data.unit);
      const line=node('div',list,null,'fs-row');
      const ch=check(line,(p||'—')+' · '+items.length+' · '+(sum.weighed?fmt(sum.kg)+' kg':'—'),chosenPhases.has(p),v=>{if(v)chosenPhases.add(p);else chosenPhases.delete(p);});
      inputs.push(ch);
      btn(line,t('Selecteer','Select','Auswählen'),()=>{d.close();groups=null;phase=p;phaseMode='free';phaseStyle.value='free';showMode('phase');choose(items.map(o=>o.id));});
    }
    for(const [text,yes] of [[t('Alles','All','Alle'),true],[t('Niets','None','Keine'),false]])btn(foot,text,()=>{for(const i of inputs)if(i.checked!==yes)i.click();});
    if(chosen.size){
      const input=field(body,t('Eigen fase voor selectie','Custom phase for selection','Eigene Phase für Auswahl'),'text','');input.maxLength=80;
      btn(body,t('Groep toekennen','Assign group','Gruppe zuweisen'),()=>{
        for(const id of chosen)if(input.value.trim())env.data.proposals.set(id,input.value.trim());else env.data.proposals.delete(id);
        groups=null;setupPhases();persist();d.close();showMode('phase');
      });
    }
    btn(foot,t('Toepassen','Apply','Übernehmen'),()=>{groups=chosenPhases.size===grouped.size?null:chosenPhases;d.close();phaseMode='free';phaseStyle.value='free';showMode('phase');},'fd-primary');
  }
  function choose(ids,additive=false,part=''){
    if(!additive)chosen.clear();
    for(const id of ids)if(env.index.has(id)){
      if(additive&&chosen.has(id))chosen.delete(id);else chosen.add(id);
    }
    subid=chosen.size===1&&chosen.has(items.get(part)?.parentId)?part:'';
    env.select([...chosen].at(-1)||'');paint();
    if(env.detached()){
      const links=stageLinks(mode);
      api.pick([...new Set([...chosen].map(id=>links.get(id)?.row?.id).filter(Boolean))]);
    }
  }
  const expanded=ids=>partView?[...items].filter(([,v])=>ids.has(v.parentId)).map(([k])=>k):[...ids];
  function focus(){if(chosen.size)env.viewer.focus(subid?[subid]:expanded(chosen));}
  function isolate(){if(chosen.size){only=new Set(chosen);hidden.clear();}dismiss();paint();focus();}
  function hide(){for(const id of chosen)hidden.add(id);dismiss();choose([]);}
  function reset(){
    dismiss();stop();only=null;hidden.clear();groups=null;phaseMode='free';phaseStyle.value='free';
    layer='all';scope='none';sourceKey='';layers(false,false);switchParts(false);
    setTool('orbit');clip=null;env.viewer.clip(null);hint('');locked=false;env.viewer.lockPivot(false);
    env.viewer.pivot(null);env.viewer.home();env.reveal();choose([]);
  }
  function pointAt(){
    const subset=subid?[items.get(subid)]:[...chosen].map(id=>env.index.get(id));
    if(subset.length)env.viewer.pivot(midpoint(bounds(subset)));
    dismiss();
  }
  function actions(parent){
    const functions=[
      [t('Zoom selectie','Fit selection','Auswahl einpassen'),focus],
      [t('Isoleer','Isolate','Isolieren'),isolate],[t('Verberg','Hide','Ausblenden'),hide],
      [t('Draaipunt op selectie','Pivot at selection','Drehpunkt auf Auswahl'),pointAt],
      [t('Taak koppelen','Link task','Aufgabe zuordnen'),linkTask],
      [t('Info','Details','Details'),properties],
      [t('Herstel alles','Reset all','Alles zurücksetzen'),reset]
    ];
    for(const [text,fn] of functions){const b=btn(parent,text,()=>{dismiss();fn();});b.disabled=!chosen.size&&fn!==reset;}
  }
  function switchParts(enable){
    if(partView===enable)return;
    if(!enable)layer='all';
    const view=env.viewer.camera();partView=enable;items.clear();subid='';
    if(partView){
      for(const o of env.data.objects)for(const part of parts(o)){
        const key='part-'+items.size;
        items.set(key,{...part,sourceId:part.id,id:key});
      }
    }
    env.viewer.load(enable?[...items.values()]:env.data.objects,currentAxes);
    env.viewer.restore(view);env.viewer.clip(clip);setTool('orbit');paint();
  }
  function selectPick(id,opt={}){
    dismiss();
    const key=partView&&items.has(id)?items.get(id).parentId:id;
    choose(key?[key]:[],opt.additive,partView?id:'');
    if(!env.detached()&&chosen.size===1&&key&&chosen.has(key)){
      const r=stageLinks(mode).get(key)?.row;
      if(r)api.pick(r.id);
    }
  }
  function choicePanel(at){
    const p=popup(t('Selectie','Selection','Auswahl')+' · '+chosen.size,at);
    actions(p);
    check(p,t('Los onderdeel kiezen','Select member parts','Einzelteil wählen'),partView,switchParts);
    check(p,t('Draaipunt vast','Lock pivot','Drehpunkt fixieren'),locked,v=>{locked=v;env.viewer.lockPivot(v);});
    check(p,t('Zoom bij taakselectie','Zoom to selected task','Aufgabe einpassen'),focusTask,v=>focusTask=v);
  }
  function cutPanel(){
    const p=popup(t('Doorsnede','Section','Schnitt'));
    const axis=field(p,t('Richting','Direction','Richtung'),'select',clip?.axis||'x',[['x','X'],['y','Y'],['z','Z']]);
    const v=node('input',p);v.type='range';v.step='any';
    const pos=field(p,t('Positie in m','Position in m','Position in m'),'number','0');pos.step='any';
    const reverse=check(p,t('Omkeren','Reverse','Umkehren'),!!clip?.reverse,()=>apply());
    function load(){
      const i='xyz'.indexOf(axis.value);
      v.min=pos.min=modelBox[i];v.max=pos.max=modelBox[i+3];
      v.value=clip?.axis===axis.value?clip.value:(+v.min + +v.max)/2;apply();
    }
    function apply(){
      pos.value=Number((+v.value).toFixed(5));clip={axis:axis.value,value:+v.value,reverse:reverse.checked};
      env.viewer.clip(clip);redrawLabels();
    }
    axis.onchange=load;v.oninput=apply;pos.onchange=()=>{v.value=pos.value;apply();};
    btn(p,t('Doorsnede uit','Clear section','Schnitt aus'),()=>{env.viewer.clip(clip=null);redrawLabels();dismiss();});
    load();
  }
  function find(){
    dismiss();
    const {d,body,foot,error}=modal(t('Zoeken en filteren','Search and filter','Suchen und filtern'),true);
    const all=env.data.objects;
    const search=field(body,t('Merk, profiel, positie of GUID','Mark, profile, position or GUID','Position, Profil oder GUID'),'search','');
    const filters=node('div',body,null,'fd-fields'),values={};
    const types={column:t('Kolommen','Columns','Stützen'),beam:t('Liggers','Beams','Träger'),brace:t('Windverbanden','Braces','Verbände'),clad:t('Beplating','Cladding','Verkleidung'),bolt:t('Bouten','Bolts','Schrauben'),plate:t('Platen','Plates','Platten'),void:t('Sparingen','Voids','Öffnungen'),other:t('Overig','Other','Sonstige')};
    let byParent;
    function populate(withParts){
      if(withParts&&!byParent)byParent=new Map(all.map(o=>[o.id,parts(o)]));
      const range=withParts?[...all,...[...byParent.values()].flat()]:all;
      for(const k of ['phase','profile','material','mark','kind']){
      const terms=ordered(range.map(o=>k==='profile'?profile(o):k==='kind'?entityType(o):o[k]));
      const options=[['',t('Alle','All','Alle')],...terms.slice(0,2000).map(v=>[v,k==='kind'?types[v]:v])];
      if(!values[k])values[k]=field(filters,k==='kind'?t('Soort','Category','Typ'):keyName(k),'select','',options);
      else{
        const prev=values[k].value;
        values[k].replaceChildren();
        for(const [key,title] of options)node('option',values[k],title).value=key;
        if(options.some(([key])=>String(key)===prev))values[k].value=prev;
      }
      }
    }
    populate(false);
    const axes=[['','—'],...currentAxes.map((a,i)=>[String(i),a.label+' · Z '+fmt(a.points[0][2])])];
    const left=field(filters,t('Tussen as','Between grid','Ab Achse'),'select','',axes);
    const right=field(filters,t('En as','And grid','Bis Achse'),'select','',axes);
    left.disabled=right.disabled=axes.length<3;
    const visible=check(filters,t('Alleen in beeld','Only visible','Nur sichtbar'),false,()=>{});
    const local=field(filters,message('checks'),'select','',[['',t('Alle','All','Alle')],...Object.keys(checkNames).map(k=>[k,message(k,checkNames)])]);
    const members=check(filters,t('Zoek ook in losse onderdelen','Include member parts','In Einzelteilen suchen'),false,populate);
    const sub=node('p',body),results=node('div',body,null,'fs-results');
    let ids,offset=0;
    const buttons=node('div',foot,null,'fs-flow');
    const prev=btn(buttons,'‹',()=>{offset-=60;page();}),next=btn(buttons,'›',()=>{offset+=60;page();});
    const add=btn(foot,t('Selecteren','Select','Auswählen'),()=>{d.close();env.reveal();choose(ids);});
    const narrow=btn(foot,t('Isoleren','Isolate','Isolieren'),()=>{d.close();env.reveal();choose(ids);isolate();},'fd-primary');
    const clear=btn(foot,t('Herstel','Restore','Zurücksetzen'),()=>{d.close();reset();});
    function page(){
      const selection=[...ids];
      results.replaceChildren();
      sub.textContent=ids.size+' / '+all.length+' · '+t('Stramienen op basis van het hart van de omhullende maat.','Grids use bounding-box centres.','Achsen nach Mittelpunkt der Hüllbox.');
      prev.disabled=offset<60;next.disabled=offset+60>=ids.size;add.disabled=narrow.disabled=!ids.size;
      for(const id of selection.slice(offset,offset+60)){
        const o=env.index.get(id);
        const b=btn(results,[o.mark,o.name,profile(o),o.phase&&keyName('phase')+' '+o.phase,o.material,id].filter(Boolean).join('  ·  '),()=>{
          d.close();only=null;hidden.delete(id);env.reveal();selectPick(id);focus();
        });
        b.title=id;
      }
    }
    function draw(){
      error.textContent='';offset=0;
      const params={query:search.value};
      for(const k of ['phase','mark','profile','material'])params[k]=values[k].value;
      const valid=o=>!values.kind.value||entityType(o)===values.kind.value;
      ids=selectIds(all.filter(valid),params);
      if(members.checked)for(const o of all)if(!ids.has(o.id)&&selectIds(byParent.get(o.id).filter(valid),params).size)ids.add(o.id);
      if(local.value)for(const id of ids)if(env.data.checks.get(id)?.status!==local.value)ids.delete(id);
      if(visible.checked)for(const id of ids)if(lastStates.get(id)==='hidden')ids.delete(id);
      if(left.value!==''||right.value!=='')try{
        const inside=betweenAxes(all,currentAxes[left.value],currentAxes[right.value]);
        for(const id of ids)if(!inside.has(id))ids.delete(id);
      }catch(e){ids.clear();error.textContent=e.message;}
      page();
    }
    search.oninput=filters.onchange=draw;draw();search.focus();
  }
  function properties(){
    dismiss();const p=popup(t('Eigenschappen','Properties','Eigenschaften'));
    const o=env.index.get(env.selected);
    if(!o){node('p',p,t('Selecteer een onderdeel in het model.','Pick a part in the model.','Bauteil im Modell wählen.'));return;}
    const source=subid?items.get(subid):o;
    const values=fields(source);
    if(subid)values.id=source.sourceId;
    node('b',p,(subid?t('Onderdeel','Part','Teil'):t('Samenstelling','Assembly','Baugruppe'))+' · '+(o.mark||o.id));
    const list=node('dl',p);
    function line(k,v){if(v!==''&&v!=null){node('dt',list,k);node('dd',list,String(v));}}
    for(const k of Object.keys(titleMap))line(keyName(k),values[k]);
    line(t('Gebouw','Building','Gebäude'),source.building);
    line(t('Verdieping','Storey','Geschoss'),source.storey);
    line('Zone',source.zone);
    if(source.area!=null)line(t('Oppervlak','Area','Fläche'),fmt(source.area)+' m²');
    if(source.volume!=null)line(t('Inhoud','Volume','Volumen'),fmt(source.volume)+' m³');
    for(const task of source.ifcTasks||[])line('IFC',[task.name,task.start,task.end].filter(Boolean).join(' · '));
    line('IFC Tag',source.tag);line('STEP ID',source.expressId&&'#'+source.expressId);
    if(subid)line(t('Samenstelling','Assembly','Baugruppe'),o.id);
    const raw=sourceRows(source);
    if(raw.length){
      const section=node('details',p);
      node('summary',section,t('IFC-bronvelden','IFC source properties','IFC-Quellfelder')+' · '+raw.length);
      const table=node('dl',section);
      for(const [name,value] of raw){node('dt',table,name);node('dd',table,value);}
    }
    const work=effort(o,env.data.rate,env.data.unit);
    line(t('Arbeid','Labour','Arbeit'),work.hours==null?'—':(work.source==='estimate'?'≈ ':'')+fmt(work.hours)+' h');
    if(chosen.size>1){
      const sum=totals([...chosen].map(id=>env.index.get(id)),env.data.rate,env.data.unit);
      line(t('Selectie','Selection','Auswahl'),chosen.size+' · '+fmt(sum.kg)+' kg · '+(sum.estimates?'≈ ':'')+fmt(sum.hours)+' h'+(sum.unknown?' + ?':''));
    }
    for(const k of ['schedule',...steps]){
      const stage=stageLinks(k).get(o.id)?.row;
      if(!stage){if(k!=='schedule')line(message(k),'—');continue;}
      const b=btn(p,message(k)+' · '+stage.name+' · '+(stage.start||'—')+' – '+(stage.end||'—')+' · '+message(progressState(stage,env.date,env.actual),statuses),()=>{
        dismiss();showMode(k);api.pick(stage.id);env.goto(stage.start||env.date);
      });b.classList.add('fs-wrap');
    }
    const subparts=parts(o);
    if(subparts.length>1||o.meshes.some(m=>m.member)){
      const reg=node('details',p);
      node('summary',reg,t('Onderdeelregister','Parts register','Einzelteilliste')+' · '+subparts.length);
      const rows=node('div',reg,null,'fs-register');
      let offset=0;
      function page(){
        for(const m of subparts.slice(offset,offset+80)){
          const b=btn(rows,[m.mark,m.name,profile(m),m.material].filter(Boolean).join(' · ')||m.id,()=>{
            switchParts(true);
            const found=[...items].find(([,v])=>v.parentId===o.id&&v.sourceId===m.id);
            if(found){choose([o.id],false,found[0]);focus();properties();}
          });b.title=m.id;
        }
        offset+=80;
        if(offset<subparts.length){const more=btn(rows,t('Meer tonen','Show more','Mehr anzeigen'),()=>{more.remove();page();});}
      }
      reg.ontoggle=()=>{if(reg.open&&!offset)page();};
    }
    const entry=env.data.checks.get(o.id);
    btn(p,message('checks')+(entry?.status?' · '+message(entry.status,checkNames):''),()=>checkPanel(o)).id='fs-localcheck';
    const attached=env.data.documents.filter(doc=>doc.ids.includes(o.id)||doc.phase&&doc.phase===phaseOf(o));
    if(attached.length)btn(p,'PDF · '+attached.length,()=>{dismiss();documents();});
    btn(p,partView?t('Naar samenstelling','To assembly','Zur Baugruppe'):t('Losse onderdelen','Individual parts','Einzelteile'),()=>{switchParts(!partView);focus();dismiss();});
    actions(p);
  }
  function checkPanel(o){
    const {d,body,foot}=modal(message('checks')+' · '+(o.mark||o.id));
    const record=env.data.checks.get(o.id);
    node('p',body,t('Deze controle geldt voor één samenstelling en blijft lokaal. Zet bewaren op dit apparaat aan om de controle na afsluiten te behouden. De taakvoortgang blijft gelijk.','This check covers one assembly and stays local. Enable local storage to keep it after closing. Task progress stays unchanged.','Lokale Prüfung einer Baugruppe. Für dauerhafte Speicherung die lokale Kopie aktivieren. Der Aufgabenfortschritt bleibt gleich.'));
    node('b',body,o.id);
    const state=field(body,t('Status','Status','Status'),'select',record?.status||'',[['','—'],...['open','checked','attention'].map(k=>[k,message(k,checkNames)])]);
    const note=node('textarea',node('label',body,t('Eigen opmerking','My note','Eigene Notiz'),'fs-field'));
    note.maxLength=2000;note.rows=4;note.value=record?.note||'';
    btn(foot,t('Opslaan','Save','Speichern'),()=>{
      if(note.value.trim()||state.value)env.data.checks.set(o.id,{status:state.value,note:note.value.trim()});else env.data.checks.delete(o.id);
      persist();d.close();paint();
    },'fd-primary');
  }
  function linkTask(){
    if(!chosen.size)return;
    const {d,body,foot,error}=modal(t('Selectie aan taak koppelen','Link selection to task','Auswahl zuordnen'));
    const source=env.ctx.preview?[]:env.ctx.rows.filter(r=>!r.milestone&&r.type!=='summary'&&r.type!=='milestone');
    const target=field(body,t('Bewerking','Operation','Arbeitsgang'),'select',steps.includes(mode)?mode:'schedule',['schedule',...steps].map(k=>[k,message(k)]));
    const task=field(body,t('Planningstaak','Schedule task','Aufgabe'),'select','',[
      ['','—'],['auto',t('Automatisch','Automatic','Automatisch')],['exclude',t('Uitsluiten','Exclude','Ausschließen')],
      ...source.map(r=>['id:'+r.id,[r.path,r.name,r.start].filter(Boolean).join(' · ')])
    ]);
    const metrics=totals([...chosen].map(id=>env.index.get(id)),env.data.rate,env.data.unit);
    node('p',body,chosen.size+' × '+t('hele samenstellingen','whole assemblies','ganze Baugruppen')+' · '+(metrics.weighed?fmt(metrics.kg)+' kg':'—'));
    node('p',body,t('Toepassen vervangt de koppeling voor deze bewerking. De taakuren blijven gelijk.','Apply replaces links for this operation. Task hours remain unchanged.','Übernehmen ersetzt die Zuordnung dieses Arbeitsgangs. Die Stunden bleiben unverändert.'));
    btn(foot,t('Toepassen','Apply','Übernehmen'),()=>{
      if(!task.value)return error.textContent=t('Kies een taak.','Select a task.','Aufgabe wählen.');
      const manual=target.value==='schedule'?env.data.manual:env.data.stages[target.value];
      setTask(manual,chosen,task.value==='auto'?null:task.value==='exclude'?'':task.value.slice(3));
      env.rebuild();persist();d.close();env.reveal();showMode(target.value);
    },'fd-primary');
    if(env.ctx.editable)btn(body,t('Bewerkingen inplannen','Schedule operations','Arbeitsgänge planen'),()=>{d.close();workPlan();});
  }
  function workPlan(){
    if(!chosen.size||!env.ctx.editable)return;
    const {d,body,foot,error}=modal(t('Werkvolgorde','Process sequence','Arbeitsfolge'));
    const targets=new Set(chosen);
    node('p',body,targets.size+' × '+t('samenstellingen. Nieuwe taken komen na elkaar volgens de werkweek. Controleer uren en afdeling voor je toevoegt.','assemblies. New tasks use successive workdays. Check hours and department before saving.','Baugruppen. Neue Aufgaben verwenden aufeinanderfolgende Werktage. Stunden und Abteilung prüfen.'));
    const title=field(body,t('Werkpakket','Work package','Arbeitspaket'),'text',env.index.get(env.selected)?.mark||env.ctx.project);title.maxLength=110;
    const start=field(body,t('Start','Start','Beginn'),'date',env.date);
    const fields=steps.map(k=>{
      const row=node('div',body,null,'fs-row');
      const toggle=check(row,message(k),true,()=>{});
      const hours=field(row,t('Uren','Hours','Stunden'),'number','');hours.min=0;hours.max=1e6;hours.step='any';
      const duration=field(row,t('Werkdagen','Workdays','Arbeitstage'),'number','1');duration.min=1;duration.max=3650;
      return {k,toggle,hours,duration};
    });
    const mount=check(body,t('Montage bepaalt de bouwstand','Assembly controls construction state','Montage bestimmt Bauzustand'),true,()=>{});
    const out=node('p',body);
    function preview(commit=false){
      error.textContent='';out.textContent='';
      const chosenSteps=fields.filter(x=>x.toggle.checked);
      const specs=chosenSteps.map(({k,hours,duration})=>({name:message(k)+' · '+title.value.trim(),hours:+hours.value,workdays:+duration.value,note:'4D · '+targets.size+' × '+message(k)}));
      try{
        if(!title.value.trim()||!specs.length||chosenSteps.some(x=>!x.hours.value||!x.hours.checkValidity()||!x.duration.value||!x.duration.checkValidity()))throw Error(t('Vul de uren per gekozen bewerking in.','Enter hours for each selected operation.','Stunden je Arbeitsgang eingeben.'));
        if(!start.value||!start.checkValidity())throw Error(t('Kies een startdatum.','Select a start date.','Startdatum auswählen.'));
        const rows=api.plan(env.ctx.scope,specs,start.value,commit);
        if(!commit){out.textContent=rows.map(r=>r.name+' · '+r.start+' – '+r.end+' · '+r.department).join('\n');return;}
        rows.forEach((r,i)=>{
          const k=chosenSteps[i].k;
          setTask(env.data.stages[k],targets,String(r.id));
          if(mount.checked&&k==='assembly')setTask(env.data.manual,targets,String(r.id));
        });
        env.rebuild();persist();d.close();env.reveal();showMode(chosenSteps[0].k);
      }catch(e){error.textContent=e.message;}
    }
    body.oninput=body.onchange=()=>preview();
    btn(foot,t('Taken toevoegen','Append tasks','Aufgaben anlegen'),()=>preview(true),'fd-primary');
  }
  function labelPanel(){
    const p=popup(t('Tekst in 3D','3D labels','3D-Beschriftung'));
    const type=field(p,t('Bereik','Scope','Bereich'),'select',scope,[
      ['none',t('Uit','Off','Aus')],['auto',t('Automatisch','Automatic','Automatisch')],['selected',t('Selectie','Selection','Auswahl')],['phase',message('phase')],['visible',t('Meer labels','More labels','Mehr Beschriftungen')]
    ]);
    type.onchange=()=>{scope=type.value;redrawLabels();};
    for(const k of Object.keys(titleMap)){
      check(p,keyName(k),labelFields.includes(k),enabled=>{
        labelFields=enabled?[...labelFields,k]:labelFields.filter(f=>f!==k);
        if(enabled&&scope==='none'){scope='auto';type.value=scope;}redrawLabels();
      });
    }
    const keys=new Set();
    for(const o of (partView?items:env.index).values()){
      for(const set of o.sourceSets||[])for(const [k] of set)if(keys.size<1000)keys.add(k);
      if(keys.size>=1000)break;
    }
    if(keys.size){
      const extra=field(p,t('Extra IFC-bronveld','Extra IFC field','Zusätzliches IFC-Feld'),'select',sourceKey,[['','—'],...[...keys].sort().map(k=>[k,k])]);
      extra.onchange=()=>{sourceKey=extra.value;if(sourceKey&&scope==='none')scope=type.value='auto';redrawLabels();};
    }
    check(p,t('Tekst achter objecten verbergen','Hide occluded labels','Verdeckte Labels ausblenden'),obscure,v=>{obscure=v;redrawLabels();});
  }
  function redrawLabels(){
    if(labelsQueued)return;
    labelsQueued=true;
    raf=keyDocument.defaultView.requestAnimationFrame(()=>{
      labelsQueued=false;labelLayer.replaceChildren();
      if(!env.viewer||!env.data||scope==='none'||host.hidden||(!labelFields.length&&!sourceKey))return;
      const small=canvas.clientWidth<700,limit=scope==='visible'?(small?40:160):(small?12:45);
      const shown=[],orderedObjects=partView?items:env.index;
      let attempts=0;
      for(const [id,o] of orderedObjects){
        const owner=partView?o.parentId:id;
        if(!drawing.has(id)||drawing.get(id)==='hidden'||scope==='selected'&&!chosen.has(owner)||scope==='phase'&&phaseOf(env.index.get(owner))!==phase)continue;
        if(++attempts>2000||shown.length>=limit)break;
        if(!labelPoints.has(id))labelPoints.set(id,midpoint(bounds([o])));
        const point=labelPoints.get(id);
        const screen=env.viewer.project(point);
        if(!screen)continue;
        const [x,y]=screen;
        if(x<22||x>canvas.clientWidth-22||y<30||y>canvas.clientHeight-18)continue;
        const props=fields(o);if(o.sourceId)props.id=o.sourceId;
        const lines=labelFields.map(k=>props[k]);
        if(sourceKey)lines.push(...sourceRows(o).filter(([k])=>k===sourceKey).map(([,v])=>v));
        const text=lines.filter(Boolean).join(' · ');
        if(!text)continue;
        const width=Math.min(210,text.length*6+14);
        if(shown.some(r=>Math.abs(x-r.x)<(width+r.width)/2&&Math.abs(y-r.y)<20))continue;
        if(obscure&&env.viewer.occluded(point,id))continue;
        shown.push({x,y,width});
        const e=node('span',labelLayer,text);e.title=text;e.style.left=x+'px';e.style.top=y+'px';
      }
    });
  }
  function bookmarkPanel(){
    const {d,body,foot,error}=modal(t('Opgeslagen aanzichten','Saved views','Gespeicherte Ansichten'));
    const marks=env.data.bookmarks;
    const name=field(body,keyName('name'),'text',message(mode)+' · '+env.date);name.maxLength=80;
    const list=node('div',body,null,'fs-list');
    function restore(b){
      if(b.mode){
        only=b.only?new Set(b.only):null;hidden=new Set(b.hidden||[]);groups=b.groups?new Set(b.groups):null;
        phase=b.phase;phaseMode=phaseStyle.value=b.phaseMode;scope=b.scope;labelFields=b.labelFields.slice();clip=b.clip;
        layer=b.layer||'all';sourceKey=b.sourceKey||'';switchParts(!!b.partView);layers(!!b.helper,!!b.outlines);
        env.viewer.clip(clip);showMode(b.mode==='revision'&&!delta?'schedule':b.mode);
        env.restoreTime(b.time);
      }
      env.viewer.restore(b.camera);d.close();
    }
    function draw(){
      list.replaceChildren();
      marks.forEach((b,i)=>{
        const row=node('div',list,null,'fs-row');
        btn(row,b.name,()=>restore(b));
        btn(row,'×',()=>{marks.splice(i,1);draw();persist();}).title=t('Verwijder','Remove','Entfernen');
      });
    }
    draw();
    btn(foot,t('Opslaan','Save','Speichern'),()=>{
      if(!name.value.trim()||marks.length>=10){error.textContent=t('Gebruik een naam. Maximaal 10 beelden.','Use a name. Up to 10 views.','Name erforderlich. Maximal 10 Ansichten.');return;}
      marks.push({name:name.value.trim(),camera:env.viewer.camera(),clip,phase,phaseMode,mode,layer,sourceKey,partView,helper,outlines,only:only?[...only]:null,hidden:[...hidden],groups:groups?[...groups]:null,scope,labelFields:[...labelFields],time:env.time()});
      draw();persist();name.value='';
    },'fd-primary');
    btn(body,t('Camera’s naar JSON','Export cameras','Kameras exportieren'),()=>save(new Blob([JSON.stringify({name:env.data.filename,views:marks.map(({name,camera})=>({name,camera}))})],{type:'application/json'}),'CWS-4D-camera.json'));
    const input=field(body,t('Camera’s uit JSON','Import cameras','Kameras importieren'),'file','');input.accept='.json';
    input.onchange=async()=>{
      try{
        const file=input.files[0];if(!file)return;
        if(file.size>65536)throw Error('64 KiB');
        const parsed=JSON.parse(await file.text());
        if(parsed.name!==env.data.filename||!Array.isArray(parsed.views)||parsed.views.length+marks.length>10)throw Error('Model / 10');
        const validated=parsed.views.map(({name,camera:c})=>{
          const {yaw,tilt,zoom,x,y,pivot}=c;
          if(typeof name!=='string'||!name.trim()||name.length>80||![yaw,tilt,zoom,x,y].every(Number.isFinite)||!Array.isArray(pivot)||pivot.length!==3||!pivot.every(Number.isFinite))throw Error('Camera');
          return {name,camera:{yaw,tilt,zoom,x,y,pivot}};
        });
        if(d.open){marks.push(...validated);draw();persist();}
      }catch(e){error.textContent=e.message;}
    };
  }
  function changeView(previous){
    const comparison=compareModels(previous.objects,env.data.objects);
    const last=new Map(previous.objects.map(o=>[o.id,o]));
    delta={...comparison,older:previous.filename,oldObjects:[...comparison.removed].map(id=>last.get(id)),list:new Map()};
    for(const k of ['added','changed','same','ambiguous'])for(const id of comparison[k])delta.list.set(id,k);
    if(!modeSelect.querySelector('[value=revision]'))node('option',modeSelect,message('revision')).value='revision';
    if(partView)switchParts(false);
    hidden.clear();only=null;env.reveal();choose([]);showMode('revision');revisionPanel();
  }
  function revisions(){
    const {body,foot,error,d}=modal(t('Vergelijk met eerdere versie','Compare with previous version','Mit früherer Version vergleichen'));
    node('p',body,t('Het geopende model geldt als de nieuwe versie. Controleer of beide exports hetzelfde nulpunt en hetzelfde modelbereik gebruiken.','The open model is the new version. Check that the origin and model scope are the same.','Das offene Modell ist die neue Version. Ursprung und Modellumfang prüfen.'));
    const file=field(body,t('Eerder model','Earlier model','Früheres Modell'),'file','');file.accept='.ifc,.rvt,.stp,.step,.json';
    const csv=field(body,t('Eerdere stuklijst · optioneel','Previous CSV · optional','Frühere CSV · optional'),'file','');csv.accept='.csv';
    const modelFile=pickedFile(file),partsFile=pickedFile(csv,true);
    const progress=node('progress',body);progress.hidden=true;
    const abort=new AbortController();d.addEventListener('close',()=>abort.abort(),{once:true});
    const go=btn(foot,t('Vergelijken','Compare','Vergleichen'),async()=>{
      if(!file.files[0])return file.click();
      progress.hidden=false;file.disabled=csv.disabled=go.disabled=true;
      try{
        const {decode}=await import('./store-panel.js');
        const [modelInput,partsInput]=await Promise.all([modelFile(),partsFile()]);
        if(!d.open)return;
        const model=await decode(modelInput,partsInput,v=>progress.value=v,abort.signal);
        if(d.open){model.filename=modelInput.name;d.close();changeView(model);}
      }catch(e){error.textContent=e.message;}
      finally{file.disabled=csv.disabled=go.disabled=false;progress.hidden=true;}
    },'fd-primary');go.id='fs-compare';
    if(delta)btn(body,t('Laatste vergelijking','Last comparison','Letzter Vergleich'),()=>{d.close();showMode('revision');revisionPanel();});
  }
  function revisionPanel(){
    const p=popup(message('revision'));
    node('p',p,delta.older+' → '+env.data.filename);
    for(const k of Object.keys(changes)){
      const b=btn(p,message(k,changes)+' · '+delta[k].size,()=>{
        if(k==='removed'){
          const {body}=modal(message(k,changes));dismiss();
          for(const o of delta.oldObjects)node('p',body,[o.mark,o.name,profile(o),o.phase,o.id].filter(Boolean).join(' · '));
        }else{choose(delta[k]);isolate();}
      });
      b.disabled=!delta[k].size;b.style.borderLeft='5px solid #'+changeColor[k].toString(16).padStart(6,'0');
    }
    node('p',p,t('Vervallen onderdelen staan in de lijst. Onzekere overeenkomsten vragen controle.','Removed parts are listed. Review uncertain matches.','Entfallene Teile sind aufgelistet. Unklare Treffer prüfen.'));
    if(env.assist&&env.ctx.editable)btn(p,t('Planning bijwerken','Update schedule','Plan aktualisieren'),()=>env.assist('update',null,delta),'fd-primary');
    btn(p,t('Alles tonen','Show all','Alles zeigen'),()=>{only=null;hidden.clear();choose([]);});
    btn(p,'CSV',()=>{
      const rows=[['Status','Merk','Fase','ID','Vorige ID']];
      for(const [id,k] of delta.list){const o=env.index.get(id);rows.push([message(k,changes),o.mark,o.phase,id,delta.oldByNew.get(id)]);}
      for(const o of delta.oldObjects)rows.push([message('removed',changes),o.mark,o.phase,'',o.id]);
      save(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}),'CWS-4D-revisie.csv');
    });
    btn(p,t('Vergelijking sluiten','Close comparison','Vergleich schließen'),()=>{
      dismiss();delta=null;modeSelect.querySelector('[value=revision]')?.remove();only=null;choose([]);showMode('schedule');
    });
  }
  const documents=()=>documentPanel(env,chosen,env.selected?phaseOf(env.index.get(env.selected)):phase);
  function menu(){
    const p=popup(t('Modelgereedschap','Model tools','Modellwerkzeuge'));
    const entry=(id,text,fn,disabled=false)=>{
      const b=btn(p,text,()=>{dismiss();fn();});b.id='fs-'+id;b.disabled=disabled;
    };
    entry('find',t('Zoeken en filteren','Search and filter','Suchen und filtern'),find);
    entry('select',t('Selectie en draaipunt','Selection and pivot','Auswahl und Drehpunkt'),choicePanel);
    if(env.assist&&env.ctx.editable)entry('generate',t('Planning genereren','Generate schedule','Plan erstellen'),()=>env.assist('auto',new Set(chosen),delta));
    entry('process',t('Werkvolgorde plannen','Schedule operations','Arbeitsfolge planen'),workPlan,!chosen.size||!env.ctx.editable);
    entry('phases',t('Fasen en groepen','Phases and groups','Phasen und Gruppen'),phasePanel);
    entry('labels',t('Tekst in 3D','3D labels','3D-Beschriftung'),labelPanel);
    entry('cut',t('Doorsnede','Section','Schnitt'),cutPanel);
    entry('measure',t('Meten','Measure','Messen'),()=>setTool(tool==='measure'?'orbit':'measure'));
    entry('box',t('Selectiekader','Selection box','Auswahlrahmen'),()=>setTool(tool==='box'?'orbit':'box'));
    entry('views',t('Aanzichten bewaren','Save views','Ansichten speichern'),bookmarkPanel);
    entry('revision',t('Revisies vergelijken','Compare revisions','Versionen vergleichen'),revisions);
    entry('pdf',t('PDF’s koppelen','Attach PDFs','PDFs zuordnen'),documents);
    entry('export',t('Afbeelding, video en offline HTML','Image, video and offline HTML','Bild, Video und Offline-HTML'),()=>exportsPanel(env));
    if(env.canStore())entry('cloud',t('Projectmodellen','Project models','Projektmodelle'),()=>library(env,changeView));
    check(p,t('Metrisch hulpraster','Metric reference grid','Metrisches Hilfsraster'),helper,v=>layers(v,outlines));
    check(p,t('Selectiecontouren','Selection outlines','Auswahlumrisse'),outlines,v=>layers(helper,v));
    entry('restore',t('Alles herstellen','Reset all','Alles zurücksetzen'),reset);
    check(p,t('Los onderdeel kiezen','Select member parts','Einzelteil wählen'),partView,switchParts);
    const details=field(p,t('Bouten en sparingen','Bolts and voids','Schrauben und Öffnungen'),'select',layer,[
      ['all',t('Alles','All','Alle')],['solid',t('Zonder bouten en gaten','No bolts or holes','Ohne Schrauben und Löcher')],['selection',t('Details bij selectie','Details on selection','Details bei Auswahl')]
    ]);
    details.onchange=()=>{layer=details.value;if(layer!=='all'&&!partView)switchParts(true);paint();};
    node('p',p,t('Dubbelklik voor het draaipunt. Ctrl of ⌘ voor meer onderdelen. Houd op een telefoon een onderdeel ingedrukt voor acties. Spatie herstelt het beeld.','Double-click to pivot. Ctrl or ⌘ adds parts. Long press for actions. Space resets the view.','Doppelklick für Drehpunkt. Strg oder ⌘ für Mehrfachauswahl. Lang drücken für Aktionen. Leertaste setzt zurück.'));
  }
  function orientation(){
    const p=popup(t('Aanzichten','Views','Ansichten'));
    btn(p,t('Inzoomen +','Zoom in +','Vergrößern +'),()=>env.viewer.zoom(1.25));
    btn(p,t('Uitzoomen −','Zoom out −','Verkleinern −'),()=>env.viewer.zoom(.8));
    for(const [name,text] of faces)btn(p,text,()=>{env.viewer.view(name);dismiss();});
    btn(p,'3D',()=>{env.viewer.view('iso');dismiss();});
    btn(p,t('Aanzichten bewaren','Save views','Ansichten speichern'),()=>{dismiss();bookmarkPanel();});
  }
  const faces=[['front',t('Voor','Front','Vorne')],['back',t('Achter','Back','Hinten')],['left',t('Links','Left','Links')],['right',t('Rechts','Right','Rechts')],['top',t('Boven','Top','Oben')],['bottom',t('Onder','Bottom','Unten')]];
  for(const [key,text] of faces){
    const b=node('button',cube,text);b.type='button';b.dataset.face=key;b.onclick=()=>env.viewer.view(key);
  }
  const nav=btn(scene,'▾',orientation);nav.title=t('Aanzichten','Views','Ansichten');
  const menuBtn=icon(strip,'menu',t('Gereedschap','Tools','Werkzeuge'),menu);menuBtn.id='fs-menu';
  const resetBtn=icon(strip,'reset',t('Alles herstellen','Reset all','Alles zurücksetzen'),reset,'Space');
  icon(rail,'search',t('Zoeken en filteren','Search and filter','Suchen und filtern'),find);
  for(const [key,text] of [['box',t('Selectiekader','Selection box','Auswahlrahmen')],['measure',t('Meten','Measure','Messen')]]){
    toolButtons[key]=icon(rail,key,text,()=>{dismiss();setTool(key===tool?'orbit':key);});
  }
  icon(rail,'slice',t('Doorsnede','Section','Schnitt'),cutPanel);
  icon(rail,'tag',t('Tekst in 3D','3D labels','3D-Beschriftung'),labelPanel);
  icon(rail,'info',t('Eigenschappen','Properties','Eigenschaften'),properties);
  icon(selection,'focus',t('Zoom selectie','Fit selection','Auswahl einpassen'),focus);
  icon(selection,'eye',t('Selectie en koppeling','Selection and linking','Auswahl und Zuordnung'),()=>choicePanel());
  icon(selection,'exit',t('Wis selectie','Deselect','Auswahl löschen'),()=>choose([]));
  function keyboard(e){
    if(host.hidden||keyDocument.querySelector('dialog[open]')||e.target.closest?.('input,button,select,textarea,[contenteditable=true]'))return;
    if(e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();reset();}
    if(e.key==='Escape'&&(panel||tool!=='orbit'||chosen.size)){
      e.preventDefault();e.stopImmediatePropagation();dismiss();setTool('orbit');choose([]);
    }
  }
  let keyDocument=host.ownerDocument;
  keyDocument.addEventListener('keydown',keyboard,true);
  function forgetDocument(){
    keyDocument.defaultView?.cancelAnimationFrame(raf);labelsQueued=false;
    keyDocument.removeEventListener('keydown',keyboard,true);
  }
  function viewState(states){
    const colors=new Map();
    const phaseIndex=phases.indexOf(phase);
    for(const [id,o] of env.index){
      const p=phaseOf(o);
      let value=states.get(id);
      if(mode==='phase'){
        const show=phaseMode==='free'||(phaseMode==='through'?p&&phases.indexOf(p)<=phaseIndex:p===phase);
        value=show?'built':env.future?'future':'hidden';
        if(show)colors.set(id,phaseMode==='through'&&p!==phase?0x9cadbd:colorFor(p));
      }else if(mode==='checks'){
        colors.set(id,reviewColors[env.data.checks.get(id)?.status]||0xb6c1d0);value='built';
      }else if(mode==='revision'&&delta){
        colors.set(id,changeColor[delta.list.get(id)]||0xb5c4d2);value='built';
      }else if(mode==='steel'||mode==='material'){
        colors.set(id,mode==='steel'?0x566e86:colorFor(o.material));value='built';
      }
      if(only&&!only.has(id)||hidden.has(id)||groups&&!groups.has(p))value='hidden';
      if(layer!=='all'&&['bolt','void'].includes(entityType(o))&&!(layer==='selection'&&chosen.has(id)))value='hidden';
      states.set(id,value);
    }
    lastStates=states;lastColors=colors;drawing=states;
    if(partView){
      const subs=new Map(),swatches=new Map();
      for(const [id,o] of items){
        const owner=o.parentId;
        let s=states.get(owner);
        if(layer!=='all'&&['bolt','void'].includes(entityType(o))&&!(layer==='selection'&&chosen.has(owner)))s='hidden';
        subs.set(id,s);
        if(colors.has(owner))swatches.set(id,mode==='material'?colorFor(o.material):colors.get(owner));
      }
      drawing=subs;env.viewer.update(subs,subid,subid?new Set([subid]):new Set(expanded(chosen)),swatches);
    }else env.viewer.update(states,env.selected,chosen,colors);
    selection.hidden=!chosen.size;summary.textContent=chosen.size+' × '+(env.index.get(env.selected)?.mark||t('Selectie','Selection','Auswahl'));
    resetBtn.classList.toggle('fd-primary',!!only||hidden.size>0||!!groups||!!clip||layer!=='all'||partView);
    redrawLabels();
    const caption=mode==='checks'?message(mode)+' · '+t('groen gecontroleerd, oranje aandacht, blauw open','green checked, orange attention, blue open','grün geprüft, orange prüfen, blau offen'):message(mode);
    return {special:['phase','material','steel','revision','checks'].includes(mode),name:caption,visible:[...states.values()].filter(x=>x!=='hidden').length};
  }
  const handlers={
    box(ids,additive){const set=new Set(ids.map(id=>partView?items.get(id)?.parentId:id));choose(set,additive);setTool('orbit');},
    context(id,x,y){
      if(id&&!chosen.has(partView?items.get(id)?.parentId:id))selectPick(id);
      choicePanel({x,y});
    },
    measure({a,b,distance}){hint(b?fmt(distance*1000)+' mm · ΔXYZ '+b.map((v,i)=>fmt((v-a[i])*1000)).join(' / ')+' mm':t('Kies het tweede punt','Select second point','Zweiten Punkt wählen'));},
    camera(c){camera=c;cube.style.transform='rotateX('+(-c.tilt)+'deg) rotateY('+(-c.yaw)+'deg)';redrawLabels();}
  };
  Object.assign(env,{labels:labelLayer,settings:()=>({stage:mode,phase,phaseMode,colors:lastColors,proposals:env.data.proposals,labelFields,labels:scope!=='none',grids:env.grids,clip})});
  Object.defineProperties(env,{states:{get:()=>lastStates},links:{get:()=>stageLinks(mode)}});
  return {handlers,selectPick,viewState,stop,dismiss,
    compare(previous){return compareModels(previous.objects,env.data.objects);},
    scheduleView(){only=null;hidden.clear();choose([]);showMode('schedule');},
    load(){
      stop();dismiss();chosen.clear();only=null;hidden.clear();locked=false;clip=null;partView=false;subid='';items.clear();labelPoints.clear();delta=null;
      modeSelect.querySelector('[value=revision]')?.remove();
      mode=modeSelect.value='schedule';layer='all';scope='none';groups=null;phaseMode=phaseStyle.value='free';phase='';phaseControls.hidden=true;
      layers(false,false);sourceKey='';labelFields=['mark'];
      modelBox=bounds(env.data.objects);env.viewer.lockPivot(false);env.viewer.clip(null);setTool('orbit');setupPhases();
    },
    axes(v){currentAxes=v;},
    rebuild(regular){stageLinks=processLinks(env.data,env.ctx.preview?[]:env.ctx.rows,regular);},
    links(){return stageLinks(mode);},
    seek(id){
      stop();dismiss();subid='';chosen.clear();
      const ids=id instanceof Set?id:new Set(id?[id]:[]);
      if(ids.size)for(const [oid,link] of stageLinks(mode))if(ids.has(link.row?.id))chosen.add(oid);
      env.select([...chosen][0]||'');
      if(focusTask&&chosen.size)focus();
    },
    changeDocument(){
      forgetDocument();keyDocument=host.ownerDocument;
      keyDocument.addEventListener('keydown',keyboard,true);redrawLabels();
    },
    destroy(){stop();dismiss();forgetDocument();hud.remove();labelLayer.remove();}
  };
}
