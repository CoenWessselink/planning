/* One layout for A3 vector PDF and high-resolution raster snapshots. The PDF
   headers and task values are distinct text runs. Keep timeline labels above
   the table so the ordinary PDF reader sees no spurious activities. */
(function(root){
  'use strict';
  const DAY=86400000,WIDTH=1190.55,HEIGHT=841.89,M=22,TOP=121,ROW=22,PER_PAGE=31;
  const ink='#102338',blue='#0b71bd',green='#008259',amber='#d57b00',rule='#dce6ef',muted='#465f75';
  const clean=v=>String(v??'').normalize('NFC').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim();
  const day=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))?Math.floor(Date.parse(v)/DAY):null;
  const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
  const number=(v,l)=>v==null||v===''?'':Number(v).toLocaleString(l,{useGrouping:false,maximumFractionDigits:8});
  let pdfLibrary;
  function pdfEngine(){
    if(root.jspdf?.jsPDF)return Promise.resolve(root.jspdf.jsPDF);
    if(!pdfLibrary)pdfLibrary=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='/assets/revision-pdf/jspdf.umd.min.js';
      s.onload=()=>root.jspdf?.jsPDF?resolve(root.jspdf.jsPDF):reject(Error('PDF'));
      s.onerror=()=>{s.remove();reject(Error('PDF'));};
      document.head.append(s);
    }).catch(error=>{pdfLibrary=null;throw error;});
    return pdfLibrary;
  }
  async function font(pdf,bold){
    const name='LiberationSans-'+(bold?'Bold':'Regular')+'.ttf';
    const response=await fetch('/assets/import-pdf/5.6.205/standard_fonts/'+name);
    if(!response.ok)throw Error('FONT');
    const buf=new Uint8Array(await response.arrayBuffer());
    let binary='';
    for(let i=0;i<buf.length;i+=16384)binary+=String.fromCharCode(...buf.subarray(i,i+16384));
    pdf.addFileToVFS(name,btoa(binary));
    pdf.addFont(name,'Liberation',bold?'bold':'normal');
  }
  function bitmap(w,h){
    const c=document.createElement('canvas');
    c.width=w;c.height=h;
    const ctx=c.getContext('2d',{alpha:false});
    if(!ctx)throw Error('CANVAS');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
    return {c,ctx};
  }
  function canvasTools(ctx){
    const style=(size,bold)=>{ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';};
    return {
      raster:true,
      rect(x,y,w,h,color){if(w<=0||h<=0)return;ctx.fillStyle=color;ctx.fillRect(x,y,w,h);},
      diamond(x,y,r,color){
        ctx.fillStyle=color;ctx.beginPath();
        ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);
        ctx.closePath();ctx.fill();
      },
      width(s,size,bold){style(size,bold);return ctx.measureText(s).width;},
      run(s,x,y,size,color,bold,width){
        style(size,bold);ctx.fillStyle=color;ctx.fillText(s,x,y,width);
      }
    };
  }
  function pdfTools(pdf,warn,t){
    const style=(size,bold)=>{pdf.setFont('Liberation',bold?'bold':'normal');pdf.setFontSize(size);};
    return {
      rect(x,y,w,h,color){if(w<=0||h<=0)return;pdf.setFillColor(color);pdf.rect(x,y,w,h,'F');},
      diamond(x,y,r,color){pdf.setFillColor(color);pdf.lines([[r,r],[-r,r],[-r,-r],[r,-r]],x,y-r,[1,1],'F',true);},
      width(s,size,bold){style(size,bold);return pdf.getTextWidth(s);},
      run(s,x,y,size,color,bold,width){
        style(size,bold);
        const metrics=pdf.getFont().metadata;
        if(Array.from(s).every(c=>c.codePointAt(0)<=65535&&metrics.characterToGlyph(c.charCodeAt(0)))){
          const zoom=Math.min(1,width/Math.max(.01,pdf.getTextWidth(s)));
          pdf.setTextColor(color);pdf.text(s,x,y,{horizontalScale:zoom});return;
        }
        // Keep scripts missing in the supplied typeface visible as an image.
        warn(t('Een afwijkend schrift staat als afbeelding in de PDF.','Some lettering is embedded as an image in the PDF.','Einzelne Schriftzeichen sind in der PDF als Bild enthalten.'));
        const h=size*1.35,{c,ctx}=bitmap(Math.ceil(width*3),Math.ceil(h*3));
        ctx.scale(3,3);canvasTools(ctx).run(s,0,size,size,color,bold,width);
        pdf.addImage(c.toDataURL('image/png'),'PNG',x,y-size,width,h);
        c.width=c.height=0;
      }
    };
  }
  function prepare(data,t){
    const {project,tasks}=data;
    const spans=new Map(),rows=[];
    let min=Infinity,max=-Infinity;
    function include(n){if(n==null)return;min=Math.min(n,min);max=Math.max(n,max);}
    for(const task of tasks){
      const start=day(task.start),end=day(task.end);
      if(start!=null&&end!=null&&start>end)throw Error(t('Een einddatum ligt voor de startdatum.','An end date precedes its start date.','Ein Enddatum liegt vor dem Startdatum.'));
      include(start);include(end);
      const phase=task.type==='phase';
      const span={lo:start,hi:end};
      if(phase)spans.set(String(task.id),span);
      rows.push({task,start,end,phase,span});
    }
    for(const {task,span} of [...rows].reverse()){
      const parent=task.parentId&&spans.get(String(task.parentId));
      if(!parent)continue;
      if(span.lo!=null)parent.lo=Math.min(parent.lo??Infinity,span.lo);
      if(span.hi!=null)parent.hi=Math.max(parent.hi??-Infinity,span.hi);
    }
    if(!Number.isFinite(min)){include(day(project.start));include(day(project.end));}
    return {rows,min,max};
  }
  function layout(tool,data,range,rows,index,total,t,warn){
    const {rect,diamond}=tool,lang=data.lang||'nl';
    const title=[data.project.nr,data.project.name].map(clean).filter(Boolean).join(' · ');
    const cols=[
      [77,t('Projectnr','Project no','Projekt Nr')],
      [100,t('Taak-ID','Task ID','Vorgangsnummer')],
      [182,t('Taak','Task','Vorgang')],
      [109,t('Fase','Phase','Phase')],
      [76,t('Start','Start','Beginn')],
      [76,t('Einde','End','Ende')],
      [52,t('Uren','Hours','Stunden')],
      [74,t('Mijlpaal','Milestone','Meilenstein')]
    ];
    const x0=M+cols.reduce((sum,c)=>sum+c[0],0),x1=WIDTH-M,chartWidth=x1-x0;
    const {min,max}=range,days=max-min+1;
    const xOf=d=>x0+(d-min)*chartWidth/days;
    const bottom=TOP+rows.length*ROW;
    function label(value,x,y,w,font=10,bold=false,color=ink,align='left'){
      let s=clean(value);
      if(!s)return;
      let actual=tool.width(s,font,bold);
      if(actual>w*1.55){
        // Keep unusually long labels in one row. The UI discloses this to the user.
        const symbols=Array.from(s);let low=0,high=symbols.length;
        while(low<high){
          const n=Math.ceil((low+high)/2);
          if(tool.width(symbols.slice(0,n).join('')+'…',font,bold)<=w*1.55)low=n;
          else high=n-1;
        }
        s=symbols.slice(0,low).join('')+'…';
        actual=tool.width(s,font,bold);
        warn(t('Zeer lange namen of codes zijn afgekort. Gebruik Excel voor de volledige tekst.','Very long labels or codes are abbreviated. Use Excel for the complete text.','Sehr lange Namen oder Codes sind gekürzt. Excel enthält den vollständigen Text.'));
      }
      const offset=align==='left'?0:Math.max(0,w-actual)*(align==='center'?.5:1);
      tool.run(s,x+offset,y,font,color,bold,w-offset);
    }
    rect(M,18,67,34,ink);
    label('CWS',M,41,67,17,true,'#ffffff','center');
    label(title||t('Projectplanning','Project schedule','Projektplan'),M+80,40,667,18,true);
    const date=n=>new Intl.DateTimeFormat(lang,{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}).format(new Date(n*DAY));
    label(Number.isFinite(min)?date(min)+' – '+date(max):t('Nog niet ingepland','Not scheduled','Noch nicht geplant'),x0,39,chartWidth-80,12,true,ink,'right');
    label((index+1)+' / '+total,x1-72,39,72,11,true,muted,'right');
    // Keep dates in ISO form in the body for consistent reuse across locales.
    const keys=[[blue,t('Gepland','Scheduled','Geplant')],[green,t('Gereed','Complete','Abgeschlossen')],[amber,t('Mijlpaal','Milestone','Meilenstein')]];
    let cursor=M;
    for(const [color,s] of keys){
      if(color===amber)diamond(cursor+6,72,5,color);else rect(cursor,69,13,6,color);
      label(s,cursor+20,75,110,10,false,muted);cursor+=135;
    }
    label(t('Projectplanning','Project schedule','Projektplan')+'   /   '+range.rows.length+' '+t('regels','rows','Zeilen'),cursor,75,300,10,true,muted);
    rect(M,88,x1-M,TOP-88,'#eaf1f7');
    let x=M;
    // OCR infers the cell boundaries from heading positions. Keep the two
    // longer text columns centered and give any detected bar ink its own cell.
    for(const [i,[width,name]]of cols.entries()){
      label(name,x+6,112,width-12,9.5,true,ink,tool.raster&&(i===2||i===3)?'center':'left');
      x+=width;
    }
    for(const [i,row] of rows.entries()){
      const top=TOP+i*ROW;
      if(row.phase)rect(M,top,x1-M,ROW,'#e6f0fa');
      else if(i%2)rect(M,top,x1-M,ROW,'#f8fafc');
    }
    if(Number.isFinite(min)){
      const style=days<=8?'day':days<=63?'week':days<=320?'month':days<=1100?'quarter':'year';
      const ticks=[];
      if(style==='day'||style==='week'){
        const step=style==='day'?1:7;
        for(let d=min;d<=max;d+=step)ticks.push(d);
      }else{
        const first=new Date(min*DAY),last=new Date(max*DAY);
        const step=style==='month'?1:style==='quarter'?3:Math.max(1,Math.ceil((last.getUTCFullYear()-first.getUTCFullYear()+1)/8))*12;
        ticks.push(min);
        const start=first.getUTCFullYear()*12+first.getUTCMonth();
        for(let month=start+step;month<=last.getUTCFullYear()*12+last.getUTCMonth();month+=step){
          const tick=new Date(0);tick.setUTCFullYear(Math.floor(month/12),month%12,1);
          ticks.push(Math.floor(tick.getTime()/DAY));
        }
      }
      const monthName=new Intl.DateTimeFormat(lang,{month:'short',timeZone:'UTC'});
      for(const [i,d] of ticks.entries()){
        const date=new Date(d*DAY),x=xOf(d),w=xOf(ticks[i+1]??(max+1))-x;
        if(i%2)rect(x,88,w,TOP-88,'#deebf6');
        rect(x,88,.55,bottom-88,rule);
        if(w>=27){
          const text=style==='day'||style==='week'?iso(d).slice(8)+'/'+iso(d).slice(5,7):
            style==='year'?String(date.getUTCFullYear()):monthName.format(date).replace('.','')+' '+iso(d).slice(2,4);
          label(text,x+2,100,w-4,9,true,ink,'center');
        }
      }
      if(days<=63)for(let d=min;d<=max;d++){
        const w=xOf(d+1)-xOf(d);
        if([0,6].includes(new Date(d*DAY).getUTCDay()))rect(xOf(d),TOP,w,bottom-TOP,'#edf2f7');
        rect(xOf(d),TOP,.45,bottom-TOP,rule);
      }
      // The top strip marks the precise positions of the tick boundaries.
      for(const d of ticks)rect(xOf(d),TOP-6,1,6,'#a4b8cb');
      if(days<=63)for(let d=min;d<=max;d++){
        rect(xOf(d),TOP-13,.45,13,'#b2c8d8');

      }
    }
    if(tool.raster){
      rect(x0+3,103,34,11,'#eaf1f7');
      label('Gantt',x0+6,112,32,9.5,true);
    }
    x=M;
    for(const [w]of cols){rect(x,88,.5,bottom-88,rule);x+=w;}
    rect(x0,88,.8,bottom-88,'#bccfdf');rect(x1,88,.55,bottom-88,rule);
    rows.forEach(({task,start,end,phase,span},i)=>{
      const y=TOP+i*ROW,cy=y+ROW/2;
      rect(M,y,x1-M,.6,rule);
      const values=[data.project.nr,phase?'':task.sourceId||task.id,task.name,phase?'':task.phase,start==null?'':iso(start),end==null?'':iso(end),
        phase?'':number(task.hours,lang),task.milestone?t('Ja','Yes','Ja'):''];
      let x=M;
      for(const [j,value]of values.entries()){
        const w=cols[j][0];
        label(value,x+6,cy+3.4,w-13,10,phase||j===2,phase?ink:j===1?muted:ink);
        x+=w;
      }
      const lo=span.lo,hi=span.hi;
      if(task.milestone&&(lo!=null||hi!=null)){
        diamond(Math.max(x0+5,Math.min(x1-5,xOf((lo??hi)+.5))),cy,5,amber);return;
      }
      if(lo==null||hi==null)return;
      const a=xOf(lo),b=xOf(hi+1),w=Math.max(1,b-a),left=Math.min(a,x1-w);
      if(phase){
        rect(left,cy-3,w,2,ink);rect(left,cy-3,1,6,ink);rect(left+w-1,cy-3,1,6,ink);
      }else{
        const complete=Math.max(0,Math.min(100,Number(task.progress)||0));
        rect(left,cy-4,w,8,blue);rect(left,cy-4,w*complete/100,8,green);
      }
    });
    rect(M,bottom,x1-M,.7,rule);
  }
  // Some browsers decode WebP but export PNG for an unsupported canvas MIME.
  // Lossless VP8L for this opaque canvas (RFC 9649, sections 2.6 and 3).
  // Use one fixed codebook and copy solid runs or matching portions of the
  // previous row. Read 96 rows at a time rather than allocating another bitmap.
  async function webp(ctx,w,h){
    const header=new Uint8Array(25),view=new DataView(header.buffer);
    header.set([82,73,70,70,0,0,0,0,87,69,66,80,86,80,56,76,0,0,0,0,47]);
    view.setUint32(21,(w-1)|((h-1)<<14),true);
    const blocks=[header],size=65536;
    let bytes=new Uint8Array(size),offset=0,carry=0,bits=0;
    function put(value,n){
      carry|=value<<bits;bits+=n;
      while(bits>=8){
        bytes[offset++]=carry&255;carry>>>=8;bits-=8;
        if(offset===size){blocks.push(bytes);bytes=new Uint8Array(size);offset=0;}
      }
    }
    put(0,3); // No transforms, color cache or alternate codebooks.
    for(const count of [280,256,256]){
      // Two code-length symbols, 8 and 9, with one bit each. The 280-symbol
      // alphabet has 232 short codes followed by 48 longer ones.
      put(0,1);put(9,4);
      for(let i=0;i<13;i++)put(i>=11?1:0,3);
      put(0,1);
      for(let i=0;i<count;i++)put(count===280&&i>=232?1:0,1);
    }
    put(5,3);put(255,8); // Alpha is always 255.
    put(3,3);put(0,1);put(1,8); // Distances: above or left.
    const reversed=new Uint16Array(280);
    for(let i=0;i<280;i++){
      let code=i<232?i:i+232;
      for(let j=0;j<(i<232?8:9);j++){reversed[i]=(reversed[i]<<1)|(code&1);code>>>=1;}
    }
    const literal=new Uint8Array(256);
    for(let i=0;i<256;i++)literal[i]=(literal[i>>>1]>>>1)|((i&1)<<7);
    let slice=performance.now();
    for(let y=0;y<h;y+=96){
      const rgba=ctx.getImageData(0,y,w,Math.min(96,h-y)).data;
      const pixels=new Uint32Array(rgba.buffer,rgba.byteOffset,rgba.length/4);
      for(let i=0;i<pixels.length;){
        const value=pixels[i],end=Math.min(i+4096,pixels.length);
        const back=i>=w&&value===pixels[i-w]?w:i&&value===pixels[i-1]?1:0;
        if(!back){
          const g=rgba[4*i+1];
          put(reversed[g],g<232?8:9);put(literal[rgba[4*i]],8);put(literal[rgba[4*i+2]],8);
          i++;continue;
        }
        let j=i+1;
        while(j<end&&pixels[j]===pixels[j-back])j++;
        const length=j-i-1,extra=Math.max(0,30-Math.clz32(length));
        const prefix=2*extra+(length>>>extra);
        put(reversed[256+prefix],9);put(length&((1<<extra)-1),extra);
        put(back===1?1:0,1);i=j;
      }
      if(performance.now()-slice>16){await new Promise(resolve=>setTimeout(resolve,0));slice=performance.now();}
    }
    if(bits)put(0,8-bits);
    const payload=5+(blocks.length-1)*size+offset;
    view.setUint32(16,payload,true);view.setUint32(4,12+payload+(payload&1),true);
    blocks.push(bytes.subarray(0,offset));
    if(payload&1)blocks.push(new Uint8Array(1));
    return new Blob(blocks,{type:'image/webp'});
  }
  async function write(format,data){
    const t=(nl,en,de)=>({en,de})[data.lang]||nl;
    const warn=message=>{if(data.warnings&&!data.warnings.includes(message))data.warnings.push(message);};
    if(!data.tasks?.length)throw Error(t('Er zijn geen taken om te exporteren.','No tasks to export.','Keine Vorgänge zum Exportieren.'));
    if(!['pdf','png','jpeg','jpg','webp'].includes(format))throw Error('FORMAT');
    const range=prepare(data,t);
    if(format==='pdf'){
      let pdf;
      try{
        const Engine=await pdfEngine();
        pdf=new Engine({unit:'pt',format:'a3',orientation:'landscape',compress:true,putOnlyUsedFonts:true,floatPrecision:4});
        await font(pdf,false);await font(pdf,true);
      }catch{throw Error(t('De PDF-module of het lettertype kon niet laden. Probeer het opnieuw.','PDF library or font unavailable. Please try again.','PDF-Bibliothek oder Schriftart nicht verfügbar. Bitte erneut versuchen.'));}
      const total=Math.ceil(range.rows.length/PER_PAGE);
      const tool=pdfTools(pdf,warn,t);
      for(let i=0;i<total;i++){
        if(i)pdf.addPage('a3','landscape');
        layout(tool,data,range,range.rows.slice(i*PER_PAGE,(i+1)*PER_PAGE),i,total,t,warn);
        if(i%5===4)await new Promise(resolve=>setTimeout(resolve,0));
      }
      const result=pdf.output('blob');
      if(!result?.size)throw Error(t('PDF maken mislukt.','Unable to generate PDF.','PDF konnte nicht erstellt werden.'));
      if(total>10||result.size>10485760)warn(t('Splits deze PDF vóór herimport in delen van maximaal 10 pagina’s en 10 MB.','Split this PDF into files of at most 10 pages and 10 MB before re-importing.','Vor dem erneuten Import die PDF in Dateien mit höchstens 10 Seiten und 10 MB aufteilen.'));
      return result;
    }
    const height=TOP+range.rows.length*ROW+M,scale=Math.min(2.5,8192/height,Math.sqrt(14e6/(WIDTH*height)));
    const full=t('De planning is te groot voor een leesbare afbeelding. Kies PDF.','The schedule is too large for a readable image. Choose PDF.','Für ein lesbares Bild ist der Plan zu groß. Bitte PDF wählen.');
    if(scale<1.6)throw Error(full);
    let surface;
    try{surface=bitmap(Math.ceil(WIDTH*scale),Math.ceil(height*scale));}catch{throw Error(full);}
    const {c,ctx}=surface;
    try{
      ctx.scale(scale,scale);layout(canvasTools(ctx),data,range,range.rows,0,1,t,warn);
      const mime='image/'+(format==='jpg'?'jpeg':format);
      let blob=await new Promise(resolve=>c.toBlob(resolve,mime,.97)).catch(()=>null);
      if(mime==='image/webp'&&(!blob?.size||blob.type!==mime)){
        blob=null;
        try{blob=await webp(ctx,c.width,c.height);}catch{throw Error(full);}
      }
      if(!blob?.size||blob.type!==mime)throw Error(t('Deze browser kan dit beeldformaat niet maken. Kies PNG of PDF.','This browser cannot create this image format. Choose PNG or PDF.','Dieser Browser unterstützt das Bildformat nicht. PNG oder PDF wählen.'));
      if(blob.size>12582912)warn(t('Dit beeld is groter dan de limiet van 12 MB voor herimport.','This image exceeds the 12 MB re-import limit.','Dieses Bild übersteigt die Importgrenze von 12 MB.'));
      return blob;
    }finally{c.width=c.height=0;}
  }
  root.CWSExportVisual=Object.freeze({write});
})(window);
