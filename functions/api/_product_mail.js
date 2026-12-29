import {chainTaskHtml} from './_chain_template.js';
import contract from './product-mail.json' with {type:'json'};

const escape=value=>String(value??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
function brandFor(product){
  if(!Object.hasOwn(contract.brands,product))throw new TypeError('Unknown mail product');
  return contract.brands[product];
}

export function productMailShell(product,title,body){
  const brand=brandFor(product);
  // The text mark and fluid table remain visible in image-blocking Word clients.
  const shell=product==='planning'?contract.planningShell:contract.shell;
  return shell.replace(/\{\{([a-z]+)\}\}/g,(_,key)=>key==='body'?body:escape(key==='title'?title:brand[key]));
}

function officialUrl(product,value){
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&brandFor(product).hosts.includes(url.hostname)?url:null;
  }catch{return null;}
}

function button(brand,url,label){
  if(brand===contract.brands.planning){
    return '<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt">'+
      '<tr><td style="padding:14px 0 0"><table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse"><tr>'+
      '<td align="center" bgcolor="'+brand.accent+'" style="border-radius:7px;mso-padding-alt:11px 12px">'+
      '<a href="'+escape(url.href)+'" style="display:block;padding:11px 12px;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;line-height:20px;text-decoration:none">'+
      escape(label)+'</a></td></tr></table></td></tr></table>';
  }
  return '<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:20px auto 0"><tr>'+
    '<td bgcolor="'+brand.accent+'" align="center" style="border-radius:8px;mso-padding-alt:13px 22px">'+
    '<a href="'+escape(url.href)+'" style="display:inline-block;padding:13px 22px;color:#ffffff;font:700 16px/1.35 Open Sans,Arial,Liberation Sans,sans-serif;text-decoration:none">'+
    escape(label)+'</a></td></tr></table>';
}

export function productMailCode(code,product){
  code=String(code);
  if(!/^\d{4,10}$/.test(code))throw new TypeError('Invalid code');
  if(product==='planning'){
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt">'+
      '<tr><td dir="ltr" align="center" bgcolor="#eff3f6" style="padding:10px 0;color:#102338;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:bold;line-height:30px;letter-spacing:2px">'+code+'</td></tr></table>';
  }
  return '<p dir="ltr" style="text-align:center;background:#eff3f6;color:#102338;padding:14px 6px;border-radius:8px;font:700 28px/1.4 DejaVu Sans Mono,Courier New,monospace;letter-spacing:3px">'+code+'</p>';
}

// Material drafts and existing queued messages can have inline product
// links without an action paragraph. Keep their visible destination intact.
function paragraph(product,value){
  if(product==='planning')return escape(value).replace(/\n/g,'<br>');
  return value.split(/(https:\/\/[^\s<>"]+)/g).map((part,index)=>{
    if(index%2===0)return escape(part).replace(/\n/g,'<br>');
    const target=part.replace(/[.,;!?]+$/,''),url=officialUrl(product,target);
    if(!url)return escape(part);
    return '<a href="'+escape(url.href)+'" style="color:#124c95;overflow-wrap:anywhere">'+escape(target)+'</a>'+escape(part.slice(target.length));
  }).join('');
}

// The private relay accepts plain text only. Promote just the final, server-
// generated action paragraph for an approved product route. A customer note
// earlier in the message must never supply a second or replacement button.
const planningActions={
  '/uitnodiging/':'Open invitation',
  '/beheer/':'Open your company workspace',
  '/app/':'Open planning',
  '/planning-delen/':'View work package',
  '/revisie/':'View saved revision',
  '/betalen/status/':'Open payment and invoice',
};
function planningAction(target,label){
  if(target?.href==='https://www.cws-planning.com/demo/aanvragen/?resume=1')return 'Open demo';
  if(target?.pathname==='/revisie/' && target.searchParams.get('kind')==='board-invitation'){
    // A board invitation and a revision share a reader but have different actions.
    const params=target.searchParams;
    if(['kind','token','lang'].some(key=>params.getAll(key).length!==1)
      || !/^[a-f0-9]{64}$/.test(params.get('token')))return null;
    // Older queued invitations may still carry a localized final line.
    const lang=params.get('lang');
    if(!['nl','en','de'].includes(lang))return null;
    if((lang==='nl' && label==='Uitnodiging openen') || (lang==='de' && label==='Einladung öffnen'))return label;
    return 'Open invitation';
  }
  if(target?.pathname==='/ketenplanning/' || (target?.pathname==='/app/' && target.searchParams.has('chain'))){
    const guest=target.pathname==='/ketenplanning/';
    const param=guest?'inviteId':'chain';
    if(target.searchParams.getAll(param).length!==1 || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(target.searchParams.get(param)))return null;
    const labels=guest?{nl:'Als gast bekijken en reageren',en:'View and respond as a guest',de:'Als Gast ansehen und antworten'}
      :{nl:'Reacties bekijken',en:'View responses',de:'Antworten ansehen'};
    const lang=target.searchParams.get('lang');
    return Object.hasOwn(labels,lang)?labels[lang]:null;
  }
  return planningActions[target?.pathname];
}
export function productTextMail(product,title,text){
  const brand=brandFor(product);
  const parts=String(text).replace(/\r\n?/g,'\n').trim().split(/\n{2,}/);
  const action=parts.at(-1).match(/^([^:\n]+): (https:\/\/[^\s<>"]+)$/);
  let cta='',guestButton=null;
  if(product==='planning'&&action&&parts.length>1){
    const url=officialUrl(product,action[2]);
    let destination=url;
    if(url?.origin==='https://www.cws-planning.com' && url.pathname==='/inloggen/' && url.hash.startsWith('#cws-open?')){
      const fields=new URLSearchParams(url.hash.slice('#cws-open?'.length));
      const next=fields.get('next');
      if(fields.getAll('next').length===1 && next?.startsWith('/') && !next.startsWith('//') && !/[\\\u0000-\u001f]/.test(next)){
        const target=new URL(next,url.origin);
        if(target.origin===url.origin)destination=target;
      }
    }
    if(url&&planningAction(destination,action[1])===action[1]){
      cta=button(brand,url,action[1]);
      if(destination.pathname==='/ketenplanning/'){
        const lang=destination.searchParams.get('lang');
        guestButton={base:url.href,lang};
        const [trial,order]={nl:['14 dagen gratis proberen','Abonnement afsluiten'],en:['Start a 14-day trial','Subscribe'],de:['14 Tage kostenlos testen','Abonnement abschließen']}[lang];
        const register=new URL('/inloggen/','https://www.cws-planning.com');
        register.searchParams.set('next','/beheer/?trial=1&guided=1&lang='+lang);
        cta+=button(brand,register,trial)+button(brand,new URL('/betalen/?lang='+lang,register),order);
      }
      parts.pop();
    }
  }
  const paragraphs=parts.map(part=>(guestButton&&chainTaskHtml(part,guestButton.base,guestButton.lang,escape))||paragraph(product,part));
  const intro=paragraphs.length>1?'<p style="margin:0 0 16px">'+paragraphs.shift()+'</p>':'';
  const details='<div style="background:#eff3f6;border-radius:8px;padding:16px;overflow-wrap:anywhere">'+paragraphs.join('<br><br>')+'</div>';
  return productMailShell(product,title,intro+details+cta);
}

export function productEventMail(product,event,options={}){
  if(!Object.hasOwn(contract.events,event))throw new TypeError('Unknown mail event');
  const brand=brandFor(product);
  const [subject,intro,action]=contract.events[event];
  const details=Object.entries(options.details||{}).filter(([,v])=>v!==null&&v!==undefined&&v!=='');
  const code=options.code==null?'':String(options.code),url=options.url?officialUrl(product,options.url):null;
  if(options.url&&!url)throw new TypeError('Unsupported mail destination');
  if(['verification','sign_in_code'].includes(event)&&!code)throw new TypeError('A code is required');
  if(code&&!options.expires)throw new TypeError('An expiry is required for a code');
  const validity=options.expires?'Valid until '+options.expires+'.':'';
  const warning=code?'Do not share this code. If you did not request it, you can ignore this message.':'';
  const rows=details.map(([k,v])=>'<tr><th scope="row" align="left" width="36%" style="padding:8px 12px;vertical-align:top">'+escape(k)+'</th>'+
    '<td style="padding:8px 12px;vertical-align:top">'+escape(v).replace(/\r?\n/g,'<br>')+'</td></tr>').join('');
  const html=productMailShell(product,subject,
    '<p style="margin:0 0 16px">'+escape(intro)+'</p>'+
    (rows?'<table class="details" width="100%" bgcolor="#eff3f6" cellpadding="0" cellspacing="0" style="table-layout:fixed;border-radius:8px">'+rows+'</table>':'')+
    (code?productMailCode(code,product):'')+
    (validity?'<p>'+escape(validity)+'</p>':'')+
    (warning?'<p>'+warning+'</p>':'')+
    (url&&action?button(brand,url,action):''));
  return {subject,html,text:[subject,intro,...details.map(([k,v])=>k+': '+v),code,url?.href,validity,warning,brand.contact].filter(Boolean).join('\n\n')};
}
