// node scripts/legacy-pages-redirects.mjs toont het plan zonder netwerkverkeer.
// Gebruik --apply pas als /inloggen/oud/ en de beschermde /cws-hervat/ live zijn.
// CLOUDFLARE_ACCOUNT_ID en CLOUDFLARE_API_TOKEN via de omgeving. Vereist op het
// account bewerkrechten voor Bulk URL Redirects en Account Filter Lists.
// Terugrol in Bulk Redirects: schakel uitsluitend de hieronder benoemde regel
// uit. Controleer de ID's, verwijder daarna de regel en de ongebruikte lijst.
// Controleer na een onderbreking ook op een achtergebleven lijst of actieve regel.
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

const name = 'cws_planning_legacy_docs_v1';
const phase = 'http_request_redirect';
const entry = '/rulesets/phases/' + phase + '/entrypoint';
const extra = ['ketenplanning','login','gantt'];
const paths = ['app','inloggen','beheer','uitnodiging','planning-delen','revisie',
  'materiaalplanning','betalen','betalen/status',...extra];
const variants = names => names.flatMap(p => [p,p+'/',p+'/index.html',p+'/index.html/']);

export function plan() {
  const items = [];
  function add(host, names) {
    for (const path of names) items.push({redirect:{
      source_url:'https://'+host+'/'+path,
      target_url:'https://www.cws-planning.com/inloggen/oud/'+path,
      status_code:302, preserve_query_string:true, preserve_path_suffix:false,
      include_subdomains:false, subpath_matching:false
    }});
  }
  add('planning-cop.pages.dev',['','index.html','index.html/',...variants(paths)]);
  for (const host of ['app.cws-planning.com','app.cws-planning.nl']) add(host,variants(extra));
  // Cookie presence affects routing only. Access still authenticates every protected request.
  const expression = [
    'http.request.full_uri in $'+name, 'http.request.method eq "GET"',
    'not (http.cookie contains "CF_Authorization=")',
    'not any(http.request.headers["authorization"][*] ne "")',
    '(any(http.request.headers["sec-fetch-dest"][*] eq "document") or '+
      '(not any(http.request.headers["sec-fetch-dest"][*] ne "") and '+
      'any(http.request.headers["accept"][*] contains "text/html")))'
  ].join(' and ');
  const rule = {ref:name,description:'CWS Planning legacy documents v1',enabled:true,
    action:'redirect',expression,action_parameters:{from_list:{name,key:'http.request.full_uri'}}};
  return {list:{name,kind:'redirect',description:rule.description},items,rule};
}

function requireValue(ok, message) { if (!ok) throw new Error(message); }
function id(value) {
  requireValue(/^[0-9a-f]{32}$/i.test(value),'Ongeldige Cloudflare-ID.');
  return value;
}

export async function run(args, {env=process.env, request=fetch, log=console.log}={}) {
  const {list,items,rule} = plan();
  if (!args.length || (args.length===1 && args[0]==='--dry-run')) return {dryRun:true,list,items,rule};
  requireValue(args.length===1 && args[0]==='--apply','Gebruik --dry-run of --apply.');
  const account = id(env.CLOUDFLARE_ACCOUNT_ID);
  const token = env.CLOUDFLARE_API_TOKEN;
  requireValue(token && !/\s/.test(token),'CLOUDFLARE_API_TOKEN ontbreekt of is ongeldig.');
  async function api(path, body) {
    const res = await request('https://api.cloudflare.com/client/v4/accounts/'+account+path, {
      method:body?'POST':'GET', redirect:'error', signal:AbortSignal.timeout(20000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:body ? JSON.stringify(body) : undefined
    });
    const out = await res.json();
    if (path===entry && res.status===404 && out.success===false) return null;
    requireValue(res.ok && out.success && out.result && !out.result_info?.cursors?.after,
      'Cloudflare gaf geen compleet resultaat voor '+path+' (HTTP '+res.status+').');
    return out.result;
  }
  const current = await api(entry);
  if (current) {
    id(current.id);
    requireValue(current.kind==='root' && current.phase===phase && !current.rules.some(r=>
      r.ref===name || r.action_parameters?.from_list?.name===name),'Controleer bestaande redirectregels.');
  }
  requireValue(!(await api('/rules/lists')).some(l=>l.name===name),'Lijst bestaat al. Geen wijziging.');
  const created = await api('/rules/lists',list);
  requireValue(created.name===name && created.kind==='redirect','Onverwachte lijst.');
  const listId = id(created.id);
  log('Nieuwe lijst '+name+' '+listId);
  const endpoint = '/rules/lists/'+listId+'/items';
  const operation = id((await api(endpoint,items)).operation_id);
  for (let i=0;;i++) {
    const state = await api('/rules/lists/bulk_operations/'+operation);
    if (state.status==='completed') break;
    requireValue(i<30 && ['pending','running'].includes(state.status),'Lijstverwerking niet voltooid.');
    await wait(1000);
  }
  const actual = await api(endpoint+'?per_page=100');
  const bySource = new Map(actual.map(({redirect:r})=>[r.source_url,r]));
  requireValue(actual.length===items.length && items.every(({redirect:r})=>
    Object.entries(r).every(([k,v])=>bySource.get(r.source_url)?.[k]===v)),
    'Controle lijst mislukt. Geen regel geactiveerd.');
  // Append only. Never PUT an account ruleset, even when another admin edits it.
  const now = await api(entry);
  requireValue(now?.id===current?.id && now?.version===current?.version,'Regelset intussen gewijzigd.');
  const saved = current
    ? await api('/rulesets/'+current.id+'/rules',rule)
    : await api('/rulesets',{name:'Bulk Redirects',kind:'root',phase,rules:[rule]});
  const own = saved.rules.find(r=>r.ref===name);
  requireValue(own?.enabled && own.action==='redirect' && own.expression===rule.expression &&
    own.action_parameters?.from_list?.name===name,'Controleer de actieve regel direct in Cloudflare.');
  return {listId,ruleId:id(own.id),ref:name,count:items.length};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await run(process.argv.slice(2)),null,2)); }
  catch (error) { console.error(error.message); process.exitCode=1; }
}
