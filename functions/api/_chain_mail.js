import {chainTaskLink,taskChoices} from './_chain_template.js';
import {sendInboxEmail} from './_mail.js';
import {customerMailUrl} from './_mail_layout.js';
import {settingsOf,now,allowed,sourceGate,stateFor,sourceProject,refresh,needsReply} from './_chain.js';

const copy={
  nl:{
    invite:'Uitnodiging voor de planning',remind:'Herinnering om te reageren',change:'Planning gewijzigd, beoordeel de gewijzigde taken',review:'Besluit over uw tegenvoorstel',respond:'Nieuwe reactie op uw planning',
    accepted:'Akkoord',counter:'Tegenvoorstel',rejected:'Niet akkoord',declined:'Doet niet mee',
    paid:'Alleen overnemen in uw eigen bedrijfsplanning vereist een actief abonnement. U kunt CWS Planning 14 dagen proberen of een abonnement afsluiten.',
    open:'Als gast bekijken en reageren',manage:'Reacties bekijken'
  },
  en:{
    invite:'Schedule invitation',remind:'Reminder to respond',change:'Schedule updated, review the changed tasks',review:'Decision on your counterproposal',respond:'New response to your schedule',
    accepted:'Agreed',counter:'Counterproposal',rejected:'Disagreed',declined:'Not participating',
    paid:'Only importing into your own company schedule requires an active subscription. Try CWS Planning for 14 days or subscribe.',
    open:'View and respond as a guest',manage:'View responses'
  },
  de:{
    invite:'Einladung zur Terminplanung',remind:'Erinnerung an Ihre Antwort',change:'Plan geändert, bitte prüfen Sie die betroffenen Aufgaben',review:'Entscheidung über Ihren Gegenvorschlag',respond:'Neue Antwort zu Ihrer Planung',
    accepted:'Zugestimmt',counter:'Gegenvorschlag',rejected:'Abgelehnt',declined:'Nimmt nicht teil',
    paid:'Nur für die Übernahme in die eigene Unternehmensplanung brauchen Sie ein aktives Abonnement. Testen Sie CWS Planning 14 Tage oder schließen Sie ein Abonnement ab.',
    open:'Als Gast ansehen und antworten',manage:'Antworten ansehen'
  }
};
export function chainUrl(env,row,manager=false){
  const origin=new URL(env.CWS_APP_ORIGIN||env.CWS_APP_URL);
  if(origin.username||origin.password||!(origin.protocol==='https:'||origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)))throw Error('Invalid app origin');
  const dest=new URL(manager?'/app/':'/ketenplanning/',origin);
  dest.search=new URLSearchParams(manager?{app:'gantt',projectId:row.project_id,chain:row.id,sharedCompany:row.company_id,lang:row.lang}:{inviteId:row.id,lang:row.lang});
  return customerMailUrl(dest.href);
}
const line=(v,max=200)=>String(v||'').replace(/[\x00-\x1f\x7f\u2028\u2029]/g,' ').slice(0,max).replace(/[\uD800-\uDBFF]$/,'');
const messageCopy={
  nl:{comment:'Nieuwe opmerking',permissions:'Toegangsrechten aangepast',receipt:'Uw reactie is vastgelegd',removed:'Taak vervallen',
    when:'Reageren uiterlijk op',revision:'Versie',more:'Open de planning voor alle werkzaamheden.',confirm:'Kies per taak en bevestig in CWS Planning. Met Wijzigen stelt u andere datums voor.',
    login:'Meld u met het uitgenodigde e-mailadres aan. U kunt gratis als gast deelnemen.',rights:'Rechten',print:'Afdrukken',read:'Bekijken'},
  en:{comment:'New comment',permissions:'Access updated',receipt:'Your response has been recorded',removed:'Task removed',
    when:'Please respond by',revision:'Version',more:'Open the schedule to see all tasks.',confirm:'Select a response per task and confirm it in CWS Planning. Change dates lets you make a proposal.',
    login:'Sign in with the invited email address. Guest access is free.',rights:'Permissions',print:'Print',read:'View'},
  de:{comment:'Neuer Kommentar',permissions:'Zugriffsrechte geändert',receipt:'Ihre Antwort wurde erfasst',removed:'Aufgabe entfallen',
    when:'Antwort bis',revision:'Version',more:'Öffnen Sie den Plan für alle Aufgaben.',confirm:'Wählen Sie pro Aufgabe eine Antwort und bestätigen Sie sie in CWS Planning. Mit Ändern schlagen Sie andere Termine vor.',
    login:'Melden Sie sich mit der eingeladenen E-Mail-Adresse an. Als Gast können Sie kostenlos teilnehmen.',rights:'Rechte',print:'Drucken',read:'Ansehen'}
};
function message(row,project,action,events,manager,url) {
  const language=Object.hasOwn(copy,row.lang)?row.lang:'nl',c={...copy[language],...messageCopy[language]};
  const settings=settingsOf(row),tasks=JSON.parse(row.tasks_json),byId=new Map(tasks.map(r=>[r.id,r]));
  const {permissions:p}=settings;
  const isInvitation=['invite','remind','permissions'].includes(action);
  const title=action==='respond'&&!manager?c.receipt:c[action];
  const states=[...new Set(events.filter(e=>e.action!=='comment'&&e.action!=='change').map(e=>c[e.status]).filter(Boolean))].join(' · ');
  const subject=[states||title,line(project.name)].join(' — ').slice(0,190);
  const partner=[row.external_company,row.display_name].filter(Boolean).map(v=>line(v)).join(' · ');
  const address=[line(row.company_name),row.invitedBy&&line(row.invitedBy),partner].filter(Boolean).join(' → ');
  const formatter=new Intl.DateTimeFormat(language,{dateStyle:'medium',timeZone:'UTC'});
  const dt=new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Amsterdam'});
  const dates=(a,b)=>a?formatter.format(new Date(a))+(a!==b&&b?' – '+formatter.format(new Date(b)):''):'';
  const lines=[title,address,c.revision+' '+row.revision];
  const choices=taskChoices[language];
  const allowedActions=Object.keys(choices).filter(v=>v==='counter'?p.counter:p.respond);
  const taskPart=task=>{
    let part=line(task.title)+' · '+dates(task.start,task.end);
    for(const choice of allowedActions)part+='\n'+choices[choice]+': '+chainTaskLink(url,task.id,row.revision,choice);
    return part;
  };
  if(isInvitation){
    if(p.reshare)lines.push({
      nl:'U mag uw taken verder delen. De projectbeheerder ziet wie u uitnodigt en de reacties van alle partners.',
      en:'You may share your tasks with other partners. The project manager sees who you invite and all partner responses.',
      de:'Sie dürfen Ihre Aufgaben weitergeben. Die Projektleitung sieht, wen Sie einladen, und alle Rückmeldungen.'
    }[language]);
    if(settings.message)lines.push(line(settings.message,1000));
    if(settings.respondBy)lines.push(c.when+' '+dates(settings.respondBy));
    if(action==='permissions')lines.push(c.rights+' · '+[c.read,p.comment&&c.comment,p.print&&c.print,...allowedActions.map(k=>choices[k])].filter(Boolean).join(' · '));
    if(settings.mailActions){
      let bytes=0;
      for(const task of tasks){
        if(task.unavailable||action==='remind'&&!['pending','review'].includes(task.status))continue;
        const part=taskPart(task);
        bytes+=part.length;
        if(bytes>23500){lines.push(c.more);break;}
        lines.push(part);
      }
      if(allowedActions.length)lines.push(c.confirm);
    }
  }else{
    const linked=new Set();
    let size=0;
    for(const ev of events){
      const task=byId.get(ev.taskId)||(!ev.taskId&&ev.action==='comment'?{title:project.name}:null);
      if(!task)continue;
      const isGuest=ev.actor===row.email;
      const author=[line(ev.actorName&&(!ev.actorName.includes('@')||manager||isGuest)?ev.actorName:isGuest?row.display_name:row.company_name),
        line(ev.actorCompany||(isGuest?row.external_company:row.company_name))];
      const who=[...new Set(author.filter(Boolean))].concat(ev.at?[dt.format(new Date(ev.at))+' (Europe/Amsterdam)']:[]).join(' · ');
      const status=ev.unavailable?c.removed:ev.action==='comment'?c.comment:ev.action==='change'?c.change:c[ev.status];
      const before=ev.action==='comment'?'':dates(ev.oldStart||task.oldStart||(ev.status==='counter'?task.start:null),ev.oldEnd||task.oldEnd||(ev.status==='counter'?task.end:null));
      const after=ev.unavailable?'':dates(ev.start,ev.end);
      const content=[[line(task.title),status].filter(Boolean).join(' · '),who,[before,after].filter(Boolean).join(' → '),line(ev.note||ev.reason,1000)].filter(Boolean).join('\n');
      size+=content.length;if(size>24500){lines.push(c.more);break;}
      lines.push(content);
      if(action==='change'&&!manager&&task.status==='review'&&!task.unavailable&&
        settings.mailActions&&allowedActions.length&&!linked.has(task.id)){
        const part=taskPart(task);
        size+=part.length;if(size>24500){lines.push(c.more);break;}
        linked.add(task.id);lines.push(part);
      }
    }
    if(linked.size)lines.push(c.confirm);
  }
  if(!manager){lines.push(c.login);if(isInvitation)lines.push(c.paid);}
  lines.push((manager?c.manage:c.open)+': '+url);
  return {subject,text:lines.filter(Boolean).join('\n\n')};
}

export async function notify(db,env,row,project,action,events=[]){
  // Separate deliveries keep recipient addresses private. The return value
  // concerns the primary addressee; no retry on uncertain provider acceptance.
  const ownerFirst=action==='respond'||action==='comment'&&events[0]?.actor===row.email;
  const both=['respond','review','comment','change'].includes(action);
  const order=both?[!ownerFirst,ownerFirst]:[false];
  let status='sending';
  for(const manager of order){
    const recipient=manager?row.created_by:row.email;
    status='sending';
    try{
      const payload=message(row,project,action,events,manager,chainUrl(env,row,manager));
      const result=await sendInboxEmail(env,{recipient,notificationId:'chain:'+crypto.randomUUID(),...payload});
      status=result.status;
      if(manager===ownerFirst)await db.prepare('UPDATE cws_chain SET delivery_status=? WHERE id=? AND revision=?').bind(status,row.id,row.revision).run();
    }catch{ /* The claim is durable. Never replay a possibly accepted message. */ }
  }
  return status;
}

// The existing private five-minute worker checks changed states and sends a
// single reminder after 72h. Claim before network I/O, even across cron races.
export async function dispatchChainMail(db,env){
  const result={sent:0,skipped:0};
  const query=`SELECT i.*,c.name AS company_name FROM cws_chain i JOIN cws_companies c ON c.id=i.company_id
    JOIN app_state s ON s.tenant_id=i.company_id AND s.state_key='main'
    WHERE i.revoked_at IS NULL AND (i.expires_at IS NULL OR julianday(i.expires_at)>julianday('now'))
    AND (i.changed_at IS NOT NULL OR i.remind_at<=? OR i.observed_version<>s.version)
    ORDER BY (i.changed_at IS NOT NULL) DESC, i.remind_at<=? DESC,random() LIMIT 12`;
  const ts=now(),cache=new Map();
  for(let row of (await db.prepare(query).bind(ts,ts).all()).results){
    try{
      if(!await allowed(db,sourceGate(row))){result.skipped++;continue;}
      if(!cache.has(row.company_id))cache.set(row.company_id,await stateFor(db,row.company_id));
      const source=cache.get(row.company_id),project=sourceProject(source,row.project_id);
      row=await refresh(db,row,source);
      const changed=!!row.changed_at;
      if(!changed&&(!row.remind_at||row.remind_at>ts||!needsReply(JSON.parse(row.tasks_json))))continue;
      const gate=sourceGate(row);
      let events=[];
      if(changed){
        // A recipient can respond before the periodic worker runs. Read the
        // change records themselves instead of relying on the latest status.
        const firstRevision=row.changed_revision||1;
        const logs=await db.prepare(`SELECT events_json FROM cws_chain_events WHERE invite_id=?
          AND revision BETWEEN ? AND ? ORDER BY revision DESC`).bind(row.id,firstRevision,row.revision).all();
        for(const entry of logs.results){
          const changes=JSON.parse(entry.events_json).filter(e=>e.action==='change');
          if(changes.length){events.push(...changes);if(!row.changed_revision)break;}
        }
      }
      const claim=await db.prepare(`UPDATE cws_chain SET changed_at=NULL,changed_revision=NULL,remind_at=?,last_sent=?,delivery_status='sending'
        WHERE id=? AND revision=? AND revoked_at IS NULL
        AND ${changed?'changed_at IS NOT NULL':'changed_at IS NULL AND remind_at<=?'}
        AND ${gate.sql}`).bind(changed?row.remind_at:null,ts,row.id,row.revision,...(changed?[]:[ts]),...gate.values).run();
      if(claim.meta?.changes){
        if(await notify(db,env,row,project,changed?'change':'remind',events)==='sent')result.sent++;
      }
    }catch{result.skipped++;}
  }
  return result;
}
