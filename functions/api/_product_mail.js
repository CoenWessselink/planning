import contract from './product-mail.json' with {type:'json'};

const escape=value=>String(value??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
export function productMailShell(product,title,body){
  const brand=contract.brands[product];if(!brand)throw new TypeError('Unknown mail product');
  return contract.shell.replace(/\{\{([a-z]+)\}\}/g,(_,key)=>key==='body'?body:escape(key==='title'?title:brand[key]));
}
function officialUrl(product,value){
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&contract.brands[product].hosts.includes(u.hostname)?u.href:null;}catch{return null;}
}
export function productTextMail(product,title,text){
  const content=String(text).split(/(https:\/\/[^\s<>"]+)/g).map(part=>{
    const clean=part.replace(/[.,;!?]+$/,''),url=officialUrl(product,clean);
    if(url)return '<a href="'+escape(url)+'" style="color:#174a83;overflow-wrap:anywhere">'+escape(clean)+'</a>'+escape(part.slice(clean.length));
    return escape(part).replace(/\n/g,'<br>');
  }).join('');
  return productMailShell(product,title,'<p style="overflow-wrap:anywhere">'+content+'</p>');
}
export function productEventMail(product,event,options={}){
  const spec=contract.events[event],brand=contract.brands[product];if(!spec||!brand)throw new TypeError('Unknown mail event');
  const [subject,intro,action]=spec,details=Object.entries(options.details||{}).filter(([,v])=>v!==null&&v!==undefined&&v!=='');
  const code=options.code==null?'':String(options.code),url=options.url?officialUrl(product,options.url):null;
  if(options.url&&!url)throw new TypeError('Unsupported mail destination');
  if(['verification','sign_in_code'].includes(event)&&(!/^\d{4,10}$/.test(code)||!options.expires))throw new TypeError('A code and expiry are required');
  if(code&&!/^\d{4,10}$/.test(code))throw new TypeError('Invalid code');
  const validity=options.expires?'Valid until '+options.expires+'.':'';
  const warning=code?'Do not share this code. If you did not request it, you can ignore this message.':'';
  const rows=details.map(([k,v])=>'<tr><th align="left" style="padding:4px 12px">'+escape(k)+'</th><td style="padding:4px 12px">'+escape(v)+'</td></tr>').join('');
  const button=url&&action?'<p style="text-align:center"><a href="'+escape(url)+'" style="display:inline-block;background:'+brand.accent+';padding:11px 20px;color:white;font-weight:bold;text-decoration:none">'+escape(action)+'</a></p>':'';
  const html=productMailShell(product,subject,'<p>'+escape(intro)+'</p>'+(rows?'<table role="presentation" width="100%" bgcolor="#eff3f6">'+rows+'</table>':'')+(code?'<p style="text-align:center;background:#eff3f6;padding:14px;font:700 30px monospace;letter-spacing:3px">'+code+'</p>':'')+button+(validity?'<p>'+escape(validity)+'</p>':'')+(warning?'<p>'+warning+'</p>':''));
  return {subject,html,text:[subject,intro,...details.map(([k,v])=>k+': '+v),code,url,validity,warning,brand.contact].filter(Boolean).join('\n\n')};
}
