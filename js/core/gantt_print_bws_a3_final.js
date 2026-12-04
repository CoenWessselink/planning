var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* CWS Planning - Gantt A3 production print V150. */
(()=>{
  "use strict";

  const VERSION=150;
  const MARKER="CWS_GANTT_A3_V150_GANTT_ONLY";
  const SCRIPT_ID="cwsBwsA3PrintFinalScript";
  const SCRIPT_URL="/js/core/gantt-r02-print.js?v=20261204-employees-logo";
  const LOGO_URL="/assets/tasche-logo.png";
  const MONTHS=["Januari","Februari","Maart","April","Mei","Juni","Juli","Augustus","September","Oktober","November","December"].map(name=>CWSL.t(name));
  const PALETTE=["#0b71bd","#00a65a","#302e6e","#8b35c9","#168fb0","#f28c00","#ce2525","#00b050","#b57a28"];
  let cachedLogoDataUrl="",cachedLogoKey="";

  if(window.__CWS_GANTT_A3===MARKER)return;
  window.__CWS_GANTT_A3=MARKER;

  const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch]));
  const pad=value=>String(value).padStart(2,"0");
  const clean=value=>String(value??"").replace(/\s+/g," ").trim();
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const shorten=(value,max)=>clean(value).length>max?`${clean(value).slice(0,Math.max(1,max-1)).trimEnd()}…`:clean(value);

  function date(value){
    if(value instanceof Date&&Number.isFinite(value.getTime()))return new Date(Date.UTC(value.getFullYear(),value.getMonth(),value.getDate()));
    const raw=String(value||"").trim().slice(0,10);
    let match=raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if(match)return new Date(Date.UTC(+match[1],+match[2]-1,+match[3]));
    match=raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    return match?new Date(Date.UTC(+match[3],+match[2]-1,+match[1])):null;
  }
  function iso(value){const d=date(value);return d?`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`:"";}
  function nl(value){const d=date(value);return d?new Intl.DateTimeFormat(CWSL.locale(),{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"UTC"}).format(d):"-";}
  function addDays(value,amount){const d=date(value)||new Date();d.setUTCDate(d.getUTCDate()+Number(amount||0));return iso(d);}
  function daysBetween(start,end){const a=date(start),b=date(end);return a&&b?Math.round((b-a)/86400000):0;}
  function isoWeek(value){const d=date(value),weekday=d.getUTCDay()||7,x=new Date(d);x.setUTCDate(d.getUTCDate()+4-weekday);return Math.ceil((((x-new Date(Date.UTC(x.getUTCFullYear(),0,1)))/86400000)+1)/7);}
  function isSummary(row){return /summary|phase|fase/i.test(row?.type||row?.kind||"")||row?.summary===true;}
  function isNonWork(data,day){const d=date(day),wd=d?.getUTCDay()||7;if(wd>=6)return true;const cal=data?.calendar||{};if(cal.workweek&&cal.workweek[wd]===false)return true;return !!(cal.overrides&&cal.overrides[day]===true);}
  function colorFor(row,index){const direct=clean(row?.color);return /^#[0-9a-f]{3,8}$/i.test(direct)?direct:PALETTE[index%PALETTE.length];}
  function discipline(row){return clean(row?.bouwkundig||row?.discipline||row?.department||row?.dept||row?.afdeling)||"-";}
  function projectTitle(project){return clean(project?.name||project?.title||project?.omschrijving||project?.description)||"Project";}
  function projectClient(project){return clean(project?.client||project?.customer||project?.opdrachtgever||project?.klant)||"-";}
  function safeFilePart(value){return clean(value).normalize("NFKD").replace(/[\/:*?"<>|]+/g,"-").slice(0,80)||"planning";}
  function fileName(data){const now=new Date(),stamp=`${pad(now.getDate())}-${pad(now.getMonth()+1)}-${now.getFullYear()}`;return [projectTitle(data.project),projectClient(data.project),stamp].map(safeFilePart).join("-");}
  function getCws(){try{return window.CWS||(window.parent&&window.parent!==window?window.parent.CWS:null);}catch(_){return window.CWS||null;}}

  function companyOwner(){
    try{return window.CWSCompany||(window.parent&&window.parent!==window?window.parent.CWSCompany:null);}
    catch(_){return window.CWSCompany||null;}
  }
  function safeRasterData(candidate){
    const value=typeof candidate==="string"?candidate:candidate?.dataUrl;
    return typeof value==="string"&&value.length<=4*Math.ceil(2*1024*1024/3)+64&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:"";
  }
  function safePrintLogo(candidate,companyId){
    const inline=safeRasterData(candidate);if(inline)return inline;
    if(typeof candidate!=="string"||!candidate)return "";
    try{
      const url=new URL(candidate,window.location.origin);
      if(url.origin!==window.location.origin||url.username||url.password||url.hash)return "";
      if(url.pathname==="/api/files"&&url.searchParams.get("id")&&url.searchParams.get("preview")==="1")return url.href;
      if(companyId==="internal"&&url.pathname===LOGO_URL&&!url.search)return url.href;
    }catch(_){}
    return "";
  }
  function companyBranding(){
    const owner=companyOwner(),context=owner?.get?.(),id=String(context?.companyId||"");
    // Never infer an internal tenant from a legacy logo, report model or missing context.
    if(!id)return {id:"",name:"Bedrijf",internal:false,logo:"",key:""};
    const api=getCws(),internal=id==="internal";
    const name=clean(context?.company?.settings?.displayName||(internal?(api?.getCompanyName?.()||api?.getState?.()?.company?.name||"Tasche Staalbouw"):(context?.company?.name||owner?.companyName?.()||"Bedrijf")));
    const source=typeof owner?.logoUrl==="function"?owner.logoUrl():api?.getCompanyLogo?.();
    const logo=safePrintLogo(source,id)||(internal&&!Object.hasOwn(context?.company?.settings||{},"logoFileId")?new URL(LOGO_URL,window.location.origin).href:"");
    return {id,name,internal,logo,key:id+"|"+logo};
  }
  function printBranding(data){
    const branding=companyBranding();
    if(data&&Object.hasOwn(data,"printCompanyId")&&data.printCompanyId!==branding.id)throw new Error(CWSL.t("De bedrijfskeuze is gewijzigd. Open de planning opnieuw voordat u afdrukt."));
    return branding;
  }
  function cachedLogoFor(data){
    const branding=printBranding(data);
    return cachedLogoKey===branding.key?cachedLogoDataUrl:safeRasterData(branding.logo);
  }

  function isGanttDocument(doc=document){
    return Boolean(doc?.getElementById?.("boardWrap")&&doc?.getElementById?.("chartPane")&&doc?.getElementById?.("tableRows"));
  }
  function isGanttPrintButton(target,doc=document){
    if(!isGanttDocument(doc))return false;
    const button=target?.closest?.("#printBtn,[data-ctx-action='print'],[data-rev-action='print']");
    return Boolean(button&&(button.id==="printBtn"||button.dataset?.ctxAction==="print"||button.dataset?.revAction==="print"));
  }

  function blobToDataUrl(blob){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result||""));
      reader.onerror=()=>reject(reader.error||new Error(CWSL.t("Logo kon niet als data-URL worden gelezen.")));
      reader.readAsDataURL(blob);
    });
  }

  async function resolveLogoDataUrl(data){
    const branding=printBranding(data);
    if(!branding.logo)return "";
    if(cachedLogoKey===branding.key)return cachedLogoDataUrl;
    const inline=safeRasterData(branding.logo);
    if(inline){cachedLogoKey=branding.key;cachedLogoDataUrl=inline;return inline;}
    const sharedOwner=companyOwner();
    if(typeof sharedOwner?.resolveLogoDataUrl==="function"){
      const dataUrl=safeRasterData(await sharedOwner.resolveLogoDataUrl(branding.id));
      if(companyBranding().key!==branding.key)throw new Error(CWSL.t("Het bedrijfslogo is gewijzigd. Open de afdruk opnieuw."));
      cachedLogoKey=branding.key;cachedLogoDataUrl=dataUrl;return dataUrl;
    }
    try{
      const owner=companyOwner();
      const request=owner?.fetch?owner.fetch.bind(owner):fetch;
      const response=await request(branding.logo,{cache:"no-store",credentials:"same-origin",headers:{"X-CWS-Company":branding.id}});
      if(!response.ok)throw new Error(CWSL.t("Logo HTTP ")+response.status);
      const actual=response.headers?.get?.("X-CWS-Company");
      if(actual&&actual!==branding.id)throw new Error(CWSL.t("Logo hoort bij een andere bedrijfsomgeving."));
      const blob=await response.blob();
      if(!/^image\/(?:png|jpeg|webp)$/.test(blob.type)||blob.size>2*1024*1024)return "";
      const dataUrl=safeRasterData(await blobToDataUrl(blob));
      if(dataUrl&&companyBranding().key===branding.key){cachedLogoKey=branding.key;cachedLogoDataUrl=dataUrl;return dataUrl;}
    }catch(error){console.warn("Gantt printlogo kon niet worden ingebed",error);}
    return "";
  }

  function prepareModel(){
    const src=window.CWS_GANTT_PRINT_SOURCE?.getBwsPrintModel?.()||{project:{name:"Project"},rows:[]};
    const rows=(src.rows||[])
      .filter(row=>clean(row.name||row.title||row.resource||row.department)||iso(row.start||src.schedules?.[row.id]?.start)||iso(row.end||src.schedules?.[row.id]?.end))
      .map((row,index)=>{
        const schedule=src.schedules?.[row.id]||{};
        let start=iso(row.start||schedule.start),end=iso(row.end||schedule.end);
        if(start&&end&&daysBetween(start,end)<0)[start,end]=[end,start];
        const rawDuration=row.workdays||row.duration||schedule.workdays||"";
        return {...row,no:index+1,name:clean(row.name||row.title||row.id),start,end,resource:clean(row.resource||row.resourceName||row.resourceId)||"-",dept:discipline(row),color:colorFor(row,index),durationText:clean(row.durationText)||(rawDuration?`${rawDuration} d`:"-"),labels:row.labels&&typeof row.labels==="object"?{before:clean(row.labels.before),inside:clean(row.labels.inside),after:clean(row.labels.after)}:{before:"",inside:"",after:""}};
      });
    for(let index=rows.length-1;index>=0;index--){
      if(!isSummary(rows[index]))continue;
      const children=[];
      for(let i=index+1;i<rows.length&&Number(rows[i].level||0)>Number(rows[index].level||0);i++)if(rows[i].start&&rows[i].end)children.push(rows[i]);
      if(children.length){rows[index].start=children.map(row=>row.start).sort()[0];rows[index].end=children.map(row=>row.end).sort().at(-1);}
    }
    let first=rows.map(row=>row.start).filter(Boolean).sort()[0]||iso(src.range?.start)||iso(src.project?.startDate)||iso(new Date());
    let last=rows.map(row=>row.end).filter(Boolean).sort().at(-1)||iso(src.range?.end)||addDays(first,28);
    first=addDays(first,-7);last=addDays(last,7);
    const days=[];for(let cursor=first,guard=0;daysBetween(cursor,last)>=0&&guard<1462;cursor=addDays(cursor,1),guard++)days.push(cursor);
    return {...src,printCompanyId:companyBranding().id,rows,range:{start:first,end:last,days}};
  }

  const text=(x,y,value,size=2,weight=700,anchor="middle",extra="")=>CWSL.html`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" dominant-baseline="middle" font-family="Arial,Helvetica,sans-serif" ${extra}>${esc(value)}</text>`;
  const rect=(x,y,w,h,fill="#fff",stroke="#000",sw=.15,extra="")=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
  const line=(x1,y1,x2,y2,sw=.15,stroke="#000",extra="")=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;

  function calendarSvg(data,x,y,width){
    const days=data.range.days,dayWidth=width/days.length;let out="",monthSegments=[];
    days.forEach(day=>{const d=date(day),key=`${d.getUTCFullYear()}-${d.getUTCMonth()}`,last=monthSegments.at(-1);if(last&&last.key===key)last.count++;else monthSegments.push({key,count:1,label:MONTHS[d.getUTCMonth()]});});
    let xx=x;monthSegments.forEach(seg=>{const w=seg.count*dayWidth;out+=rect(xx,y,w,5)+text(xx+w/2,y+2.5,seg.label,1.45,850);xx+=w;});
    const step=Math.max(1,Math.ceil(.72/Math.max(dayWidth,.01)));
    days.forEach((day,index)=>{const d=date(day),cx=x+index*dayWidth;out+=rect(cx,y+5,dayWidth,4.5,isNonWork(data,day)?"#ddd":"#fff","#555",.06);if(index%step===0||d.getUTCDate()===1)out+=text(cx+dayWidth/2,y+7.25,pad(d.getUTCDate()),clamp(dayWidth*.58,.45,.82),650);if(d.getUTCDay()===1)out+=text(cx+dayWidth*3.5,y+11.7,isoWeek(day),1.05,800);});
    return out;
  }

  function renderSvg(data,logoDataUrl=""){
    const branding=printBranding(data);logoDataUrl=safeRasterData(logoDataUrl);
    const W=420,H=297,m=4,headerH=24,calendarH=14,calendarY=m+headerH,leftW=142,chartX=m+leftW,chartW=W-2*m-leftW;
    const legendRows=[],seen=new Set();
    data.rows.forEach(row=>{if(isSummary(row))return;const key=`${row.dept}|${row.color}`;if(!seen.has(key)){seen.add(key);legendRows.push(row);}});
    const legendH=10+Math.ceil(Math.max(1,legendRows.length)/5)*5,visibleRows=data.rows.length+2;
    const rowH=Math.min(6.4,Math.max(1.25,(H-m-(calendarY+calendarH)-calendarH-1-legendH)/Math.max(visibleRows,1)));
    const bodyY=calendarY+calendarH,bodyH=visibleRows*rowH,bottomCalendarY=bodyY+bodyH,legendY=bottomCalendarY+calendarH+1,dayWidth=chartW/data.range.days.length;
    const cols=[10,50,28,41,13],colX=[m,m+10,m+60,m+88,m+129];
    let out=CWSL.html`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="420mm" height="297mm" viewBox="0 0 420 297">${rect(m,m,W-2*m,H-2*m,"#fff","#000",.45)}`;
    out+=rect(m,m,82,headerH,"#fff","#000",.18);
    if(logoDataUrl){const href=esc(logoDataUrl);out+=`<image href="${href}" xlink:href="${href}" x="${m+6}" y="${m+3.2}" width="70" height="${branding.internal?17.5:14.5}" preserveAspectRatio="xMidYMid meet" aria-label="${esc(branding.name)}"/>`;}
    if(!logoDataUrl||!branding.internal)out+=text(m+41,m+(logoDataUrl?21:12),shorten(branding.name,48),logoDataUrl?2:2.6,800);
    out+=text(W/2,m+7.5,shorten(projectTitle(data.project),80),3.3,900)+text(W/2,m+13,CWSL.text`Opdrachtg.: ${shorten(projectClient(data.project),55)}`,2.15,800)+text(W/2,m+18,CWSL.text`Bouwplanning ${nl(data.range.start)} t/m ${nl(data.range.end)}`,1.65,700);
    out+=rect(m,calendarY,leftW,calendarH)+calendarSvg(data,chartX,calendarY,chartW);cols.forEach((w,index)=>out+=rect(colX[index],calendarY,w,calendarH));
    [[m+5,CWSL.t("Regel")],[m+35,CWSL.t("Naam")],[m+74,CWSL.t("Bouwkundig")],[m+108.5,CWSL.t("Resource")],[m+135.5,CWSL.t("Dagen")]].forEach(item=>out+=text(item[0],calendarY+calendarH-1.8,item[1],1.5,900));
    for(let index=0;index<visibleRows;index++){
      const row=data.rows[index],y=bodyY+index*rowH,fill=row&&isSummary(row)?"#63cfc9":index%2?"#f0f0f0":"#fff";cols.forEach((w,col)=>out+=rect(colX[col],y,w,rowH,fill,"#555",.1));
      if(row){const taskFs=clamp(rowH*.3,.9,1.85),cellFs=clamp(rowH*.27,.8,1.55);out+=text(m+5,y+rowH/2,row.no,taskFs,900)+text(m+12+clamp(Number(row.level||0)*2,0,8),y+rowH/2,shorten(row.name,44),taskFs,isSummary(row)?900:700,"start")+text(m+62,y+rowH/2,shorten(row.dept,23),cellFs,700,"start")+text(m+90,y+rowH/2,shorten(row.resource,33),cellFs,700,"start")+text(m+135.5,y+rowH/2,row.durationText,cellFs,700);}
    }
    data.range.days.forEach((day,index)=>{const d=date(day),x=chartX+index*dayWidth;if(isNonWork(data,day))out+=rect(x,bodyY,dayWidth,bodyH,"#ddd","none",0);out+=line(x,bodyY,x,bottomCalendarY,d.getUTCDate()===1?.4:d.getUTCDay()===1?.24:.055,d.getUTCDate()===1||d.getUTCDay()===1?"#000":"#888");});
    for(let index=0;index<=visibleRows;index++)out+=line(chartX,bodyY+index*rowH,chartX+chartW,bodyY+index*rowH,.07,"#777");
    const today=iso(new Date());if(today&&daysBetween(data.range.start,today)>=0&&daysBetween(today,data.range.end)>=0){const x=chartX+daysBetween(data.range.start,today)*dayWidth;out+=line(x,calendarY,x,bottomCalendarY,.45,"#dc2626")+text(x+1,calendarY+2,CWSL.t("Vandaag"),1.05,900,"start",`fill="#dc2626"`);}
    data.rows.forEach((row,index)=>{
      if(!row.start||!row.end)return;
      const startIndex=clamp(daysBetween(data.range.start,row.start),0,data.range.days.length-1),endIndex=clamp(daysBetween(data.range.start,row.end),0,data.range.days.length-1),x=chartX+startIndex*dayWidth,width=Math.max(dayWidth,(endIndex-startIndex+1)*dayWidth),y=bodyY+index*rowH;
      if(isSummary(row)){out+=line(x,y+rowH/2,x+width,y+rowH/2,.8,"#000");return;}
      const barH=clamp(rowH*.65,2.2,4.2),barY=y+(rowH-barH)/2,labelFs=clamp(barH*.3,.65,1.15),before=clean(row.labels?.before),inside=clean(row.labels?.inside),after=clean(row.labels?.after);
      if(before&&x-chartX>3.5)out+=text(x-.8,barY+barH/2,shorten(before,36),labelFs,800,"end",`fill="#000" data-label-before="1"`);
      out+=`<rect x="${x}" y="${barY}" width="${width}" height="${barH}" rx=".45" fill="${esc(row.color)}" stroke="#000" stroke-width=".25"/>`;
      if(inside&&width>4.5)out+=text(x+.6,barY+barH/2,shorten(inside,Math.max(4,Math.floor(width/1.15))),labelFs,900,"start",`fill="#fff" data-label-inside="1"`);
      if(after&&chartX+chartW-(x+width)>3.5)out+=text(x+width+.8,barY+barH/2,shorten(after,38),labelFs,800,"start",`fill="#000" data-label-after="1"`);
    });
    out+=rect(m,bottomCalendarY,leftW,calendarH)+calendarSvg(data,chartX,bottomCalendarY,chartW);
    out+=rect(m,legendY,W-2*m,legendH,"#fff","#000",.3)+text(m+3,legendY+5,CWSL.t("Legenda"),1.55,900,"start");
    legendRows.forEach((row,index)=>{const x=m+28+(index%5)*76,y=legendY+3+Math.floor(index/5)*5;out+=rect(x,y,10,2.3,row.color)+text(x+12,y+1.15,shorten(row.dept,26),1.25,700,"start");});
    return `${out}</svg>`;
  }

  function buildHtml(data,logoDataUrl=""){
    const name=fileName(data);
    return CWSL.html`<!doctype html><html lang="${CWSL.get()}"><head><meta charset="utf-8"><title>${esc(name)}</title><style>@page{size:A3 landscape;margin:0}html,body{margin:0;width:420mm;height:297mm;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}svg{width:420mm;height:297mm;display:block}</style></head><body>${renderSvg(data,logoDataUrl)}</body></html>`;
  }

  async function waitForPrintAssets(doc){
    const images=Array.from(doc.images||[]);
    await Promise.all(images.map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.addEventListener("load",resolve,{once:true});img.addEventListener("error",resolve,{once:true});setTimeout(resolve,1200);}))); 
    await Promise.all(images.map(img=>typeof img.decode==="function"?img.decode().catch(()=>{}):Promise.resolve()));
  }

  async function printCurrentProject(){
    if(!isGanttDocument())return false;
    const data=prepareModel(),filename=fileName(data),logoDataUrl=await resolveLogoDataUrl(data),html=buildHtml(data,logoDataUrl);
    window.__CWS_BWS_PRINT_LAST_HTML__=html;window.__CWS_BWS_PRINT_LAST_MODEL__=data;window.__CWS_BWS_PRINT_LAST_FILENAME__=filename;
    let frame=document.getElementById("cwsGanttPrintFrame");
    if(!frame){frame=document.createElement("iframe");frame.id="cwsGanttPrintFrame";frame.title=CWSL.t("Gantt A3 afdruk");frame.setAttribute("aria-hidden","true");frame.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none";document.body.appendChild(frame);}
    const doc=frame.contentDocument,win=frame.contentWindow;if(!doc||!win)return false;
    doc.open();doc.write(html);doc.close();await waitForPrintAssets(doc);
    const oldTitle=document.title;let parentTitle=null;try{parentTitle=window.parent&&window.parent!==window?window.parent.document.title:null;}catch(_){ }
    document.title=filename;doc.title=filename;try{if(window.parent?.document)window.parent.document.title=filename;}catch(_){ }
    win.focus();win.print();
    setTimeout(()=>{document.title=oldTitle;try{if(parentTitle!=null&&window.parent?.document)window.parent.document.title=parentTitle;}catch(_){ }},300000);
    return true;
  }

  function install(){
    if(!isGanttDocument())return false;
    if(document.__CWS_GANTT_A3===MARKER)return true;
    document.__CWS_GANTT_A3=MARKER;
    document.addEventListener("click",event=>{
      if(!isGanttPrintButton(event.target,document))return;
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();void printCurrentProject();
    },true);
    window.CWS_BWS_A3_PRINT={marker:MARKER,version:VERSION,printCurrentProject,buildPrintModel:prepareModel,buildPrintHtml:data=>buildHtml(data,cachedLogoFor(data)),resolveLogoDataUrl,isGanttDocument};
    return true;
  }

  function inject(frame){
    try{
      const doc=frame?.contentDocument||frame?.contentWindow?.document;
      if(!doc?.head||!isGanttDocument(doc))return false;
      if(doc.defaultView?.CWS_BWS_A3_PRINT?.showPrintPreview)return true;
      let script=doc.getElementById(SCRIPT_ID);
      if(script&&String(script.src||"").includes(`v=${VERSION}`))return true;
      if(script)script.remove();
      script=doc.createElement("script");script.id=SCRIPT_ID;script.src=SCRIPT_URL;script.dataset.cwsMarker=MARKER;doc.head.appendChild(script);return true;
    }catch(_){return false;}
  }

  function boot(){
    if(isGanttDocument()){install();if(!document.getElementById("appFrame"))return;}
    const frame=document.getElementById("appFrame");if(!frame)return;
    const go=()=>inject(frame);
    frame.addEventListener("load",()=>setTimeout(go,80));setTimeout(go,80);
    let tries=0;const timer=setInterval(()=>{if(go()||++tries>80)clearInterval(timer);},300);
  }

  document.readyState==="loading"?document.addEventListener("DOMContentLoaded",boot,{once:true}):boot();
})();
