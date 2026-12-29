// Example productivity per crew per eight-hour shift. These defaults are
// editable estimates, never certified rates or a structural erection method.
const nl = s => s;
const titles = {
  steel:['Staalbouw','Structural steel','Stahlbau'],
  housing:['Woningbouw','Residential','Wohnungsbau'],
  utility:['Utiliteitsbouw','Non-residential','Gewerbebau'],
  concrete:['Betonbouw','Concrete','Betonbau'],
  timber:['Houtbouw','Timber','Holzbau'],
  mep:['Installatietechniek','Building services','Gebäudetechnik']
};
export const sectors = Object.keys(titles);
export const sectorTitle = (id,t=nl) => t(...(sectors.includes(id)?titles[id]:titles.utility));

const clean = v => String(v??'').trim();
const fold = v => clean(v).toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
const clues = o => fold([o.kind,o.name,o.type,o.profile,o.material,o.activity].join(' '));
const services = /ifc(?:flow|distribution|electric|lightfixture|sanitary|airterminal|boiler|fan|pump|valve|switch|outlet|unitary|controller|sensor|chiller|heat|fire|spaceheater)|leiding|pipe|ifcduct|\bduct|luchtkanaal|cable|kabel|hvac|sprinkler|luftung|rohr/;
const wood = /timber|hout|holz|wood|\b(?:clt|lvl|hsb|c24|gl\d{2}[ch]?)\b/;
const steel = /steel|staal|stahl|\bs(?:235|275|355|420|460|690)|\b(?:hea|heb|ipe|rhs|shs|chs)\s*\d/;
const concrete = /beton|concrete|reinforcing|\bc\d{2,3}\s*\/\s*\d{2,3}/;
const frame = /column|beam|member|truss|ligger|spant|stutze|trager|kolom|purlin|gording|brace|verband|elementassembly|rafter|balk/;
const home = /woning|woonhuis|house\b|residential|apartment|appartement|wohnhaus|wohnung/;
const commercial = /kantoor|school|office|warehouse|hospital|ziekenhuis|bedrijfshal|winkel|burogebaude|gewerbe|non.residential/;

export function detectSector(objects=[]) {
  const score = {utility:0,steel:0,housing:0,timber:0,concrete:0,mep:0};
  for (const o of objects) {
    const s = clues(o), building = fold([o.building,o.storey,o.zone].join(' '));
    if (services.test(s)) score.mep+=4;
    else if (wood.test(s)) score.timber+=4;
    else if (concrete.test(s)) score.concrete+=4;
    else if (steel.test(s)) score.steel+=4;
    else if (frame.test(s)) score.steel+=2;
    else if (/ifc(?:wall|door|window|roof|slab|stair|curtainwall)/.test(s)) score.utility++;
    if (commercial.test(building+' '+s)) score.utility+=/bedrijfshal|warehouse/.test(building+' '+s)?0.5:2;
    else if (/staalbouw|steelwork|stahlbau/.test(building)) score.steel+=2;
    else if (/houtbouw|timber|holzbau/.test(building)) score.timber+=2;
    else if (/beton|concrete/.test(building)) score.concrete+=2;
    else if (/installatie|\bmep\b|hvac/.test(building)) score.mep+=2;
    else if (home.test(building+' '+s)) score.housing+=3;
  }
  return Object.keys(score).sort((a,b)=>score[b]-score[a])[0];
}

// The sequence is the proposed order within a work area. Each activity has
// one unit. Missing measurements use an explicit, independently editable
// count rate, never a sum of pieces and metres.
const order = {
  steel:['foundation','base','column','frame','secondary','roof','facade','openings'],
  housing:['foundation','base','walls','frame','floor','roof','facade','openings','services','finish'],
  utility:['foundation','base','column','frame','floor','walls','roof','facade','openings','services','finish'],
  concrete:['form','rebar','foundation','base','column','walls','frame','floor','precast','cast'],
  timber:['foundation','base','timberFrame','panels','floor','roof','facade','openings','finish'],
  mep:['supports','duct','pipe','cable','plant','terminal']
};
const activity = {
  foundation:['piece',8,'Fundering en poeren','Foundations and footings','Fundamente'],
  base:['m2',120,'Beganegrondvloer','Ground floor slab','Bodenplatte'],
  column:['piece',10,'Kolommen plaatsen','Install columns','Stützen montieren'],
  frame:['piece',8,'Liggers en spanten monteren','Erect beams and trusses','Träger und Binder montieren'],
  secondary:['piece',18,'Verbanden en secundair staal','Bracing and secondary steel','Verbände und Sekundärstahl'],
  walls:['m2',45,'Wanden plaatsen','Build walls','Wände errichten'],
  floor:['m2',90,'Verdiepingsvloer','Upper floor slab','Geschossdecke'],
  roof:['m2',100,'Dak aanbrengen','Install roofing','Dach montieren'],
  facade:['m2',75,'Gevel aanbrengen','Install façade','Fassade montieren'],
  openings:['piece',8,'Kozijnen en deuren','Windows and doors','Fenster und Türen'],
  services:['piece',15,'Installaties aanbrengen','Fit building services','Haustechnik einbauen'],
  finish:['m2',60,'Binnenafwerking','Interior finishes','Innenausbau'],
  form:['m2',40,'Bekisting aanbrengen','Install formwork','Schalen'],
  rebar:['tonne',2,'Wapening aanbrengen','Place reinforcement','Bewehren'],
  precast:['piece',10,'Prefab beton plaatsen','Install precast elements','Fertigteile montieren'],
  cast:['m3',45,'Beton storten','Pour concrete','Betonieren'],
  timberFrame:['piece',12,'Houtskelet monteren','Erect timber frame','Holztragwerk montieren'],
  panels:['m2',85,'Houtpanelen plaatsen','Install timber panels','Holzpaneele montieren'],
  supports:['piece',40,'Ophangingen plaatsen','Install supports','Aufhängungen montieren'],
  duct:['m',24,'Luchtkanalen monteren','Install ducts','Luftkanäle montieren'],
  pipe:['m',32,'Leidingen monteren','Install pipes','Rohrleitungen montieren'],
  cable:['m',60,'Kabelroutes aanleggen','Install cable routes','Kabelwege verlegen'],
  plant:['piece',4,'Toestellen plaatsen','Install equipment','Geräte aufstellen'],
  terminal:['piece',16,'Eindpunten aansluiten','Connect terminals','Endgeräte anschließen'],
  other:['piece',8,'Overige onderdelen','Other elements','Sonstige Bauteile'],
  engineering:['piece',35,'Engineering en werkvoorbereiding','Engineering and planning','Planung und Arbeitsvorbereitung'],
  procurement:['piece',100,'Inkoop en leverafspraken','Procurement and delivery planning','Einkauf und Lieferplanung'],
  production:['piece',12,'Prefabricage','Prefabrication','Vorfertigung'],
  coating:['tonne',12,'Conservering','Protective coating','Korrosionsschutz'],
  transport:['piece',32,'Transport','Delivery','Transport'],
  inspection:['piece',80,'Controle en oplevering','Inspection and handover','Prüfung und Übergabe']
};
const overrides = {
  steel:{
    production:['tonne',4,'Staal fabriceren','Fabricate steel','Stahl fertigen'],
    transport:['tonne',20,'Staal vervoeren','Deliver steel','Stahl transportieren']
  },
  housing:{engineering:['piece',40,'Werkvoorbereiding woningen','Housing preparation','Arbeitsvorbereitung Wohnbau']},
  utility:{engineering:['piece',45,'Disciplines afstemmen','Coordinate trades','Gewerke koordinieren']},
  concrete:{
    foundation:['m3',30,'Fundering storten','Pour foundations','Fundamente betonieren'],
    base:['m3',55,'Beganegrondvloer storten','Pour ground slab','Bodenplatte betonieren'],
    column:['m3',15,'Kolommen storten','Pour columns','Stützen betonieren'],
    walls:['m3',25,'Wanden storten','Pour walls','Wände betonieren'],
    frame:['m3',20,'Balken storten','Pour beams','Träger betonieren'],
    floor:['m3',50,'Verdiepingsvloer storten','Pour suspended slab','Decke betonieren'],
    production:['piece',8,'Betonelementen produceren','Produce precast elements','Betonfertigteile fertigen']
  },
  timber:{production:['piece',16,'Houtelementen produceren','Fabricate timber elements','Holzelemente fertigen']},
  mep:{
    production:['piece',25,'Leidingdelen prefab maken','Prefabricate service sections','Leitungsabschnitte vorfertigen'],
    inspection:['piece',50,'Beproeven en inregelen','Test and commission','Prüfen und einregulieren']
  }
};
export function norms(sector,t=nl) {
  if (!sectors.includes(sector)) sector='utility';
  const keys=['engineering','procurement','production',...(sector==='steel'?['coating']:[]),
    'transport',...order[sector],'other','inspection'];
  const list=[];
  for (const key of keys) {
    const [unit,rate,...label]=overrides[sector][key]||activity[key];
    list.push({key,label:t(...label),unit,rate});
  }
  if (list.some(n=>n.unit!=='piece'&&order[sector].includes(n.key))) {
    list.push({key:'fallback',label:t('Uitvoering zonder maat','Installation without quantities','Ausführung ohne Mengenangabe'),unit:'piece',rate:8});
  }
  if (sector==='steel') for (const [key,rate] of [['production',8],['coating',24],['transport',32]]) {
    list.push({key:key+'Pieces',label:list.find(n=>n.key===key).label+t(' zonder gewicht',' without weight',' ohne Gewicht'),unit:'piece',rate});
  }
  return list;
}

function classify(o,sector) {
  const s=clues(o);
  if (sector==='mep') {
    if (/support|hanger|ophang|beugel|aufhang/.test(s)) return 'supports';
    if (/terminal|sprinkler|outlet|sensor|valve|fitting|sanitary|lightfixture|schakel|armatuur|diffuser|rooster/.test(s)) return 'terminal';
    if (/ifcduct|\bduct|kanaal|kanal/.test(s)) return 'duct';
    if (/cable|kabel|conduit/.test(s)) return 'cable';
    if (/pipe|leiding|rohr/.test(s)) return 'pipe';
    return services.test(s)?'plant':'other';
  }
  if (sector==='concrete') {
    if (/reinforc|rebar|wapening|bewehrung/.test(s)) return 'rebar';
    if (/formwork|bekisting|schalung/.test(s)) return 'form';
    if (/prefab|precast|fertigteil/.test(s)) return 'precast';
  }
  if (/base.?slab|begane.?grondvloer|bodenplatte|ground.?floor slab|vloer op zand/.test(s)
      || /slab|vloer/.test(s)&&/fundering|foundation/.test(s)) return 'base';
  if (/footing|foundation|fundering|poer|fundament|ifcpile|heipaal/.test(s)) return 'foundation';
  if (sector==='concrete') {
    if (/column|kolom|stutze/.test(s)) return 'column';
    if (/wall|wand|muur/.test(s)) return 'walls';
    if (/slab|vloer|floor|decke/.test(s)) return 'floor';
    if (frame.test(s)) return 'frame';
    return concrete.test(s)?'cast':'other';
  }
  if (/window|door|raam|deur|kozijn|fenster|\btur\b/.test(s)) return 'openings';
  if (sector==='steel' && /brac|windverband|verband|diagona|gording|purlin|koppel|pfette|schor|ifcplate|fastener/.test(s)
      && !/gevel|dakplaat|clad/.test(s)) return 'secondary';
  if (/roof|dakvlak|dakplaat|dakbedekking|dachhaut|\bdak\b/.test(s) && !frame.test(s)) return 'roof';
  if (/facade|gevel|clad|fassade|curtainwall|sandwich/.test(s)) return 'facade';
  if (/slab|vloer|floor|decke/.test(s)) {
    const ground=/begane.?grond|ground.?floor|erdgeschoss/.test(fold(o.storey));
    return sector==='steel'||ground?'base':'floor';
  }
  if (/wall|wand|muur|panel|paneel/.test(s)) return sector==='steel'?'facade':sector==='timber'?'panels':'walls';
  if (/column|kolom|stutze/.test(s) && ['steel','utility'].includes(sector)) return 'column';
  if (services.test(s)&&order[sector].includes('services')) return 'services';
  if (frame.test(s)||steel.test(s)) return sector==='timber'?'timberFrame':'frame';
  if (sector==='timber' && wood.test(s)) return 'panels';
  if (/finish|covering|afwerk|ceiling|plafond|tegel|estrich/.test(s) && order[sector].includes('finish')) return 'finish';
  return 'other';
}

const idOf = o => clean(o.id)||clean(o.globalId)||clean(o.guid);
// The IFC worker already aggregates assembly quantities. Do not iterate over
// part quantities again, even if a selection also contains the individual parts.
function occurrences(objects) {
  const members=new Set(), seen=new Set(), byId=new Set(objects.map(idOf).filter(Boolean));
  for (const o of objects) {
    for (const mesh of o.meshes||[]) {
      const id=mesh.member && idOf(mesh.member);
      if (id && id!==idOf(o)) members.add(id);
    }
    const parent=clean(o.parentId);
    if (parent && parent!==idOf(o) && byId.has(parent)) members.add(idOf(o));
  }
  return objects.filter(o=>{
    const id=idOf(o)||o;
    if (members.has(id)||seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

// Numeric IFC grid positions like A/2 and B/2 refer to the same numbered
// axis. Do not mistake a part mark or storey number for a grid position.
function gridBand(grid,size) {
  const match=grid.match(/^(?:[a-z]+(?:\s*[-–]\s*[a-z]+)?\s*[/,:]\s*)?(\d+)(?:\s*[-–]\s*(\d+))?(?:\s*[/,:]\s*[a-z]+)?$/i);
  if (!match) return {label:grid,uncertain:true};
  const first=Number(match[1]),last=Number(match[2]||match[1]);
  if (![first,last].every(v=>Number.isSafeInteger(v)&&v>0)) return {label:grid,uncertain:true};
  const start=Math.floor((Math.max(first,last)-1)/size)*size+1;
  return {label:size===1?String(start):start+'–'+(start+size-1),uncertain:Math.min(first,last)<start};
}

function location(o,detail,size,t) {
  const phase=clean(o.phase), mark=clean(o.mark), zone=clean(o.zone), storey=clean(o.storey), grid=clean(o.grid);
  const phaseLabel=phase?t('Fase','Phase','Phase')+' '+phase:'';
  const fallback={id:['unknown',phase],sort:'',label:phaseLabel||t('Oningedeeld','Unassigned','Nicht zugeordnet'),
    warning:t('Indeling ontbreekt. Controleer deze groep.','Missing grouping. Check this group.','Zuordnung fehlt. Gruppe prüfen.')};
  if (detail==='phase' && phase) return {id:[phase],sort:phase,label:phaseLabel};
  if (detail==='mark' && mark) return {id:[phase,mark],sort:mark,
    label:[phaseLabel,t('Merk','Mark','Position')+' '+mark].filter(Boolean).join(' · '),
    warning:phase?'':t('Merk zonder fase. Controleer de indeling.','Mark without a phase. Check grouping.','Position ohne Phase. Gruppierung prüfen.')};
  if (detail==='storey' && storey) return {id:[storey],sort:storey,label:t('Bouwlaag','Storey','Geschoss')+' '+storey};
  if (detail==='zone') {
    if (zone) return {id:['zone',zone],sort:zone,label:t('Zone','Zone','Zone')+' '+zone};
    if (grid) {
      const {label,uncertain}=gridBand(grid,size);
      return {id:['grid',label],sort:label,label:t('Stramien','Grid','Achse')+' '+label,
        warning:uncertain?t('Stramien is onduidelijk of loopt over meerdere zones. Controleer de toewijzing.',
          'Grid is unclear or spans several zones. Check the assignment.','Achse unklar oder zonenübergreifend. Zuordnung prüfen.'):''};
    }
  }
  return fallback;
}

const collate = new Intl.Collator('nl',{numeric:true});
const compare = (a,b) => collate.compare(a,b)||(a<b?-1:a>b?1:0);
function workGroups(objects,options,t) {
  const {sector,detail}=options, levels=order[sector], size=Math.max(1,Math.min(1000,Math.floor(+options.zoneSize)||1));
  const groups=new Map();
  for (const o of objects) {
    const building=clean(o.building), place=location(o,detail,size,t), role=classify(o,sector);
    const id=JSON.stringify([sector,detail,building,place.id,role]);
    let group=groups.get(id);
    if (!group) {
      group={id,role,building,place,objects:[],warnings:new Set(),rank:role==='other'?levels.length:levels.indexOf(role)};
      groups.set(id,group);
    }
    group.objects.push(o);
    if (place.warning) group.warnings.add(place.warning);
    if (role==='other') group.warnings.add(t('Activiteit onbekend. Controleer de taak en norm.',
      'Unclassified activity. Check task and rate.','Unbekannte Tätigkeit. Aufgabe und Leistung prüfen.'));
  }
  const direction=(options.directionOrder||options.direction)==='desc'?-1:1;
  const byPlace=(a,b)=>Number(!a.place.sort)-Number(!b.place.sort)||direction*compare(a.place.sort,b.place.sort);
  // Reverse the travel direction within each stage without putting openings
  // before the frame or the frame before the foundations. Unknown phases for
  // load-bearing elements need review before subsequent work starts.
  const sequence=group=>{
    if (detail==='mark') return group.rank;
    if (sector==='mep') return group.role==='terminal'?2:1;
    if (sector==='concrete') return 1;
    switch(group.role) {
      case 'foundation': return 0;
      case 'base': return 1;
      case 'roof': return 4;
      case 'facade': return 5;
      case 'openings': return 6;
      case 'services': return 7;
      case 'finish': return 8;
      case 'other': return 9;
      default: return group.place.sort?3:2;
    }
  };
  return [...groups.values()].sort((a,b)=>compare(a.building,b.building)||
    sequence(a)-sequence(b)||byPlace(a,b)||a.rank-b.rank||compare(a.id,b.id));
}

// Store a short, language-independent group ID rather than raw IFC labels in
// task metadata. A collision stops the preview instead of merging assignments.
function groupId(text) {
  let a=2166136261,b=5381;
  for (let i=0;i<text.length;i++) {
    a=Math.imul(a^text.charCodeAt(i),16777619);
    b=Math.imul(b,33)^text.charCodeAt(i);
  }
  return (a>>>0).toString(36)+'-'+(b>>>0).toString(36);
}

const amount=(o,unit)=>unit==='piece'?1:unit==='tonne'?o.kg/1000:unit==='m'?o.length:unit==='m2'?o.area:o.volume;
const positive = n => Number.isFinite(n)&&n>0;
const rounded = n => Math.round(n*1e6)/1e6;
function estimate(objects,key,rules,options,t) {
  const warnings=[];
  let norm=rules.get(key);
  if (norm.unit!=='piece' && objects.some(o=>!positive(amount(o,norm.unit)))) {
    warnings.push(t('Hoeveelheid onvolledig. Dit pakket is per stuk gerekend.',
      'Incomplete quantities. This package uses a piece count.','Mengen unvollständig. Dieses Paket wird nach Stück gerechnet.'));
    norm=rules.get(key+'Pieces')||rules.get('fallback');
  }
  const custom=options.rates?.[norm.key], rate=positive(+custom)?+custom:norm.rate;
  if (custom!=null&&!positive(+custom)) warnings.push(t('Ongeldige norm. Voorbeeldnorm toegepast.',
    'Invalid rate. Example rate applied.','Ungültige Leistung. Beispielwert verwendet.'));
  let qty=0,hours=0,model=0;
  const useHours=options.useHours!==false && (key==='other'||order[options.sector].includes(key));
  for (const o of objects) {
    const q=amount(o,norm.unit);
    qty+=q;
    if (useHours && Number.isFinite(o.hours)&&o.hours>=0) {
      hours+=o.hours;
      model++;
    } else hours+=q/rate*8*options.crew;
  }
  if (model>0&&model<objects.length) warnings.push(t('Modeluren aangevuld met normuren.',
    'Model hours supplemented with estimated hours.','Modellstunden mit Schätzwerten ergänzt.'));
  if (hours===0) warnings.push(t('Model vermeldt nul uren. Controleer de duur.',
    'Model reports zero hours. Check the duration.','Modell enthält null Stunden. Dauer prüfen.'));
  if (![hours,qty].every(v=>Number.isFinite(rounded(v)))) throw Error(t('Hoeveelheid of uren te groot.',
    'Quantity or hours too large.','Menge oder Stunden zu groß.'));
  return {qty:rounded(qty),unit:norm.unit,hours:rounded(hours),rate,normKey:norm.key,warnings};
}
// Use a noun in upstream task names to distinguish fabrication, coating and
// delivery from installation when the task list is later exported or matched.
const component = {
  column:['Kolommen','Columns','Stützen'],frame:['Liggers en spanten','Beams and trusses','Träger und Binder'],
  secondary:['Secundair staal','Secondary steel','Sekundärstahl'],timberFrame:['Houtskelet','Timber frame','Holztragwerk'],
  panels:['Houtpanelen','Timber panels','Holzpaneele'],roof:['Dak','Roof','Dach'],
  precast:['Prefab beton','Precast concrete','Betonfertigteile'],duct:['Luchtkanalen','Ducts','Luftkanäle'],
  pipe:['Leidingen','Pipes','Rohrleitungen'],foundation:['Fundering','Foundations','Fundamente'],
  walls:['Wanden','Walls','Wände'],floor:['Vloer','Floor','Decke'],base:['Beganegrondvloer','Ground slab','Bodenplatte'],
  form:['Bekisting','Formwork','Schalung'],rebar:['Wapening','Rebar','Bewehrung'],cast:['Beton','Concrete','Beton'],
  facade:['Gevel','Façade','Fassade'],supports:['Ophangingen','Supports','Aufhängungen'],
  cable:['Kabels','Cables','Kabel'],plant:['Toestellen','Equipment','Geräte'],
  terminal:['Eindpunten','Terminals','Endgeräte'],services:['Installaties','Services','Haustechnik']
};
const fabricated = {
  steel:['column','frame','secondary'],
  timber:['timberFrame','panels','roof','floor'],
  housing:['frame','openings'],
  utility:['column','frame','openings'],
  concrete:['precast'],
  mep:['duct','pipe']
};

export function makePackages(objects,options={},t=nl) {
  if (!objects?.length) return [];
  const all=occurrences(objects);
  if (!all.length) return [];
  const sector=sectors.includes(options.sector)?options.sector:detectSector(all);
  const detail=['phase','zone','mark','storey'].includes(options.detail)?options.detail:'phase';
  const opts={...options,sector,detail,crew:positive(+options.crew)?+options.crew:4};
  const {full=false,engineering=full,production=full}=opts;
  const rules=new Map(norms(sector,t).map(rule=>[rule.key,rule]));
  const packages=[],keys=new Set(),last=new Map();
  function add(stage,group,depends) {
    const work=group?.objects||all, role=group?.role, normKey=stage==='assembly'?role:stage;
    const key=stage+'-'+(group?groupId(group.id):sector);
    if (keys.has(key)) throw Error(t('Pakketten hebben dezelfde code. Kies een andere indeling.',
      'Package IDs conflict. Choose another grouping.','Paketkennungen doppelt. Andere Gruppierung wählen.'));
    keys.add(key);
    const part=role&&stage!=='assembly'?(component[role]?t(...component[role]):rules.get(role).label):'';
    const name=[rules.get(normKey).label,part,
      group?.building,group?.place.label].filter(Boolean).join(' · ');
    const data=estimate(work,normKey,rules,opts,t);
    if (stage==='assembly') data.warnings.push(...group.warnings);
    packages.push({key,name,stage,objects:work,...data,depends:[...new Set(depends.filter(Boolean))]});
    last.set(stage,key);
    return key;
  }
  let ready;
  if (engineering) ready=add('engineering',null,[]);
  if (full) ready=add('procurement',null,[ready]);
  // One crew per operation. The workshop may start the next package while
  // the previous one is on site. Every predecessor is already in the list.
  for (const group of workGroups(all,opts,t)) {
    let batch=group;
    if (sector==='steel'&&fabricated.steel.includes(group.role)) {
      const metallic=group.objects.filter(o=>!concrete.test(fold(o.material))&&!wood.test(fold(o.material)));
      if (metallic.length!==group.objects.length) {
        group.warnings.add(t('Beton en hout zijn buiten de staalproductie gehouden. Controleer het materiaal.',
          'Concrete and timber excluded from steelwork. Check materials.','Beton und Holz von Stahlfertigung ausgenommen. Material prüfen.'));
        batch={...group,objects:metallic};
      }
    }
    const workshop=fabricated[sector].includes(group.role)&&batch.objects.length>0;
    let prerequisite=ready;
    if (production&&workshop) {
      prerequisite=add('production',batch,[prerequisite,last.get('production')]);
      if (full&&sector==='steel') prerequisite=add('coating',batch,[prerequisite,last.get('coating')]);
    }
    if (full&&(sector!=='steel'||workshop)) prerequisite=add('transport',batch,[prerequisite,last.get('transport')]);
    add('assembly',group,[prerequisite,last.get('assembly')]);
  }
  if (full) add('inspection',null,[last.get('assembly')]);
  if (all.length!==objects.length) packages[0].warnings.push(t('Dubbele objecten of onderdelen binnen samenstellingen zijn één keer geteld.',
    'Duplicate objects or assembly members counted once.','Duplikate oder Baugruppenteile nur einmal gezählt.'));
  return packages;
}
