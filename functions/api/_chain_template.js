// Both the private Worker and the REST mail adapter render the same plain text.
// Only preselect a response. These URLs never submit or override an agreement.
export const taskChoices = {
  nl: {accepted:'Accepteren',counter:'Wijzigen',rejected:'Afwijzen'},
  en: {accepted:'Accept',counter:'Change dates',rejected:'Reject'},
  de: {accepted:'Annehmen',counter:'Ändern',rejected:'Ablehnen'}
};

const colors = {accepted:['#087958','#fff'],counter:['#e8f2ff','#155bb7'],rejected:['#fff0ed','#a22d1f']};
const prefix='#cws-open?';

function destination(url) {
  if(url.origin==='https://www.cws-planning.com' && url.pathname==='/inloggen/' && url.hash.startsWith(prefix)){
    const fields=new URLSearchParams(url.hash.slice(prefix.length));
    if(fields.size!==1 || !fields.get('next')?.startsWith('/ketenplanning/?'))return null;
    return new URL(fields.get('next'),url.origin);
  }
  return url;
}

export function chainTaskLink(url, taskId, revision, choice){
  const outer=new URL(url),dest=destination(outer);
  if(!dest||dest.pathname!=='/ketenplanning/' || !Object.hasOwn(colors,choice))throw Error('Invalid invitation');
  dest.searchParams.set('task',taskId);
  dest.searchParams.set('revision',revision);
  dest.searchParams.set('choice',choice);
  if(outer!==dest)outer.hash=prefix+new URLSearchParams({next:dest.pathname+dest.search});
  return outer.href;
}

// base is the final server-generated guest button after host, route, language
// and UUID validation. Never promote URLs from notes, task names or subjects.
export function chainTaskHtml(part,base,lang,escape){
  const [title,...lines]=part.split('\n');
  if(!title||lines.length<1||lines.length>3)return '';
  let task='',rev='';
  const seen=new Set(), links=[];
  try {
    for(const line of lines){
      const m=/^([^:\n]+): (https:\/\/[^\s<>"]+)$/.exec(line);
      if(!m)return '';
      const dest=destination(new URL(m[2]));
      const id=dest.searchParams.get('task'),revision=dest.searchParams.get('revision'),choice=dest.searchParams.get('choice');
      if(!id||id.length>160||!/^\d{1,15}$/.test(revision)||Number(revision)<1||
        (task&&task!==id)||(rev&&revision!==rev)||seen.has(choice)||
        !Object.hasOwn(colors,choice)||taskChoices[lang]?.[choice]!==m[1]||
        chainTaskLink(base,id,revision,choice)!==m[2])return '';
      seen.add(choice);task=id;rev=revision;
      const [bg,ink]=colors[choice];
      links.push('<td align="center" bgcolor="'+bg+'" style="border-radius:7px;vertical-align:middle;mso-padding-alt:11px 1px">'+
        '<a style="display:block;text-decoration:none;font:bold 13px/18px Arial,Helvetica,sans-serif;overflow-wrap:anywhere;padding:12px 1px;color:'+ink+'" href="'+escape(m[2])+'">'+escape(m[1])+'</a></td>');
    }
  } catch{return '';}
  return '<div style="background:#fff;border:1px solid #cdddea;border-radius:8px;padding:12px 7px 8px">'+
    '<strong style="display:block;margin:0 6px 6px;color:#143861">'+escape(title)+'</strong>'+
    '<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="4" style="width:100%;table-layout:fixed"><tr>'+
    links.join('')+'</tr></table></div>';
}
