/* CWS Planning R02 A3 renderer. V150 host protocol retained for compatible iframe loading. */
(()=>{
  "use strict";

  const VERSION=150;
  const MARKER="CWS_GANTT_A3_V150_GANTT_ONLY";
  const SCRIPT_ID="cwsBwsA3PrintFinalScript";
  const SCRIPT_URL="/js/core/gantt-r02-print.js?v=20261201-r05";
  const LOGO_URL="/assets/tasche-logo.png";
  const MONTHS=["Januari","Februari","Maart","April","Mei","Juni","Juli","Augustus","September","Oktober","November","December"];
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
  function nl(value){const d=date(value);return d?`${pad(d.getUTCDate())}-${pad(d.getUTCMonth()+1)}-${d.getUTCFullYear()}`:"-";}
  function addDays(value,amount){const d=date(value)||new Date();d.setUTCDate(d.getUTCDate()+Number(amount||0));return iso(d);}
  function daysBetween(start,end){const a=date(start),b=date(end);return a&&b?Math.round((b-a)/86400000):0;}
  function isoWeek(value){const d=date(value),weekday=d.getUTCDay()||7,x=new Date(d);x.setUTCDate(d.getUTCDate()+4-weekday);return Math.ceil((((x-new Date(Date.UTC(x.getUTCFullYear(),0,1)))/86400000)+1)/7);}
  function isoWeekYear(value){const d=date(value);d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));return d.getUTCFullYear();}
  function isSummary(row){return /summary|phase|fase/i.test(row?.type||row?.kind||"")||row?.summary===true;}
  function isNonWork(data,day){
    if(Array.isArray(data.nonWorkingDates))return data.nonWorkingDates.includes(day);
    const d=date(day),wd=d?.getUTCDay()||7,cal=data?.calendar||{};
    if(typeof cal.overrides?.[day]==="boolean")return cal.overrides[day];
    if(typeof cal.workweek?.[wd]==="boolean")return !cal.workweek[wd];return wd>=6;
  }
  function dayFill(data,day){
    if(isNonWork(data,day))return "#d0d7e0";
    const weekend=[0,6].includes(date(day)?.getUTCDay());
    return weekend&&data.preferences?.ganttHighlightWeekends!==false?"#e8edf3":"#fff";
  }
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
    return typeof value==="string"&&value.length<=1600000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:"";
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
    const name=clean(internal?(api?.getCompanyName?.()||api?.getState?.()?.company?.name||"Tasche Staalbouw"):(context?.company?.name||owner?.companyName?.()||"Bedrijf"));
    const logo=safePrintLogo(owner?.logoUrl?.(),id)||safePrintLogo(api?.getCompanyLogo?.(),id)||(internal?new URL(LOGO_URL,window.location.origin).href:"");
    return {id,name,internal,logo,key:id+"|"+logo};
  }
  function printBranding(data){
    const branding=companyBranding();
    if(data&&Object.hasOwn(data,"printCompanyId")&&data.printCompanyId!==branding.id)throw new Error("De bedrijfskeuze is gewijzigd. Open de planning opnieuw voordat u afdrukt.");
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
    const button=target?.closest?.("#printBtn,[data-ctx-action='print']");
    return Boolean(button&&(button.id==="printBtn"||button.dataset?.ctxAction==="print"||button.dataset?.revAction==="print"));
  }

  function blobToDataUrl(blob){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result||""));
      reader.onerror=()=>reject(reader.error||new Error("Logo kon niet als data-URL worden gelezen."));
      reader.readAsDataURL(blob);
    });
  }

  async function resolveLogoDataUrl(data){
    const branding=printBranding(data);
    if(!branding.logo)return "";
    if(cachedLogoKey===branding.key)return cachedLogoDataUrl;
    const inline=safeRasterData(branding.logo);
    if(inline){cachedLogoKey=branding.key;cachedLogoDataUrl=inline;return inline;}
    try{
      const owner=companyOwner();
      const request=owner?.fetch?owner.fetch.bind(owner):fetch;
      const response=await request(branding.logo,{cache:"no-store",credentials:"same-origin",headers:{"X-CWS-Company":branding.id}});
      if(!response.ok)throw new Error("Logo HTTP "+response.status);
      const actual=response.headers?.get?.("X-CWS-Company");
      if(actual&&actual!==branding.id)throw new Error("Logo hoort bij een andere bedrijfsomgeving.");
      const blob=await response.blob();
      if(!/^image\/(?:png|jpeg|webp)$/.test(blob.type)||blob.size>1200000)return "";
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
        const rawDuration=row.milestone?0:row.workdays||row.duration||schedule.workdays||"";
        return {...row,no:row.no||index+1,name:clean(row.name||row.title||row.id),start,end,resource:clean(row.resource||row.resourceName||row.resourceId)||"-",dept:discipline(row),color:colorFor(row,index),durationText:row.milestone?"0 d":clean(row.durationText)||(rawDuration?`${rawDuration} d`:"-"),labels:row.labels&&typeof row.labels==="object"?{before:clean(row.labels.before),inside:clean(row.labels.inside),after:clean(row.labels.after)}:{before:"",inside:"",after:""}};
      });
    for(let index=rows.length-1;index>=0;index--){
      if(!isSummary(rows[index]))continue;
      const children=[];
      for(let i=index+1;i<rows.length&&Number(rows[i].level||0)>Number(rows[index].level||0);i++)if(rows[i].start&&rows[i].end)children.push(rows[i]);
      if(children.length){rows[index].start=children.map(row=>row.start).sort()[0];rows[index].end=children.map(row=>row.end).sort().at(-1);}
    }
    const datedTasks=rows.filter(row=>!isSummary(row)&&row.start&&row.end);
    const bounds=datedTasks.length?datedTasks:rows;
    let first=bounds.map(row=>row.start).filter(Boolean).sort()[0]||iso(src.range?.start)||iso(src.project?.startDate)||iso(new Date());
    let last=bounds.map(row=>row.end).filter(Boolean).sort().at(-1)||iso(src.range?.end)||addDays(first,28);
    first=addDays(first,-14);last=addDays(last,14);
    const days=[];for(let cursor=first,guard=0;daysBetween(cursor,last)>=0&&guard<36600;cursor=addDays(cursor,1),guard++)days.push(cursor);
    const api=getCws(),current=api?.getState?.(),calendar=src.calendar||current?.settings?.calendar||{};
    const preferences=src.preferences||{ganttHighlightWeekends:current?.settings?.preferences?.ganttHighlightWeekends!==false};
    const nonWorkingDates=Array.isArray(src.nonWorkingDates)?src.nonWorkingDates:api?.calendar?.isNonWorkingDate&&current?days.filter(day=>api.calendar.isNonWorkingDate({...current,settings:{...current.settings,calendar}},day)):undefined;
    return {...src,printCompanyId:companyBranding().id,rows,calendar,preferences,nonWorkingDates,range:{start:first,end:days.at(-1)||last,days}};
  }

  const text=(x,y,value,size=2,weight=700,anchor="middle",extra="")=>`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" dominant-baseline="middle" font-family="Arial,Helvetica,sans-serif" ${extra}>${esc(value)}</text>`;
  const rect=(x,y,w,h,fill="#fff",stroke="#000",sw=.15,extra="")=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
  const line=(x1,y1,x2,y2,sw=.15,stroke="#000",extra="")=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;

  let labelMeasureContext;
  const labelWidths=new Map();
  function printTextWidth(value,size,weight=600){
    const key=`${size}|${weight}|${value}`;if(labelWidths.has(key))return labelWidths.get(key);
    let width;
    try{
      labelMeasureContext ||= document.createElement('canvas').getContext('2d');
      labelMeasureContext.font=`${weight} 100px Arial,Helvetica,sans-serif`;
      width=labelMeasureContext.measureText(value).width*size/100;
    }catch(_){width=String(value).length*size*.62;}
    labelWidths.set(key,width);return width;
  }
  function fitPrintLabel(value,available,size,weight=600){
    const full=clean(value),width=printTextWidth(full,size,weight);
    if(width<=available)return {value:full,width};
    if(available<printTextWidth('…',size,weight))return {value:'',width:0};
    let low=0,high=full.length;
    while(low<high){const mid=Math.ceil((low+high)/2);if(printTextWidth(full.slice(0,mid)+'…',size,weight)<=available)low=mid;else high=mid-1;}
    const shown=full.slice(0,low).trimEnd()+'…';return {value:shown,width:printTextWidth(shown,size,weight)};
  }

  function calendarSvg(data,x,y,width){
    const days=data.range.days,dayWidth=width/days.length,segments=kind=>{
      const out=[];days.forEach(day=>{const d=date(day),wk=isoWeek(day),key=kind==="month"?`${d.getUTCFullYear()}-${d.getUTCMonth()}`:`${isoWeekYear(day)}-${wk}`,label=kind==="month"?`${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`:`W${String(wk).padStart(2,"0")}`;const last=out.at(-1);if(last?.key===key)last.count++;else out.push({key,label,count:1});});return out;
    };
    let out="",xx=x;
    segments("month").forEach(seg=>{const w=seg.count*dayWidth;out+=rect(xx,y,w,5)+text(xx+w/2,y+2.5,seg.label,Math.min(1.45,w/Math.max(3,seg.label.length)*1.5),850);xx+=w;});
    const dayNames=["Zo","Ma","Di","Wo","Do","Vr","Za"],step=Math.max(1,Math.ceil(.72/Math.max(dayWidth,.01)));
    days.forEach((day,index)=>{const d=date(day),cx=x+index*dayWidth,fill=dayFill(data,day),font=clamp(dayWidth*.55,.4,.85);out+=rect(cx,y+5,dayWidth,4,fill,"#95a4b5",.07)+rect(cx,y+9,dayWidth,4,fill,"#95a4b5",.07);if(index%step===0||d.getUTCDate()===1)out+=text(cx+dayWidth/2,y+7,pad(d.getUTCDate()),font,650)+text(cx+dayWidth/2,y+11,dayNames[d.getUTCDay()],font*.9,550);});
    xx=x;segments("week").forEach(seg=>{const w=seg.count*dayWidth;out+=rect(xx,y+13,w,5,"#fff","#667b90",.18)+text(xx+w/2,y+15.5,seg.label,Math.min(1.1,w/Math.max(2,seg.label.length)),750);xx+=w;});
    return out;
  }

  function renderSvg(data,logoDataUrl=""){
    const branding=printBranding(data);logoDataUrl=safeRasterData(logoDataUrl);
    const W=420,H=297,m=4,headerH=24,calendarH=18,calendarY=m+headerH,leftW=142,chartX=m+leftW,chartW=W-2*m-leftW;
    const legendRows=[],seen=new Set();
    data.rows.forEach(row=>{if(isSummary(row))return;const key=`${row.dept}|${row.color}`;if(!seen.has(key)){seen.add(key);legendRows.push(row);}});
    const legendH=10+Math.ceil(Math.max(1,legendRows.length)/5)*5,visibleRows=data.rows.length+1;
    const rowH=Math.min(6.4,Math.max(1.25,(H-m-(calendarY+calendarH)-calendarH-1-legendH)/Math.max(visibleRows,1)));
    const bodyY=calendarY+calendarH,bodyH=visibleRows*rowH,bottomCalendarY=bodyY+bodyH,legendY=bottomCalendarY+calendarH+1,dayWidth=chartW/data.range.days.length;
    const cols=[10,50,28,41,13],colX=[m,m+10,m+60,m+88,m+129],barNodes=[],labelObstacles=[];
    const routeGap=Math.min(1.6,rowH*.25),labelGap=routeGap+.8;
    let out=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="420mm" height="297mm" viewBox="0 0 420 297">${rect(m,m,W-2*m,H-2*m,"#fff","#000",.45)}`;
    out+=rect(m,m,82,headerH,"#fff","#000",.18);
    if(logoDataUrl){const href=esc(logoDataUrl);out+=`<image href="${href}" xlink:href="${href}" x="${m+6}" y="${m+3.2}" width="70" height="${branding.internal?17.5:14.5}" preserveAspectRatio="xMidYMid meet" aria-label="${esc(branding.name)}"/>`;}
    if(!logoDataUrl||!branding.internal)out+=text(m+41,m+(logoDataUrl?21:12),shorten(branding.name,48),logoDataUrl?2:2.6,800);
    out+=text(W/2,m+7.5,shorten(projectTitle(data.project),80),3.3,900)+text(W/2,m+13,`Opdrachtg.: ${shorten(projectClient(data.project),55)}`,2.15,800)+text(W/2,m+18,`Bouwplanning ${nl(data.range.start)} t/m ${nl(data.range.end)} · ${data.revision?.revNo||"Live"}`,1.65,700);
    out+=rect(m,calendarY,leftW,calendarH)+calendarSvg(data,chartX,calendarY,chartW);cols.forEach((w,index)=>out+=rect(colX[index],calendarY,w,calendarH));
    [[m+5,"Regel"],[m+35,"Naam"],[m+74,"Bouwkundig"],[m+108.5,"Resource"],[m+135.5,"Dagen"]].forEach(item=>out+=text(item[0],calendarY+calendarH-1.8,item[1],1.5,900));
    for(let index=0;index<visibleRows;index++){
      const row=data.rows[index],y=bodyY+index*rowH,fill=row&&isSummary(row)?"#63cfc9":index%2?"#f0f0f0":"#fff";cols.forEach((w,col)=>out+=rect(colX[col],y,w,rowH,fill,"#555",.1));
      if(row){const taskFs=clamp(rowH*.3,.9,1.85),cellFs=clamp(rowH*.27,.8,1.55);out+=text(m+5,y+rowH/2,row.no,taskFs,900)+text(m+12+clamp(Number(row.level||0)*2,0,8),y+rowH/2,shorten(row.name,44),taskFs,isSummary(row)?900:700,"start")+text(m+62,y+rowH/2,shorten(row.dept,23),cellFs,700,"start")+text(m+90,y+rowH/2,shorten(row.resource,33),cellFs,700,"start")+text(m+135.5,y+rowH/2,row.durationText,cellFs,700);}
    }
    data.range.days.forEach((day,index)=>{const d=date(day),x=chartX+index*dayWidth;if(dayFill(data,day)!=="#fff")out+=rect(x,bodyY,dayWidth,bodyH,dayFill(data,day),"none",0,`data-date="${day}" data-nonworking="${isNonWork(data,day)}"`);out+=line(x,bodyY,x,bottomCalendarY,d.getUTCDate()===1?.45:d.getUTCDay()===1?.3:.075,d.getUTCDate()===1||d.getUTCDay()===1?"#657b91":"#9aaaba");});
    for(let index=0;index<=visibleRows;index++)out+=line(chartX,bodyY+index*rowH,chartX+chartW,bodyY+index*rowH,.07,"#777");
    const today=iso(new Date());if(today&&daysBetween(data.range.start,today)>=0&&daysBetween(today,data.range.end)>=0){const x=chartX+daysBetween(data.range.start,today)*dayWidth;out+=line(x,calendarY,x,bottomCalendarY,.45,"#dc2626")+text(x+1,calendarY+2,"Vandaag",1.05,900,"start",`fill="#dc2626"`);}
    const appendLabel=(kind,row,value,x,y,available,size,anchor='start')=>{
      const fitted=fitPrintLabel(value,Math.max(0,available),size);if(!fitted.value)return 0;
      out+=text(x,y,fitted.value,size,600,anchor,`fill="#142b44" data-label-${kind}="1" data-row-id="${esc(row.id)}" data-full-label="${esc(clean(value))}"`);
      const left=anchor==='end'?x-fitted.width:x;
      labelObstacles.push({id:`${row.id}:${kind}`,left,right:left+fitted.width,top:y-size*.8,bottom:y+size*.8});
      return fitted.width;
    };
    data.rows.forEach((row,index)=>{
      if(!row.start||!row.end)return;
      const startIndex=clamp(daysBetween(data.range.start,row.start),0,data.range.days.length-1),endIndex=clamp(daysBetween(data.range.start,row.end),0,data.range.days.length-1),x=chartX+startIndex*dayWidth,width=Math.max(dayWidth,(endIndex-startIndex+1)*dayWidth),y=bodyY+index*rowH;
      if(isSummary(row)){
        const cy=y+rowH/2,fs=clamp(rowH*.18,.55,1.15);
        barNodes.push({id:row.id,left:x,right:x+width,top:cy-.4,bottom:cy+.4,centerY:cy});
        out+=line(x,cy,x+width,cy,.8,"#455f78")+line(x,cy,x,y+rowH*.8,.5,"#455f78")+line(x+width,cy,x+width,y+rowH*.8,.5,"#455f78");
        appendLabel('before',row,row.labels?.before,x-labelGap,cy,x-chartX-labelGap,fs,'end');
        appendLabel('summary',row,row.labels?.inside,x+.6,y+rowH*.83,chartX+chartW-x-.6,fs);
        appendLabel('after',row,row.labels?.after,x+width+labelGap,cy,chartX+chartW-x-width-labelGap,fs);
        return;
      }
      if(row.baselineStart&&row.baselineEnd){const bx=chartX+daysBetween(data.range.start,row.baselineStart)*dayWidth,bw=(daysBetween(row.baselineStart,row.baselineEnd)+1)*dayWidth;out+=rect(bx,y+rowH-.6,bw,.45,"#9caaba","none",0,`data-baseline="${esc(row.id)}"`);}
      if(row.milestone){
        const cx=x+dayWidth/2,cy=y+rowH/2,size=Math.min(2,rowH*.35),fs=Math.min(1.2,rowH*.3);
        barNodes.push({id:row.id,left:cx-size,right:cx+size,top:cy-size,bottom:cy+size,centerY:cy});
        out+=`<polygon data-milestone="${esc(row.id)}" points="${cx},${cy-size} ${cx+size},${cy} ${cx},${cy+size} ${cx-size},${cy}" fill="${esc(row.color)}" stroke="${row.critical?"#c54f51":"#142b44"}" stroke-width=".25"/>`;
        appendLabel('before',row,row.labels?.before,cx-size-labelGap,cy,cx-size-labelGap-chartX,fs,'end');
        const nameX=cx+size+labelGap,nameW=appendLabel('milestone',row,row.name,nameX,cy,chartX+chartW-nameX,fs);
        const after=clean(row.labels?.after).split(' | ').filter(value=>value!==row.name).join(' | '),afterX=nameX+nameW+labelGap;
        appendLabel('after',row,after,afterX,cy,chartX+chartW-afterX,fs);
        return;
      }
      const barH=Math.min(rowH*.65,4.2),barY=y+(rowH-barH)/2,labelFs=clamp(barH*.3,.65,1.15),before=clean(row.labels?.before),inside=clean(row.labels?.inside),after=clean(row.labels?.after);
      barNodes.push({id:row.id,left:x,right:x+width,top:barY,bottom:barY+barH,centerY:barY+barH/2});
      appendLabel('before',row,before,x-labelGap,barY+barH/2,x-chartX-labelGap,labelFs,'end');
      out+=`<rect x="${x}" y="${barY}" width="${width}" height="${barH}" rx=".45" fill="${esc(row.color)}" stroke="#000" stroke-width=".25"/>`;
      if(row.critical)out+=line(x,barY,x+width,barY,.6,"#c54f51",`data-critical="${esc(row.id)}"`);
      if(inside&&width>1.2)out+=text(x+.6,barY+barH/2,fitPrintLabel(inside,width-1.2,labelFs,900).value,labelFs,900,"start",`fill="#fff" data-label-inside="1"`);
      appendLabel('after',row,after,x+width+labelGap,barY+barH/2,chartX+chartW-x-width-labelGap,labelFs);
    });
    if(data.meta?.showDeps){
      const routing=window.CWS_GanttDependencyRouting||window.parent?.CWS_GanttDependencyRouting;
      const routes=routing?.route(barNodes,data.dependencies||[],{gap:routeGap,rowGap:rowH*.28,obstacles:labelObstacles})||[];
      out+='<defs><marker id="print-dependency-arrow" markerWidth="1.5" markerHeight="1.5" refX="5" refY="3" viewBox="0 0 6 6" orient="auto" markerUnits="userSpaceOnUse"><path d="M 0 0 L 6 3 L 0 6 Z" fill="#9d4a45"/></marker></defs>';
      for(const dependency of routes){
        if(!dependency.path)continue;
        out+=`<path d="${esc(dependency.path)}" fill="none" stroke="#fff" stroke-width=".65" stroke-linejoin="round" stroke-linecap="round"/>`;
        out+=`<path data-dependency="${esc(dependency.type)}" data-from="${esc(dependency.from)}" data-to="${esc(dependency.to)}" d="${esc(dependency.path)}" fill="none" stroke="#9d4a45" stroke-width=".25" stroke-linejoin="round" stroke-linecap="round" marker-end="url(#print-dependency-arrow)"><title>${esc(dependency.type)} ${Number(dependency.lag)||0} d</title></path>`;
      }
    }
    out+=rect(m,bottomCalendarY,leftW,calendarH)+calendarSvg(data,chartX,bottomCalendarY,chartW);
    out+=rect(m,legendY,W-2*m,legendH,"#fff","#000",.3)+text(m+3,legendY+5,"Legenda",1.55,900,"start");
    legendRows.forEach((row,index)=>{const x=m+28+(index%5)*76,y=legendY+3+Math.floor(index/5)*5;out+=rect(x,y,10,2.3,row.color)+text(x+12,y+1.15,shorten(row.dept,26),1.25,700,"start");});
    return `${out}</svg>`;
  }

  function buildHtml(data,logoDataUrl=""){
    const name=fileName(data);
    return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>${esc(name)}</title><style>@page{size:A3 landscape;margin:0}html,body{margin:0;width:420mm;height:297mm;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}svg{width:420mm;height:297mm;display:block}</style></head><body>${renderSvg(data,logoDataUrl)}</body></html>`;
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
    if(!frame){frame=document.createElement("iframe");frame.id="cwsGanttPrintFrame";frame.title="Gantt A3 afdruk";frame.setAttribute("aria-hidden","true");frame.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none";document.body.appendChild(frame);}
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
