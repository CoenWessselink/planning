import { httpError } from './_validation.js';
export const COMPANY_MODULES=['dashboard','projecten','gantt','capaciteit','afdelingsplanning','werkvoorraad','resources','conflicten','mijnwerk','rollenrechten','projectoverzicht','planbord','rapporten','importexport','instellingen','audit','preflight','projectplanning','transport'];
// Published customer modules are a release decision, independent of commercial
// entitlements. Keep stored packages and internal development modules intact.
export const CUSTOMER_MODULES=Object.freeze(['projecten','gantt','capaciteit','instellingen']);
// Recheck the package in the transaction accepting a guest or saving their
// planning. In both statements c is the authoritative company row.
export const GANTT_PACKAGE_SQL = `(json_type(c.module_ids_json)='array' AND EXISTS(
  SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','gantt')))`;
export function configuredCompanyModules(company={}){
  let configured=company.moduleIds;
  if(!Array.isArray(configured)){
    try{configured=JSON.parse(company.module_ids_json||'["*"]');}catch{configured=[];}
  }
  if(!Array.isArray(configured))configured=[];
  return [...new Set(configured.filter(id=>typeof id==='string'&&(id==='*'||COMPANY_MODULES.includes(id))))];
}
export function effectiveCompanyModules(company={}){
  const configured=configuredCompanyModules(company);
  // An invitation grants access to a Gantt chart, including in the internal
  // environment. Separate board and revision links check their own grants.
  if(company.access_scope==='projects'||company.accessScope==='projects')
    return configured.includes('*')||configured.includes('gantt')?['gantt']:[];
  if(company.id==='internal')return configured;
  const available = CUSTOMER_MODULES.filter(id => configured.includes('*') || configured.includes(id));
  if (company.id && configured.includes('mijnwerk')) available.push('mijnwerk');
  return available;
}
export function moduleRights(value) {
  let obj=value;
  if(typeof value==='string'){try{obj=JSON.parse(value)}catch{obj={}}}
  if(!obj||typeof obj!=='object'||Array.isArray(obj))return {};
  return Object.fromEntries(Object.entries(obj).filter(([id,mode])=>COMPANY_MODULES.includes(id)&&['none','view','edit'].includes(mode)));
}
// A cap never expands the company's package or the account's existing role.
export function effectiveMemberModules(row={}){
  const company=effectiveCompanyModules(row),rights=row.role==='admin'?{}:moduleRights(row.module_rights_json);
  if(!Object.values(rights).includes('none'))return company;
  return (company.includes('*')?COMPANY_MODULES:company).filter(id=>rights[id]!=='none');
}
export function moduleMode(user,id){return user?.role==='admin'?'edit':moduleRights(user?.moduleRights)[id]||'edit';}
export function requireFeatureMode(user,id,write=false){
  const mode=moduleMode(user,id);
  if(mode==='none'||(write&&mode==='view'))throw httpError('Deze module is beperkt door uw gebruikersrechten.',403,write?'MODULE_WRITE_FORBIDDEN':'MODULE_ACCESS_FORBIDDEN',{module:id});
}
export function requireModuleWrite(user,id){requireModule(user,id);requireFeatureMode(user,id,true);}
export function canWriteModule(user,id){return hasModule(user,id)&&moduleMode(user,id)==='edit';}
export function moduleWriteAuthorizationStatements(db,user) {
  if(!user?.tenantId||user.role==='admin'||user.supportReadOnly)return [];
  const id=crypto.randomUUID();
  return [db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed) SELECT ?,CASE WHEN EXISTS(
    SELECT 1 FROM cws_memberships m WHERE m.company_id=? AND lower(m.email)=lower(?) AND m.active=1
    AND m.role=? AND m.access_scope=? AND m.module_rights_json=?) THEN 1 ELSE 0 END`)
    .bind(id,user.tenantId,user.email,user.role,user.accessScope||'company',user.moduleRightsJson||'{}'),
    db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(id)];
}
export function hasModule(user,moduleId){const ids=user?.moduleIds||['*'];return ids.includes('*')||ids.includes(moduleId);}
export function requireModule(user,...moduleIds){if(!moduleIds.some(id=>hasModule(user,id)))throw httpError('Deze functie is niet beschikbaar binnen het bedrijfspakket.',403,'MODULE_NOT_AVAILABLE');}
const stateSections={
  projects:['projecten','gantt','projectoverzicht'],resources:['resources','instellingen'],departments:['instellingen'],
  tasks:['gantt','afdelingsplanning','werkvoorraad'],allocations:['capaciteit','afdelingsplanning','planbord'],
  planbord:['planbord'],settings:['instellingen'],gantt:['gantt','afdelingsplanning','capaciteit'],ganttV2:['gantt'],
  projectOverview:['projectoverzicht'],projectPlanning:['projectplanning'],transport:['transport'],reports:['rapporten'],
  capacity:['capaciteit','afdelingsplanning'],planningAssignments:['capaciteit','afdelingsplanning','werkvoorraad','planbord'],
  roles:['rollenrechten','instellingen'],globalState:['instellingen','rollenrechten']
};
// Metadata is non-authoritative; membership and entitlements always come from D1.
const metadata=new Set(['schemaVersion','ui','uiState','sessionState','user','meta','auditLog','tenantState']);

// The browser's normalizer adds these exact compatibility defaults even when
// the user only edits a project. They are not attempted configuration changes.
// Keep this allowlist narrow and verify it against the real browser normalizer
// in the integration test. Protected sections are restored from D1 below, so
// recognizing a default cannot grant a write to a disabled module.
const runtimeRoles={
  admin:{name:'Admin',permissions:['*']},
  planner:{name:'Planner',permissions:['view_projects','edit_projects','view_planning','edit_planning','planning_assign','invite_employee','view_resources','auto_plan','view_reports','audit_view','import_data','print_export']},
  afdelingsplanner:{name:'Afdelingsplanner',permissions:['view_projects','view_planning','edit_planning','planning_assign','view_resources','view_reports','print_export']},
  projectleider:{name:'Projectleider',permissions:['view_projects','edit_projects_limited','view_planning','view_reports','print_export']},
  medewerker_viewer:{name:'Medewerker viewer',permissions:['view_own_work','view_planning_readonly','print_export']},
  extern_viewer:{name:'Extern viewer',permissions:['view_shared_readonly','print_export']},
  viewer:{name:'Viewer',permissions:['view_projects','view_planning','view_reports']}
};
function comparisonDefaults(user){
  const dataset=()=>({order:[],byId:{}});
  return {
    roles:runtimeRoles,
    projects:{order:[],byId:{},deptHours:[]},resources:dataset(),departments:dataset(),
    tasks:{byProject:{}},allocations:{byWeek:{}},planbord:{byDeptWeek:{}},
    settings:{tables:{departments:[],afdelingen:[]},datasets:{
      users:dataset(),teams:dataset(),categories:dataset(),statuses:dataset(),labels:dataset(),
      integrations:dataset(),portalInvites:dataset(),notifications:{email:true,push:false},
      locale:{timezone:'Europe/Amsterdam',weekStart:1,dateFormat:'DD-MM-YYYY'}
    },activeSection:'Accountinformatie',deletedDepartments:[],departmentAuthorityVersion:1},
    projectOverview:{notesByProject:{},statusByProject:{},progressByProject:{},feedbackByProject:{},updatedAtByProject:{},taskProgressHistory:[]},
    projectPlanning:{byWeek:{},columns:[]},transport:{vehicles:[],drivers:[],locations:[],trips:[]},
    reports:{active:'cap_week',templates:[]},capacity:{availabilityOverrides:{},updatedAt:null},
    gantt:{hoursByDay:{},sourcesByDay:{}},ganttV2:{expanded:{},byProject:{},ui:{showCritical:false,showDeps:true,viewMode:'both',zoom:'week'}},
    globalState:{},planningAssignments:[],resourceAvailability:[],portalInvites:[],
    templates:{taskSets:[{id:'default',name:'Standaard',phases:[]}],activeTaskSetId:'default'},
    company:{name:user?.companyName||'Tasche Staalbouw',logo:null},
    print:{gantt:{paper:'A3 landscape',rangeRule:'two-weeks-before-first-task-two-weeks-after-last-task'},capacity:{paper:'A3 landscape',mode:'matrix'}}
  };
}
function isObject(value){return Boolean(value)&&typeof value==='object'&&!Array.isArray(value);}
function fillDefaults(value,defaults){
  if(value===undefined||value===null)return defaults===undefined?value:structuredClone(defaults);
  if(!isObject(value)||!isObject(defaults))return value;
  const result={...value};
  for(const key of Object.keys(defaults))result[key]=fillDefaults(value[key],defaults[key]);
  return result;
}
function canonical(value){
  if(Array.isArray(value))return value.map(canonical);
  if(!isObject(value))return value;
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
}
function comparable(key,value,defaults){
  let result=fillDefaults(value,defaults);
  if(key==='globalState'&&isObject(result)){result={...result};delete result.auditLog;}
  // Every project mutation recalculates this cache, including in packages that
  // do not offer Gantt. Live tasks/schedules remain protected in ganttV2/tasks;
  // this derived section is retained from D1 when Gantt/capacity is unavailable.
  if(key==='gantt'&&isObject(result)){
    result={...result};
    for(const field of ['hoursByDay','sourcesByDay','projectDeptHoursValidation','allocationRule','recalculatedAt','autoRecalculated'])delete result[field];
  }
  if(key==='capacity'&&isObject(result)){result={...result};delete result.updatedAt;}
  return JSON.stringify(canonical(result));
}
export function authorizeModuleState(current,incoming,user){
  if(hasModule(user,'*')&&!Object.values(moduleRights(user?.moduleRights)).some(mode=>mode!=='edit'))return incoming;
  const defaults=comparisonDefaults(user),result={...incoming};
  for(const key of new Set([...Object.keys(current||{}),...Object.keys(incoming||{})])){
    if(metadata.has(key))continue;
    const modules=stateSections[key]||['instellingen'];
    if(modules.some(id=>canWriteModule(user,id)))continue;
    if(comparable(key,current?.[key],defaults[key])!==comparable(key,incoming?.[key],defaults[key])){
      throw httpError('De wijziging gebruikt een functie die niet in het bedrijfspakket beschikbaar is.',403,'MODULE_WRITE_FORBIDDEN',{section:key});
    }
    if(Object.hasOwn(current||{},key))result[key]=structuredClone(current[key]);
    else delete result[key];
  }
  return result;
}
