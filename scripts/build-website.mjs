import {cp,mkdir,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {growth} from './growth/growth.mjs';
import {PUBLIC_WEBSITE_ROUTES} from '../functions/_website-routing.js';

const root=process.cwd(),out=path.join(root,'dist-website');
const result=spawnSync(process.execPath,['website/generate.mjs'],{cwd:root,env:process.env,stdio:'inherit'});
if(result.status!==0)process.exit(result.status||1);
await rm(out,{recursive:true,force:true});
await mkdir(out,{recursive:true});
await cp(path.join(root,'website/public'),out,{recursive:true});
await mkdir(path.join(out,'assets'),{recursive:true});
await cp(path.join(root,'assets/website'),path.join(out,'assets/website'),{recursive:true});
await cp(path.join(root,'assets/fonts'),path.join(out,'assets/fonts'),{recursive:true});
await cp(path.join(root,'assets/legal'),path.join(out,'assets/legal'),{recursive:true});
// The public site needs only the shared presentation-language helper; keep all
// application state, routing and company modules out of this deployment.
await mkdir(path.join(out,'js/core'),{recursive:true});
await cp(path.join(root,'js/core/locale.js'),path.join(out,'js/core/locale.js'));
await cp(path.join(root,'_headers'),path.join(out,'_headers'));
// The mail logo is linked from external clients rather than an HTML page on this site.
const logo='assets/website/cws-logo-mail.png';
const png=await readFile(path.join(out,logo));
if(png.length<24 || png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a' ||
   png.readUInt32BE(16)!==128 || png.readUInt32BE(20)!==128 ||
   !png.equals(await readFile(path.join(root,logo))))throw new Error('Ongeldig mailbeeld in websitebuild.');
const headers=(await readFile(path.join(out,'_headers'),'utf8')).replace(/\r\n/g,'\n');
if(!headers.includes('/'+logo+'\n  ! Cross-Origin-Resource-Policy\n  Cross-Origin-Resource-Policy: cross-origin\n'))
  throw new Error('Het mailbeeld moet in externe e-mailclients kunnen laden.');
await writeFile(path.join(out,'_routes.json'),JSON.stringify({version:1,include:PUBLIC_WEBSITE_ROUTES,exclude:[]},null,2)+'\n');
const origin=process.env.CWS_APP_ORIGIN||process.env.CWS_APP_URL;
if(origin){
  const parsed=new URL(origin);
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.pathname!=='/')throw new Error('Ongeldige app-origin.');
  // Legacy public bookmarks need the same document-only handler as app links.
  const production=parsed.origin==='https://planning-cop.pages.dev' && process.env.CWS_PUBLIC_ORIGIN==='https://www.cws-planning.com';
  // The bridge has a fixed target and reads both the saved query and the
  // original hash. Preview hosts stay in their own test environment.
  const routes=['app','beheer','uitnodiging','revisie','planning-delen','materiaalplanning','ketenplanning','login','gantt'];
  const redirects=production?['','nl/'].flatMap(prefix=>routes.flatMap(route=>
    ['','/','/index.html','/index.html/'].map(suffix=>'/'+prefix+route+suffix+
      ' https://www.cws-planning.com/inloggen/oud/'+prefix+route+'/ 302'))):
    routes.slice(0,3).flatMap(route=>['/'+route+' '+parsed.origin+'/'+route+'/ 302','/'+route+'/* '+parsed.origin+'/'+route+'/:splat 302']);
  for(const prefix of ['','nl/'])for(const suffix of ['','/','/index.html','/index.html/']){
    redirects.push('/'+prefix+'prijzen'+suffix+' /tarieven/ 301');
  }
  await writeFile(path.join(out,'_redirects'),redirects.join('\n')+'\n');
}
growth(out,0);
import {addSiteShell} from './growth/site-shell.mjs';
await addSiteShell(out);
import {addPracticeExamples} from './growth/practice.mjs';
await addPracticeExamples(out);
import {refineHomepages} from './growth/home-focus.mjs';
await refineHomepages(out);
import {addWorkflow} from './growth/workflow.mjs';
await addWorkflow(out);
import {addHomeExperience} from './growth/home-experience.mjs';
await addHomeExperience(out);
import {addCustomerProof} from './growth/customer-proof.mjs';
await addCustomerProof(out);
import {improveSearchJourneys} from './growth/search-journeys.mjs';
await improveSearchJourneys(out);
import {addTrialNavigation} from './growth/trial-navigation.mjs';
await addTrialNavigation(out);
import {addAnalytics} from './growth/analytics.mjs';
await addAnalytics(out);
import {enrich} from './r07.mjs';
enrich(out);
import {grow} from './growth/r11/growth.mjs';
grow(out);
import {improveSearch} from './growth/r12.mjs';
improveSearch(out);
import {addSchedules} from './growth/r13.mjs';
addSchedules(out);
import {addConstruction} from './growth/r14/build.mjs';
addConstruction(out);
import {construction} from './growth/r15/build.mjs';
construction(out);
import {addPartnerDemo} from './growth/partner-demo.mjs';
await addPartnerDemo(out);
import {linkPlanningCases} from './growth/planning-cases/render.mjs';
linkPlanningCases(out);
import {addEditorial} from './growth/editorial/render.mjs';
addEditorial(out);
const files=[];
async function walk(dir){for(const item of await readdir(dir,{withFileTypes:true})){const absolute=path.join(dir,item.name);if(item.isDirectory())await walk(absolute);else files.push(path.relative(out,absolute).split(path.sep).join('/'));}}
await walk(out);
const errors=[];
for(const name of files){
  if(/\.(sql|sqlite|db|env|toml|zip|log)$/i.test(name)||/(^|\/)(node_modules|functions|migrations|scripts|tests|\.git)(\/|$)/.test(name))errors.push('Niet-openbaar bestand: '+name);
  if(!name.endsWith('.html'))continue;
  const text=await readFile(path.join(out,name),'utf8');
  for(const [,url] of text.matchAll(/(?:src|href|poster)=["']([^"'#?]+)(?:[?#][^"']*)?["']/gi)){
    if(/^(https?:|data:|mailto:|tel:|blob:)/.test(url))continue;
    if(['/app/','/beheer/','/inloggen/','/uitnodiging/'].some(route=>url.startsWith(route)))continue;
    const target=path.resolve(out,url.startsWith('/')?url.slice(1):path.join(path.dirname(name),url));
    if(!target.startsWith(out+path.sep)&&target!==out){errors.push(name+' buiten output: '+url);continue;}
    try{await stat(target);}catch{errors.push(name+' ontbrekende verwijzing: '+url);}
  }
}
if(errors.length)throw new Error(errors.join('\n'));
console.log(`Openbare website gecontroleerd: ${files.length} bestanden; uitvoer ${out}`);
