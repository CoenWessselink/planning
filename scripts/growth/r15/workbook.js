/* Single-sheet OOXML. All user strings are inline text, never formula instructions. */
(() => {
  'use strict';
  const M=globalThis.CWSBuild15;
  const encoder=new TextEncoder();
  const xml=x=>String(x).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  function column(n){let out='';for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;}
  const bytes=(...arr)=>new Uint8Array(arr.flatMap(([n,v])=>Array.from({length:n},(_,i)=>(v>>>(8*i))&255)));
  const u=n=>[2,n],v=n=>[4,n];
  function zip(files){
    let size=0,count=0,tailSize=0;const items=[],index=[];
    for(const [name,value] of Object.entries(files)){
      const key=encoder.encode(name),data=encoder.encode(value);let crc=-1;
      for(const b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
      const h=[u(20),u(0),u(0),u(0),u(33),v(~crc),v(data.length),v(data.length),u(key.length),u(0)];
      const a=bytes(v(0x04034b50),...h),b=bytes(v(0x02014b50),u(20),...h,u(0),u(0),u(0),v(0),v(size));
      items.push(a,key,data);index.push(b,key);size+=a.length+key.length+data.length;tailSize+=b.length+key.length;count++;
    }
    return new Blob([...items,...index,bytes(v(0x06054b50),u(0),u(0),u(count),u(count),v(tailSize),v(size),u(0))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  function workbook(d,lang){
    const rows=M.sheet(d,lang),last=column(rows[0].length-1);
    const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const links=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([type,target],i)=>`<Relationship Id="rId${i+1}" Type="${rel}/${type}" Target="${target}"/>`).join('')+'</Relationships>';
    const ns='application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const styles=`<styleSheet xmlns="${main}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FF13375A"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${['123456','D9E7F7','F1F6FC','DBF2EA'].map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">${[[0,0],[1,2],[2,3],[0,4],[2,5]].map(([f,c])=>'<xf numFmtId="0" fontId="'+f+'" fillId="'+c+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>').join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    const cols=rows[0].map((h,i)=>`<col min="${i+1}" max="${i+1}" width="${[14,34,36,22,55,27,17,17,13,22,27][i]||8}" customWidth="1"/>`).join('');
    const body=rows.map((r,j)=>`<row r="${j+1}" ht="${j?21:27}" customHeight="1">${r.map((x,i)=>{
      const s=j===0?1:j===1?2:i>=11&&x!==''?4:j%2?3:0;
      const val=typeof x==='number'?'t="n"><v>'+x+'</v>':'t="inlineStr"><is><t xml:space="preserve">'+xml(x)+'</t></is>';
      return '<c r="'+column(i)+(j+1)+'" s="'+s+'" '+val+'</c>';
    }).join('')}</row>`).join('');
    const sheet=`<worksheet xmlns="${main}"><dimension ref="A1:${last}${rows.length}"/><sheetViews><sheetView workbookViewId="0"><pane xSplit="5" ySplit="1" topLeftCell="F2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData><autoFilter ref="A1:${last}${rows.length}"/><pageSetup paperSize="8" orientation="landscape" fitToWidth="1" fitToHeight="1"/></worksheet>`;
    return zip({
      '[Content_Types].xml':`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ns}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ns}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ns}styles+xml"/></Types>`,
      '_rels/.rels':links([['officeDocument','xl/workbook.xml']]),
      'xl/workbook.xml':`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="CWS Planning" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels':links([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),
      'xl/styles.xml':styles,'xl/worksheets/sheet1.xml':sheet
    });
  }
  function readRows(rows,label){
    const normalized=v=>String(v??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[-_ ]+/g,' ');
    const cols=[['taak','task','activity','activiteit','aufgabe','vorgang','werkzaamheid','taaknaam'],['ploeg','team','crew','mannschaft','kolonne','afdeling','department','abteilung'],['startdatum','start','start date','beginn','startweek','start week','startwoche'],['einddatum','eind','einde','end','end date','ende','eindweek','end week','endwoche'],['uren','hours','stunden','uren totaal','total hours'],['voorgangers','voorganger','predecessors','vorganger'],['beschikbaar per week','available per week','verfugbar pro woche'],['taak id','task id','vorgangsnummer','id']];
    let mapping,header=-1;
    for(const [i,row] of rows.slice(0,20).entries()){
      const m=cols.map(group=>row.findIndex(h=>group.includes(normalized(h))));
      if(m.slice(0,5).every(n=>n>=0)){mapping=m;header=i;break;}
    }
    if(!mapping)throw Error('columns');
    let body=rows.slice(header+1).filter(r=>r.some(x=>normalized(x)));
    const root=['project','projekt'].includes(normalized(body[0]?.[0]))?body.shift():null;
    const anchor=M.sheetStart(rows[header],root,body);
    const custom=root&&rows[header][11]==='W1';
    if(!body.length||body.length>100)throw Error('limit');
    const parse=s=>{
      const a=String(s).trim();
      if(/^\d{1,2}$/.test(a))return Number(a);
      const m=/^(\d\d?)[.\/-](\d\d?)[.\/-](\d{4})$/.exec(a);
      const iso=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):a;
      if(!/^\d{4}-\d\d-\d\d$/.test(iso)||!Number.isFinite(Date.parse(iso))||M.date(iso)!==iso)throw Error('dates');
      return iso;
    };
    const get=(r,n)=>String(r[mapping[n]]??'').trim();
    const starts=body.map(r=>parse(get(r,2))), first=starts.slice().sort()[0];
    const start=typeof first==='string'?(anchor||M.date(first,-((new Date(first).getUTCDay()+6)%7))):M.monday();
    function week(x){
      if(typeof x!==typeof first)throw Error('dates');
      return typeof x==='number'?x:1+Math.floor((Date.parse(x)-Date.parse(start))/604800000);
    }
    const ids=new Map(),crews=[],colors=['#2366c3','#057a73','#7554ad','#956210','#0a7eab','#45803e','#596e87'];
    const tasks=body.map((r,i)=>{
      const id=get(r,7)||String(i+1),name=get(r,0).slice(0,140),team=get(r,1).slice(0,50);
      if(!name||!team||ids.has(id))throw Error('task');
      const a=week(starts[i]),b=week(parse(get(r,3))),h=Number(get(r,4)),available=Number(get(r,6)||160);
      if(a<1||b<a||b>52||!Number.isInteger(h)||h<1||h>10000)throw Error('task');
      let crew=crews.findIndex(c=>c.name===team);
      if(crew<0){crew=crews.length;crews.push({name:team,available,color:colors[crew%colors.length]});}
      if(crews[crew].available!==available)throw Error('crew');
      const after=get(r,5).split(/[,;]/).map(k=>k.trim()).filter(Boolean).map(k=>ids.get(k));
      ids.set(id,i+1);
      const explicit=custom?r.slice(10+a,11+b).map(Number):[];
      const alloc=explicit.length===b-a+1&&M.sum(explicit)===h?explicit:M.distribute(h,b-a+1);
      return {name,first:a,last:b,crew,after,alloc};
    });
    const weeks=Math.max(...tasks.map(t=>t.last),custom?rows[header].length-11:0);
    return M.validate({start,crews,tasks,weeks,project:String(root?.[2]||label).slice(0,80),label,id:'local',sector:'aannemer',intro:''});
  }
  M.workbook=workbook;M.readRows=readRows;
})();
