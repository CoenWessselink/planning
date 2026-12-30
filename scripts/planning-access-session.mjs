// Offline only. Build an update for one dedicated, preselected Planning user policy.
// Never shorten the token checks or edit the global/team session from the application.
import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {ENVIRONMENTS} from './build-release.mjs';

export const planningSessionDuration = '720h';
export function planningPolicy(application, policy, environment, userPolicyId) {
  if(!Object.hasOwn(ENVIRONMENTS,environment) || !application?.aud ||
     application.aud!==ENVIRONMENTS[environment].accessAudience || application.type!=='self_hosted'){
    throw Error('De opgegeven omgeving en de CWS Planning-applicatie komen niet overeen.');
  }
  if(!userPolicyId || !policy?.id || policy.id!==userPolicyId || policy.app_count!==1 ||
     !Array.isArray(application.policies) || !application.policies.some(p=>p.id===userPolicyId)){
    throw Error('Alleen een eigen gebruikerspolicy van deze Planning-applicatie is toegestaan.');
  }
  if(policy.decision!=='allow' || !policy.name || !Array.isArray(policy.include) || !policy.include.length ||
     /\b(guest|gast|support|beheer|admin|demo|service)\b/i.test(policy.name) ||
     policy.include.some(rule=>rule.everyone || rule.service_token || rule.any_valid_service_token)){
    throw Error('Gebruik een afgebakende policy voor reguliere gebruikers.');
  }
  // Start with the complete policy. Keep all rules, MFA requirements and exclusions.
  const body=structuredClone(policy);
  for(const key of ['id','created_at','updated_at','app_count','reusable'])delete body[key];
  return {...body,session_duration:planningSessionDuration};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [environment,policyId,appFile,policyFile,output]=process.argv.slice(2);
  if(!output)throw Error('Gebruik planning-access-session.mjs <preview|production> <policy-id> <app.json> <policy.json> <nieuwe-policy.json>');
  async function load(file){
    const json=JSON.parse(await readFile(file,'utf8'));
    return json.result??json;
  }
  const body=planningPolicy(await load(appFile),await load(policyFile),environment,policyId);
  await writeFile(output,JSON.stringify(body,null,2)+'\n',{flag:'wx',mode:0o600});
  console.info('Gebruikerspolicy voor 720 uur lokaal klaargezet. Cloudflare is ongewijzigd.');
}
