import {pdfLayout,writeCwsPages,supportsInvoiceText} from './_billing_pdf.js';
import {httpError} from './_validation.js';
import {currentActor,enabledRecipient} from './_planboard_revision_mail.js';
import {workboardDay} from './_workboard_publication.js';

const labels={
  nl:['nl-NL','Planbord','Pagina','Regel','Zichtbare selectie','Kolommen','Vervolg'],
  en:['en-GB','Planboard','Page','Row','Visible selection','Columns','Continued'],
  de:['de-DE','Plantafel','Seite','Zeile','Sichtbare Auswahl','Spalten','Fortsetzung']
};
const tooLarge=()=>httpError('Maak een kleinere selectie voor deze revisie-PDF.',413,'BOARD_PDF_LIMIT');
function checked(text){
  if(!supportsInvoiceText(text))throw httpError('De selectie bevat een teken dat niet kan worden afgedrukt. Controleer de tekst.',422,'BOARD_PDF_GLYPH');
  return text;
}

// The PDF is produced from precisely the recipient representation. Every band
// has stable row numbers so wide boards remain comparable across pages.
export function selectionPdf(doc,{name,sequence,version,createdAt,period,lang,kind}){
  const [locale,title,pageLabel,rowLabel,visible,colLabel,continued]=labels[lang]||labels.nl;
  const pages=[],width=1191,height=842,left=34,space=width-2*left-45;
  const navy='0.066 0.145 0.231',blue='0.09 0.42 0.91',grey='0.29 0.39 0.5';
  const day=value=>kind==='gantt'?value:workboardDay(value,lang);
  const rev='R'+String(sequence).padStart(2,'0'),range=period?day(period.start)+' – '+day(period.end):visible;
  const date=day(createdAt.slice(0,10));
  let page,y;
  function text(x,top,value,size=10,bold=false,color=navy) {
    page.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+color+' rg 1 0 0 1 '+x+' '+(height-top)+' Tm <'+
      pdfLayout.text(checked(value),bold)+'> Tj ET');
  }
  function box(x,top,w,h,fill){
    page.push(fill+' rg '+x+' '+(height-top-h)+' '+w+' '+h+' re f');
  }
  const nameLines=pdfLayout.wrap(checked(name),770,17);
  const number=Math.ceil(doc.columns.length/8);
  if(number*doc.rows.length>60000)throw tooLarge();
  for(let offset=0;offset<doc.columns.length;offset+=8){
    const columns=doc.columns.slice(offset,offset+8),count=columns.length;
    const weight=columns.reduce((v,c)=>v+Math.min(260,c.width),0);
    const sizes=columns.map(c=>90+(space-count*90)*Math.min(260,c.width)/weight);
    const headings=columns.map((c,i)=>pdfLayout.wrap(checked(c.name),sizes[i]-20,11));
    const headerHeight=14+14*Math.max(...headings.map(lines=>lines.length));
    function start(){
      if(pages.length>=260)throw tooLarge();
      page=[];pages.push(page);
      box(left,26,38,38,blue);text(left+5,48,'CWS',12,true,'1 1 1');box(left+8,54,22,2,'0.47 0.88 1');
      text(left+52,40,'CWS Planning   /   '+(kind==='gantt'?'Gantt   /   '+rev:title+'   /   '+rev+'   ·   v'+version),10,true,blue);
      nameLines.forEach((v,i)=>text(left+52,64+i*22,v,17,true));
      text(width-264,40,range,11,true);
      text(width-264,61,date+'     '+colLabel+' '+(offset+1)+'–'+(offset+count)+' / '+doc.columns.length,10,false,grey);
      y=81+(nameLines.length-1)*22;
      box(left,y,space+45,headerHeight,'0.91 0.95 0.99');text(left+5,y+18,rowLabel,9,true,grey);
      let x=left+45;
      headings.forEach((lines,i)=>{lines.forEach((v,j)=>text(x+6,y+18+j*14,v,10,true));x+=sizes[i];});
      y+=headerHeight;
      if(y>675)throw tooLarge();
    }
    start();
    doc.rows.forEach((row,index)=>{
      const values=columns.map((c,i)=>pdfLayout.wrap(checked(row.cells[c.id]?.text||''),sizes[i]-18,11));
      const longest=Math.max(...values.map(v=>v.length));
      for(let pos=0;pos<longest;){
        if(y+Math.min(longest-pos,44)*14+12>786&&y>250)start();
        if(y+26>786)start();
        const lines=Math.min(longest-pos,Math.floor((786-y-12)/14)),h=12+lines*14;
        if(index%2)box(left,y,space+45,h,'0.975 0.985 0.995');
        text(left+6,y+17,String(index+1)+(pos?' +':''),9,false,grey);
        let x=left+45;
        columns.forEach((col,i)=>{
          const style=row.cells[col.id]?.style;
          if(style?.color){
            const color=style.color.slice(1).match(/../g).map(h=>(parseInt(h,16)/255).toFixed(3)).join(' ');
            box(x,y+3,3,h-6,color);
          }
          values[i].slice(pos,pos+lines).forEach((v,j)=>text(x+6,y+17+j*14,v,10,!!style?.bold));
          x+=sizes[i];
        });
        y+=h;pos+=lines;box(left,y-0.6,space+45,0.6,'0.84 0.89 0.94');
      }
    });
  }
  pages.forEach((commands,i)=>{
    page=commands;box(left,795,width-2*left,1,'0.81 0.87 0.93');
    text(left,815,'CWS Planning   /   '+rev+'   /   '+range+(i?'   ·   '+continued:''),9,false,grey);
    text(width-156,815,pageLabel+' '+(i+1)+' / '+pages.length,9,true,navy);
  });
  const result=writeCwsPages(pages,locale,width,height);
  if(result.length>4*1024*1024)throw tooLarge();
  return result;
}

// Prepare the file and its chunks in the same D1 batch as the grant. The
// publication is conditioned on this file having won the sequence check.
export async function selectionArchive(db,pdf,{tenantId,actor,boardId,version,sequence,requestId,recipients,createdAt}){
  const id=crypto.randomUUID(),rev='R'+String(sequence).padStart(2,'0');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pdf)),b=>b.toString(16).padStart(2,'0')).join('');
  const file='Planbord - '+rev+' - '+createdAt.slice(0,10)+'.pdf';
  const statements=[db.prepare(`${currentActor} INSERT INTO cws_files
    (id,company_id,object_key,storage_provider,name,content_type,size_bytes,sha256,project_id,created_by,revision,category,audience)
    SELECT ?,v.company_id,?,'d1',?,'application/pdf',?,?, '',?,?,'planning','company'
    FROM cws_planboard_versions v JOIN actor ON actor.id=v.company_id WHERE v.board_id=? AND v.version=?
      AND NOT EXISTS (SELECT 1 FROM json_each(?) j WHERE NOT (${enabledRecipient('v.company_id','j.value')}))
      AND NOT EXISTS (SELECT 1 FROM cws_planboard_revisions WHERE company_id=v.company_id AND created_by=? AND request_id=?)
      AND ?=(SELECT COALESCE(MAX(sequence),0)+1 FROM cws_planboard_revisions WHERE company_id=v.company_id AND board_id=v.board_id)`)
    .bind(tenantId,actor,id,'companies/'+tenantId+'/'+id,file,pdf.length,hash,actor,rev,boardId,version,recipients,actor,requestId,sequence)];
  for(let offset=0;offset<pdf.length;offset+=49152){
    const chunk=pdf.subarray(offset,offset+49152);
    let raw='';
    for(let i=0;i<chunk.length;i+=8192)raw+=String.fromCharCode(...chunk.subarray(i,i+8192));
    statements.push(db.prepare(`INSERT INTO cws_file_chunks(company_id,file_id,chunk_index,chunk_base64)
      SELECT company_id,id,?,? FROM cws_files WHERE id=? AND company_id=?`).bind(offset/49152,btoa(raw),id,tenantId));
  }
  return {id,statements};
}
