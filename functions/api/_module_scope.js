import { httpError, reconciledDaySource } from './_validation.js';
export const COMPANY_MODULES=['dashboard','projecten','gantt','capaciteit','afdelingsplanning','werkvoorraad','resources','conflicten','mijnwerk','rollenrechten','projectoverzicht','planbord','rapporten','importexport','instellingen','audit','preflight','projectplanning','transport'];
// Published customer modules are a release decision, independent of commercial
// entitlements. Keep stored packages and internal development modules intact.
export const CUSTOMER_MODULES=Object.freeze(['projecten','gantt','capaciteit','instellingen']);
// Existing subscriptions retain the former release mask and board alias.
// For a modular product the plan is an upper bound, even if a legacy wildcard
// or stale configuration is accidentally left on the company row.
const completePlans=['complete-month','complete-year'];
const paidPlans={
  capaciteit:['gantt-capacity-month',...completePlans],
  planbord:['gantt-planboard-month',...completePlans]
};
const modularPlans=new Set(['gantt-trial','gantt-month','gantt-year',...paidPlans.capaciteit,...paidPlans.planbord]);
export const isModularPlan=key=>modularPlans.has(key);
const planList=plans=>[...plans].map(key=>"'"+key+"'").join(',');
const modularSQL=`c.plan_key IN (${planList(modularPlans)})`;
const trialFields={capaciteit:'capacity_trial_until',planbord:'planboard_trial_until'};
const planKey=company=>company.plan_key??company.planKey;
function addonAvailable(company,id,configured){
  return (paidPlans[id].includes(planKey(company))&&(configured.includes('*')||configured.includes(id)))||
    Date.parse(company[trialFields[id]])>Date.now();
}
export function boardAvailable(company){
  const configured=configuredCompanyModules(company);
  if(isModularPlan(planKey(company)))return addonAvailable(company,'planbord',configured);
  return configured.some(id=>['*','planbord','capaciteit'].includes(id));
}
// Recheck the package in the transaction accepting a guest or saving their
// planning. In both statements c is the authoritative company row.
export const GANTT_PACKAGE_SQL = `(json_type(c.module_ids_json)='array' AND EXISTS(
  SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','gantt')))`;
function addonSQL(id){
  return `((c.plan_key IN (${planList(paidPlans[id])}) AND json_type(c.module_ids_json)='array'
    AND EXISTS(SELECT 1 FROM json_each(c.module_ids_json) WHERE value IN ('*','${id}')))
    OR COALESCE(julianday(c.${trialFields[id]})>julianday('now'),0))`;
}
export const PLANBOARD_PACKAGE_SQL=`(CASE WHEN ${modularSQL} THEN ${addonSQL('planbord')}
  ELSE json_type(c.module_ids_json)='array' AND EXISTS(SELECT 1 FROM json_each(c.module_ids_json)
    WHERE value IN ('*','capaciteit','planbord')) END)`;
export const ASSIGNMENT_PACKAGE_SQL=`(NOT (${modularSQL}) OR ${addonSQL('planbord')})`;

// Repeat the modular access decision in the D1 write transaction. An upgrade,
// downgrade or trial expiry must not commit an older, broader state snapshot.
export function moduleWriteStatements(db,user){
  if(!isModularPlan(user?.planKey)||user.accessScope==='projects')return [];
  const key=crypto.randomUUID();
  return [
    db.prepare(`INSERT INTO cws_project_authority_checks(id,allowed)
      SELECT ?,EXISTS(SELECT 1 FROM cws_companies c WHERE c.id=? AND c.plan_key=? AND c.status='active'
        AND (c.billing_access_until IS NULL OR julianday(c.billing_access_until)>julianday('now'))
        AND (c.trial_enabled=0 OR c.billing_access_until IS NOT NULL OR
          (julianday(c.trial_starts_at)<=julianday('now') AND julianday(c.trial_ends_at)>julianday('now')))
        AND ${addonSQL('capaciteit')}=? AND ${addonSQL('planbord')}=?)`)
      .bind(key,user.tenantId,user.planKey,Number(hasModule(user,'capaciteit')),Number(hasModule(user,'planbord'))),
    db.prepare('DELETE FROM cws_project_authority_checks WHERE id=?').bind(key)
  ];
}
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
  if(isModularPlan(planKey(company))){
    return ['projecten','gantt','capaciteit','planbord','instellingen'].filter(id=>
      Object.hasOwn(paidPlans,id)?addonAvailable(company,id,configured):configured.includes('*')||configured.includes(id));
  }
  if(company.id==='internal')return configured;
  const available = CUSTOMER_MODULES.filter(id => configured.includes('*') || configured.includes(id));
  if (company.id && configured.includes('mijnwerk')) available.push('mijnwerk');
  return available;
}
export function hasModule(user,moduleId){const ids=user?.moduleIds||['*'];return ids.includes('*')||ids.includes(moduleId);}
export function requireModule(user,...moduleIds){if(!moduleIds.some(id=>hasModule(user,id)))throw httpError('Deze functie is niet beschikbaar binnen het bedrijfspakket.',403,'MODULE_NOT_AVAILABLE');}
export function requireAssignmentAccess(user){
  if(isModularPlan(user?.planKey))return requireModule(user,'planbord');
  return requireModule(user,'afdelingsplanning','planbord','capaciteit','werkvoorraad');
}
const stateSections={
  projects:['projecten','gantt','projectoverzicht'],projectTrash:['projecten'],resources:['resources','instellingen'],departments:['instellingen'],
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
// The Gantt editor no longer receives bookings after Planbord is disabled.
// Recalculate only their source pointers, never execution dates or bookings,
// from the authoritative rows. Day planning validation still runs afterwards.
export function reconcileHiddenBookings(current,incoming,user){
  if(!isModularPlan(user?.planKey)||hasModule(user,'planbord')||!current.planningAssignments?.length)return;
  const sources=new Map();
  incoming.planningAssignments=current.planningAssignments.map(row=>
    reconciledDaySource(current,incoming,row,sources)||row);
}
export function authorizeModuleState(current,incoming,user){
  if(hasModule(user,'*'))return incoming;
  const defaults=comparisonDefaults(user),result={...incoming};
  for(const key of new Set([...Object.keys(current||{}),...Object.keys(incoming||{})])){
    if(metadata.has(key))continue;
    if(key==='planningAssignments'&&isModularPlan(user?.planKey)&&!hasModule(user,'planbord')){
      const expected={...incoming,planningAssignments:current.planningAssignments};
      reconcileHiddenBookings(current,expected,user);
      if(comparable(key,expected[key],defaults[key])!==comparable(key,incoming[key],defaults[key]))
        throw httpError('De wijziging vereist Planbord.',403,'MODULE_WRITE_FORBIDDEN',{section:key});
      if(Object.hasOwn(current,key))result[key]=expected[key];
      else delete result[key];
      continue;
    }
    const modules=stateSections[key]||['instellingen'];
    if(modules.some(id=>hasModule(user,id)))continue;
    if(comparable(key,current?.[key],defaults[key])!==comparable(key,incoming?.[key],defaults[key])){
      throw httpError('De wijziging gebruikt een functie die niet in het bedrijfspakket beschikbaar is.',403,'MODULE_WRITE_FORBIDDEN',{section:key});
    }
    if(Object.hasOwn(current||{},key))result[key]=structuredClone(current[key]);
    else delete result[key];
  }
  return result;
}
