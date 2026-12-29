import {sendInboxEmail} from './_mail.js';
import {customerMailUrl} from './_mail_layout.js';
import {now,allowed,sourceGate,stateFor,sourceProject,refresh,needsReply} from './_chain.js';

const copy={
  nl:{
    invite:'Uitnodiging voor de planning',remind:'Herinnering om te reageren',change:'Planning gewijzigd, beoordeel de gewijzigde taken',review:'Besluit over uw tegenvoorstel',respond:'Nieuwe reactie op uw planning',
    accepted:'Akkoord',counter:'Tegenvoorstel',rejected:'Niet akkoord',declined:'Doet niet mee',
    guest:'Log in met het uitgenodigde e-mailadres. U kunt als gast gratis per taak akkoord geven, afwijzen of een tegenvoorstel doen.',
    paid:'Alleen overnemen in uw eigen bedrijfsplanning vereist een actief abonnement. U kunt CWS Planning 14 dagen proberen of een abonnement afsluiten.',
    open:'Als gast bekijken en reageren',manage:'Reacties bekijken'
  },
  en:{
    invite:'Schedule invitation',remind:'Reminder to respond',change:'Schedule updated, review the changed tasks',review:'Decision on your counterproposal',respond:'New response to your schedule',
    accepted:'Agreed',counter:'Counterproposal',rejected:'Disagreed',declined:'Not participating',
    guest:'Sign in with the invited email address. As a guest you can accept, decline or suggest different dates for each task for free.',
    paid:'Only importing into your own company schedule requires an active subscription. Try CWS Planning for 14 days or subscribe.',
    open:'View and respond as a guest',manage:'View responses'
  },
  de:{
    invite:'Einladung zur Terminplanung',remind:'Erinnerung an Ihre Antwort',change:'Plan geändert, bitte prüfen Sie die betroffenen Aufgaben',review:'Entscheidung über Ihren Gegenvorschlag',respond:'Neue Antwort zu Ihrer Planung',
    accepted:'Zugestimmt',counter:'Gegenvorschlag',rejected:'Abgelehnt',declined:'Nimmt nicht teil',
    guest:'Melden Sie sich mit der eingeladenen E-Mail-Adresse an. Als Gast können Sie jede Aufgabe kostenlos bestätigen, ablehnen oder andere Termine vorschlagen.',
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
const line=v=>String(v||'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,200);
export async function notify(db,env,row,project,action,events=[]){
  const manager=action==='respond',recipient=manager?row.created_by:row.email;
  const c=copy[row.lang]||copy.nl;
  const states=[...new Set(events.map(e=>c[e.status]).filter(Boolean))].join(' · ');
  const name=manager?row.external_company||row.display_name||row.email:row.company_name;
  const subject=[states||c[action],line(project.name)].join(' — ').slice(0,190);
  const text=[c[action],line(name)+' · '+line(project.name),states,
    manager?'':c.guest,manager?'':c.paid,
    (manager?c.manage:c.open)+': '+chainUrl(env,row,manager)].filter(Boolean).join('\n\n');
  let status='sending';
  try{
    const result=await sendInboxEmail(env,{recipient,notificationId:'chain:'+crypto.randomUUID(),subject,text});
    status=result.status;
    if(!manager)await db.prepare('UPDATE cws_chain SET delivery_status=? WHERE id=? AND revision=?').bind(status,row.id,row.revision).run();
  }catch{ /* The claim is durable. Never replay a possibly accepted message. */ }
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
      const claim=await db.prepare(`UPDATE cws_chain SET changed_at=NULL,remind_at=?,last_sent=?,delivery_status='sending'
        WHERE id=? AND revision=? AND revoked_at IS NULL
        AND ${changed?'changed_at IS NOT NULL':'changed_at IS NULL AND remind_at<=?'}
        AND ${gate.sql}`).bind(changed?row.remind_at:null,ts,row.id,row.revision,...(changed?[]:[ts]),...gate.values).run();
      if(claim.meta?.changes&&await notify(db,env,row,project,changed?'change':'remind')==='sent')result.sent++;
    }catch{result.skipped++;}
  }
  return result;
}
