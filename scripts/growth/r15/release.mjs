// One local, unpublished build. Does not sign or deploy a production release.
import path from 'node:path';
import {mkdir,mkdtemp,cp,copyFile,readFile,writeFile} from 'node:fs/promises';
import {ROOT,TARGETS,ENVIRONMENTS,COMPATIBILITY_DATE,copyPrivateSharedModules,validateConfig,validatePublicRoutes,validateDemoRoutes,packageSnapshot,run,runWrangler} from '../../build-release.mjs';
import {standalone} from './build.mjs';

const parent=path.join(ROOT,'.release');
await mkdir(parent,{recursive:true});
const output=await mkdtemp(path.join(parent,'planning-r15-'));
console.log('R15 local package',output);
const base={...process.env};
for(const name of Object.keys(base))if(/^(?:CWS_|MOLLIE_|RESEND_|ACCESS_|CLOUDFLARE_|CF_|POLICY_AUD|WRANGLER_)/i.test(name))delete base[name];
const config=ENVIRONMENTS.production;
const env={...base,CWS_APP_ORIGIN:config.appOrigin,CWS_PUBLIC_ORIGIN:config.publicOrigin,CWS_DEMO_URL:config.demoOrigin,CWS_PUBLIC_INDEXING:'false',npm_config_offline:'true',WRANGLER_SEND_METRICS:'false'};
const node=(...args)=>run(process.execPath,args,{cwd:ROOT,env});
await node('--test','tests/release/unit/construction-dashboard.test.mjs','tests/release/unit/construction-import.test.mjs');
const builds={};
for(const [target,script,folder] of [['app','static','dist'],['demo','demo','dist-demo'],['website','website','dist-website']]){
  env.CWS_PUBLIC_INDEXING=String(target==='website');
  await node('scripts/build-'+script+'.mjs');
  if(target==='app')await node('scripts/verify-dist.mjs');
  const dir=path.join(output,target);
  await mkdir(dir);
  await cp(path.join(ROOT,folder),path.join(dir,'dist'),{recursive:true});
  await cp(path.join(ROOT,target==='demo'?'demo/functions':'functions'),path.join(dir,'functions'),{recursive:true});
  if(target!=='demo')await copyPrivateSharedModules(ROOT,dir);
  await copyFile(path.join(ROOT,TARGETS[target].config),path.join(dir,'wrangler.toml'));
  validateConfig(await readFile(path.join(dir,'wrangler.toml'),'utf8'),target);
  if(target==='demo')await validateDemoRoutes(dir);
  if(target==='website')await validatePublicRoutes(dir);
  const compiled=path.join(output,'.checks',target);
  await mkdir(compiled,{recursive:true});
  await runWrangler(['pages','functions','build','functions','--outdir='+compiled,'--compatibility-date='+COMPATIBILITY_DATE],
      {cwd:dir,env,logPath:path.join(output,'compile-'+target+'.log')});
  if(target==='website')await validatePublicRoutes(dir);
  builds[target]=await packageSnapshot(dir,target);
  console.log('R15 compiled',target,Object.keys(builds[target].files).length);
}
await node('scripts/growth/r11/audit.mjs');
await node('scripts/growth/r15/audit.mjs');
const vendor=await readFile(path.join(ROOT,'node_modules/jspdf/dist/jspdf.umd.min.js'),'utf8');
await writeFile(path.join(output,'CWS-Planning-R15.html'),standalone(0,vendor));
await writeFile(path.join(output,'local-build.json'),JSON.stringify({name:'CWS Planning R15',published:false,builds},null,2));
console.log('PASS R15 app + demo + website',output);
