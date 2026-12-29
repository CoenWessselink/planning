/* MSPDI and GAN require numeric task IDs. Keep the corresponding source
   identifiers in an optional XML comment, without serialising any app state.
   They enter the same visible mapping, review and permission checks as typed
   values. Neither a tenant ID nor an internal project ID is restored. */
(function(root){
  'use strict';
  const marker='<!--CWS-PROJECT-KEYS-1:';
  const maxEncoded=2097152;
  const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const valid=s=>typeof s==='string'&&s.length>0&&s.length<=256&&s===s.trim()&&
    /^[\p{L}\p{N}_(][\p{L}\p{N}\p{M} ._()\/:+#-]*$/u.test(s)&&!(s in Object.prototype)&&s!=='prototype';
  const uid=s=>typeof s==='string'&&/^[1-9]\d{0,8}$/.test(s);
  function message(){
    const lang=root.CWSLocale?.get?.();
    return ({en:'Invalid project or task identifiers. Check the original file before re-importing.',
      de:'Ungültige Projekt- oder Vorgangsnummern. Vor dem erneuten Import die Originaldatei prüfen.'})[lang]||
      'Ongeldige project- of taaknummers. Controleer het oorspronkelijke bestand vóór herimport.';
  }
  function check(ok){if(!ok)throw Error(message());}
  // P6 requires a project code even where CWS has no project number.
  function placeholder(name){
    let n=2166136261;
    for(const c of String(name).trim().replace(/\s+/g,' '))n=Math.imul(n^c.codePointAt(0),16777619);
    return 'CWS-NR0-'+(n>>>0).toString(36).toUpperCase();
  }
  function mapping(value){
    check(Array.isArray(value)&&value.length===2);
    const [nr,pairs]=value;
    check((nr===''||valid(nr))&&Array.isArray(pairs)&&pairs.length>0&&pairs.length<5000);
    const map=new Map(),used=new Set();
    for(const pair of pairs){
      check(Array.isArray(pair)&&pair.length===2);
      const [id,source]=pair;
      check(uid(id)&&valid(source)&&!map.has(id)&&!used.has(norm(source)));
      map.set(id,source);used.add(norm(source));
    }
    return {nr,map};
  }
  function comment(nr,leaves){
    const value=[nr,leaves.map(t=>[t.uid,String(t.sourceId||t.uid).trim()])];
    mapping(value);
    const bytes=new TextEncoder().encode(JSON.stringify(value));
    check(bytes.length<=maxEncoded*3/4);
    let chars='';
    for(let i=0;i<bytes.length;i+=8192)chars+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return marker+btoa(chars)+'-->\n';
  }
  function parse(encoded){
    check(encoded.length>0&&encoded.length<=maxEncoded&&encoded.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(encoded));
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return mapping(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
  }
  function recover(sheet,keys){
    const rows=sheet.rows,header=rows[0].values;
    const type=header.indexOf('Row type'),id=header.indexOf('Task ID'),pred=header.indexOf('Predecessors'),name=header.indexOf('Task');
    check(Math.min(type,id,pred,name)>=0&&!header.includes('Project number')&&rows[1].values[type]==='project');
    const tasks=rows.slice(2).filter(r=>r.values[type]==='task');
    const ids=new Set(tasks.map(r=>r.values[id]));
    check(ids.size===tasks.length&&ids.size===keys.map.size&&tasks.every(r=>keys.map.has(r.values[id])));
    const names=new Set(rows.slice(2).map(r=>norm(r.values[name])));
    const refs=new Set(keys.map.values());
    const changed=rows.map((row,index)=>{
      const values=row.values.slice();
      values.push(index===0?'Project number':index===1?keys.nr:'');
      if(values[type]==='task'){
        const own=values[id];values[id]=keys.map.get(own);
        if(values[pred])values[pred]=values[pred].split(';').map(ref=>{
          const match=/^([1-9]\d{0,8})((?:FS|SS|FF|SF)(?:[+-]\d{1,4})?)$/.exec(ref);
          check(match&&match[1]!==own&&keys.map.has(match[1]));
          const key=keys.map.get(match[1]),link=key+match[2];
          check(!refs.has(link)&&!names.has(norm(link)));
          return link;
        }).join(';');
      }
      return {...row,values};
    });
    return {...sheet,rows:changed};
  }
  async function restore(book,source){
    const sheet=book?.sheets?.[0];
    if(!sheet||book.sheets.length!==1)return book;
    if(sheet.sourceType==='primavera'){
      const header=sheet.rows[0]?.values||[],project=sheet.rows[1]?.values||[];
      const nr=header.indexOf('Project number'),name=header.indexOf('Project name');
      if(nr<0||name<0||!project[name]||project[nr]!==placeholder(project[name]))return book;
      const rows=sheet.rows.slice(),values=project.slice();values[nr]='';rows[1]={...rows[1],values};
      return {...book,sheets:[{...sheet,rows,sourceProjectKey:''}]};
    }
    if(!['mspdi','ganttproject'].includes(sheet.sourceType)||!source)return book;
    const budget=maxEncoded+16400;
    const prefix=typeof source==='string'?source.slice(0,budget):await source.slice(0,budget).text();
    const start=/^\s*(?:<\?xml[^?]{0,512}\?>\s*)?<(?:Project|project)\b[^>]{0,12000}>\s*/.exec(prefix);
    if(!start||!prefix.startsWith(marker,start[0].length))return book;
    const pos=start[0].length+marker.length,end=prefix.indexOf('-->',pos);
    try{
      check(end>=pos);
      const keys=parse(prefix.slice(pos,end));
      return {...book,sheets:[recover(sheet,keys)]};
    }catch{throw Error(message());}
  }
  function restoreLocal(book,value){
    if(book.sheets?.length!==1)return book;
    return {...book,sheets:[recover(book.sheets[0],mapping(value))]};
  }
  root.CWSExportKeys=Object.freeze({comment,restore,restoreLocal,placeholder});
})(window);
