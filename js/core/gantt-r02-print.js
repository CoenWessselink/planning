var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* CWS Planning R02 A3 renderer. V150 host protocol retained for compatible iframe loading. */
(()=>{
  "use strict";

  const VERSION=150;
  const MARKER="CWS_GANTT_A3_V150_GANTT_ONLY";
  const SCRIPT_ID="cwsBwsA3PrintFinalScript";
  const SCRIPT_URL="/js/core/gantt-r02-print.js?v=20261230-print2";
  const LOGO_URL="/assets/tasche-logo.png";
  const MONTHS=["Januari","Februari","Maart","April","Mei","Juni","Juli","Augustus","September","Oktober","November","December"].map(name=>CWSL.t(name));
  const PALETTE=["#0b71bd","#00a65a","#302e6e","#8b35c9","#168fb0","#f28c00","#176be8","#00b050","#b57a28"];
  const PAPER_SIZE={A4:[297,210],A3:[420,297],A2:[594,420],A1:[841,594],A0:[1189,841]};
  const ROW_HEIGHT_MM=8;
  const PRINT_MARGIN_DAYS=7;
  const PRINT_SCALES=["day","week","month"];
  let cachedLogoDataUrl="",cachedLogoKey="";

  // The legacy host injector uses the same print marker but does not publish
  // the shared sheet API. An import preview still needs that read-only API.
  if(window.__CWS_GANTT_A3===MARKER&&window.CWS_GanttSheet)return;
  window.__CWS_GANTT_A3=MARKER;

  const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch]));
  const pad=value=>String(value).padStart(2,"0");
  const clean=value=>String(value??"").replace(/\s+/g," ").trim();
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const normalizeBarShape=value=>value==="rectangle"||value==="capsule"?value:"rounded";
  const shorten=(value,max)=>clean(value).length>max?`${clean(value).slice(0,Math.max(1,max-1)).trimEnd()}…`:clean(value);

  function date(value){
    if(value instanceof Date&&Number.isFinite(value.getTime()))return new Date(Date.UTC(value.getFullYear(),value.getMonth(),value.getDate()));
    const raw=String(value||"").trim().slice(0,10);
    let match=raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if(!match){const local=raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);if(local)match=[local[0],local[3],local[2],local[1]];}
    if(!match)return null;
    const result=new Date(Date.UTC(+match[1],+match[2]-1,+match[3]));
    return result.getUTCFullYear()===+match[1]&&result.getUTCMonth()===+match[2]-1&&result.getUTCDate()===+match[3]?result:null;
  }
  function iso(value){const d=date(value);return d?`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`:"";}
  function nl(value){const d=date(value);return d?new Intl.DateTimeFormat(CWSL.locale(),{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"UTC"}).format(d):"-";}
  function addDays(value,amount){const d=date(value)||new Date();d.setUTCDate(d.getUTCDate()+Number(amount||0));return d.toISOString().slice(0,10);}
  function daysBetween(start,end){const a=date(start),b=date(end);return a&&b?Math.round((b-a)/86400000):0;}
  function isoWeek(value){const d=date(value),weekday=d.getUTCDay()||7,x=new Date(d);x.setUTCDate(d.getUTCDate()+4-weekday);return Math.ceil((((x-new Date(Date.UTC(x.getUTCFullYear(),0,1)))/86400000)+1)/7);}
  function isoWeekYear(value){const d=date(value);d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));return d.getUTCFullYear();}
  function isSummary(row){return /summary|phase|fase/i.test(row?.type||row?.kind||"")||row?.summary===true||row?.printContextOnly===true;}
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
  function visibleDepartment(row){
    const api=getCws(),raw=clean(row?.department??row?.afdeling??row?.raw?.department??row?.dept),state=api?.getState?.();
    if(api?.departments?.resolve)return api.departments.resolve(raw,state)?api.departments.label(raw,state):"Zonder afdeling";
    return discipline(row);
  }
  function projectTitle(project){return clean(project?.name||project?.title||project?.omschrijving||project?.description)||"Project";}
  function projectClient(project){return clean(project?.client||project?.customer||project?.opdrachtgever||project?.klant)||"-";}
  function safeFilePart(value){return clean(value).normalize("NFKD").replace(/[\/:*?"<>|]+/g,"-").slice(0,80)||"planning";}
  function fileName(data){const now=new Date(),stamp=`${pad(now.getDate())}-${pad(now.getMonth()+1)}-${now.getFullYear()}`;return [projectTitle(data.project),projectClient(data.project),stamp].map(safeFilePart).join(" – ");}
  // A delivery belongs to its frozen publisher, even if an invited reader
  // has an unrelated company open in another part of the application.
  const deliveryPage=!!document.getElementById?.("revisionReader");
  function getCws(){if(deliveryPage)return null;try{return window.CWS||(window.parent&&window.parent!==window?window.parent.CWS:null);}catch(_){return window.CWS||null;}}

  function companyOwner(){
    if(deliveryPage)return null;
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
    if(deliveryPage){
      const logo=safeRasterData(data?.logo);
      return {id:"",name:clean(data?.companyName)||"CWS Planning",internal:!!logo&&data?.internalLogo===true,logo,key:"delivery"};
    }
    const branding=companyBranding();
    if(data&&Object.hasOwn(data,"printCompanyId")&&data.printCompanyId!==branding.id)throw new Error(CWSL.t("De bedrijfskeuze is gewijzigd. Open de planning opnieuw voordat u afdrukt."));
    return branding;
  }
  function cachedLogoFor(data){
    const branding=printBranding(data);
    if(deliveryPage)return branding.logo;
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
      reader.onerror=()=>reject(reader.error||new Error(CWSL.t("Logo kon niet als data-URL worden gelezen.")));
      reader.readAsDataURL(blob);
    });
  }

  async function resolveLogoDataUrl(data){
    const branding=printBranding(data);
    if(deliveryPage)return branding.logo;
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

  function prepareModel(options={}){
    const src=window.CWS_GANTT_PRINT_SOURCE?.getBwsPrintModel?.(options)||{project:{name:"Project"},rows:[]};
    return prepareSourceModel(src,companyBranding().id);
  }
  function prepareSourceModel(src,printCompanyId,margin=PRINT_MARGIN_DAYS){
    const rows=(src.rows||[]).map((row,index)=>{
        const schedule=src.schedules?.[row.id]||{};
        let start=iso(row.start||schedule.start),end=iso(row.end||schedule.end);
        if(start&&end&&daysBetween(start,end)<0)[start,end]=[end,start];
        const rawDuration=row.milestone?0:row.workdays||row.duration||schedule.workdays||"";
        return {...row,no:row.no||index+1,name:clean(row.name||row.title||row.id),start,end,resource:clean(row.resource||row.resourceName||row.resourceId)||"-",dept:visibleDepartment(row),color:colorFor(row,index),durationText:row.milestone?"0 d":clean(row.durationText)||(rawDuration?`${rawDuration} d`:"-"),labels:row.labels&&typeof row.labels==="object"?{before:clean(row.labels.before),inside:clean(row.labels.inside),after:clean(row.labels.after)}:{before:"",inside:"",after:""}};
      });
    for(let index=rows.length-1;index>=0;index--){
      if(!isSummary(rows[index]))continue;
      const children=[];
      for(let i=index+1;i<rows.length&&Number(rows[i].level||0)>Number(rows[index].level||0);i++)if(rows[i].start&&rows[i].end)children.push(rows[i]);
      if(children.length){rows[index].start=children.map(row=>row.start).sort()[0];rows[index].end=children.map(row=>row.end).sort().at(-1);}
    }
    // Print the selected source snapshot, never the viewport, baseline or a
    // manually dated summary. Retain known endpoints of partially dated tasks.
    const knownDates=rows.filter(row=>!isSummary(row)).flatMap(row=>[row.start,row.end]).filter(Boolean).sort();
    let first=knownDates[0]||iso(new Date());
    let last=knownDates.at(-1)||first;
    if(last<first)last=first;
    first=addDays(first,-margin);last=addDays(last,margin);
    const days=[];for(let cursor=first;cursor<=last;cursor=addDays(cursor,1))days.push(cursor);
    const api=getCws(),current=api?.getState?.(),calendar=src.calendar||current?.settings?.calendar||{};
    const preferences=src.preferences||{ganttHighlightWeekends:current?.settings?.preferences?.ganttHighlightWeekends!==false};
    const nonWorkingDates=Array.isArray(src.nonWorkingDates)?src.nonWorkingDates:api?.calendar?.isNonWorkingDate&&current?days.filter(day=>api.calendar.isNonWorkingDate({...current,settings:{...current.settings,calendar}},day)):undefined;
    return {...src,revision:src.revision||src.meta?.revision||null,printCompanyId,rows,calendar,preferences,nonWorkingDates,range:{start:first,end:days.at(-1)||last,days}};
  }

  function printDepartmentChoices(model){
    const api=getCws(),state=api?.getState?.(),departments=api?.departments,known=new Map(),rowKeys=new Map();
    const canonical=value=>String(departments?.resolve?departments.resolve(value,state)||"":clean(value));
    for(const row of model.rows){
      const raw=clean(row.department??row.afdeling??row.raw?.department??row.dept),resolved=raw&&raw!=="-"?canonical(raw):"",key=resolved||"__unassigned__";
      rowKeys.set(String(row.id),key);
      if(isSummary(row))continue;
      if(!known.has(key))known.set(key,{value:key,label:resolved?(departments?.label?.(raw,state)||raw):CWSL.t("Zonder afdeling")});
    }
    const current=canonical(model.meta?.filters?.department||"");
    return {options:[{value:"",label:CWSL.t("Alle afdelingen")},...Array.from(known.values()).sort((a,b)=>a.label.localeCompare(b.label,"nl"))],rowKeys,current:known.has(current)?current:""};
  }

  function selectPrintModel(snapshot,choices,options={},margin=PRINT_MARGIN_DAYS){
    const department=String(options.department||""),filters=snapshot.meta?.filters||{},scope=options.scope==="all"?"all":"current";
    if(!choices.options.some(option=>option.value===department))throw new Error(CWSL.t("Kies een afdeling uit deze projectplanning."));
    const resource=scope==="current"?String(filters.resource||""):"",search=scope==="current"?clean(filters.search).toLowerCase():"";
    const departmentLabel=choices.options.find(option=>option.value===department).label;
    let rows=snapshot.rows;
    if(department||resource||search){
      const selected=new Set(rows.filter(row=>!isSummary(row)&&(!department||choices.rowKeys.get(String(row.id))===department)&&(!resource||String(row.resourceId||"")===resource)&&(!search||[row.id,row.name,row.department].join(" ").toLowerCase().includes(search))).map(row=>String(row.id)));
      const keep=new Set(selected),byId=new Map(rows.map(row=>[String(row.id),row])),ancestors=[];
      for(const row of rows){
        while(ancestors.length&&Number(ancestors.at(-1).level||0)>=Number(row.level||0))ancestors.pop();
        if(selected.has(String(row.id))){
          ancestors.forEach(parent=>keep.add(String(parent.id)));
          const visited=new Set();let parent=byId.get(String(row.parent||""));
          while(parent&&!visited.has(String(parent.id))){visited.add(String(parent.id));keep.add(String(parent.id));parent=byId.get(String(parent.parent||""));}
        }
        ancestors.push(row);
      }
      rows=rows.filter(row=>keep.has(String(row.id))).map(row=>selected.has(String(row.id))||isSummary(row)?row:{...row,printContextOnly:true});
    }
    const ids=new Set(rows.map(row=>String(row.id))),dependencies=(snapshot.dependencies||[]).filter(dep=>ids.has(String(dep.from))&&ids.has(String(dep.to)));
    return prepareSourceModel({...snapshot,rows,dependencies,meta:{...snapshot.meta,printSelection:{department,departmentLabel,scope,resource,search}}},snapshot.printCompanyId,margin);
  }

  const text=(x,y,value,size=2,weight=700,anchor="middle",extra="")=>CWSL.html`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" dominant-baseline="middle" text-rendering="geometricPrecision" font-family="Arial,Helvetica,'Liberation Sans',sans-serif" ${extra}>${esc(value)}</text>`;
  const rect=(x,y,w,h,fill="#fff",stroke="#000",sw=.15,extra="")=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
  const line=(x1,y1,x2,y2,sw=.15,stroke="#000",extra="")=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;

  let labelMeasureContext;
  const labelWidths=new Map();
  function printTextWidth(value,size,weight=600){
    const key=`${size}|${weight}|${value}`;if(labelWidths.has(key))return labelWidths.get(key);
    let width;
    try{
      labelMeasureContext ||= document.createElement('canvas').getContext('2d');
      labelMeasureContext.font=`${weight} 100px Arial,Helvetica,"Liberation Sans",sans-serif`;
      width=labelMeasureContext.measureText(value).width*size/100;
    }catch(_){width=String(value).length*size*.62;}
    labelWidths.set(key,width);return width;
  }
  function fitPrintLabel(value,available,size,weight=600,marginEm=.2){
    // SVG ink can extend beyond the canvas advance width, especially for the
    // final glyph or ellipsis. Keep a small font-relative margin inside the cell.
    available=Math.max(0,available-size*marginEm);
    const full=clean(value),width=printTextWidth(full,size,weight);
    if(width<=available)return {value:full,width};
    // Chromium can draw the ellipsis nearly half an em past its measured
    // advance. Reserve that ink only when a label actually needs shortening.
    available=Math.max(0,available-size*.4);
    if(available<printTextWidth('…',size,weight))return {value:'',width:0};
    let low=0,high=full.length;
    while(low<high){const mid=Math.ceil((low+high)/2);if(printTextWidth(full.slice(0,mid)+'…',size,weight)<=available)low=mid;else high=mid-1;}
    const shown=full.slice(0,low).trimEnd()+'…';return {value:shown,width:printTextWidth(shown,size,weight)};
  }

  function compactCell(x,cy,value,width,size,weight,attrs){
    // Numbering, durations and short column headers must stay unambiguous on A4.
    const limit=Math.max(.1,width-size*.4);
    if(printTextWidth(value,size,weight)>limit)attrs+=` textLength="${limit}" lengthAdjust="spacingAndGlyphs"`;
    return text(x,cy,value,size,weight,"middle",attrs);
  }
  const taskIndent=row=>clamp(Number(row.level||0)*2,0,8);
  const taskWeight=row=>isSummary(row)?900:700;
  function fullLabel(value,size,weight,limit){
    // Pin the SVG advance to the same measurement used for layout. Chromium
    // on Windows can otherwise round glyph advances differently at preview
    // and print resolution, accumulating several pixels on a long identifier.
    const width=Math.min(printTextWidth(value,size,weight),limit);
    const attrs=width>0?` textLength="${width}" lengthAdjust="spacingAndGlyphs"`:"";
    return {value,width,attrs};
  }
  // Windows SVG bounds add up to one viewBox unit on each side,
  // even when a large sheet uses a font smaller than one unit.
  const nameInkAllowance=size=>Math.max(2.1,size*1.1);
  const phaseLabelInset=1.2;
  function taskNameCell(x,cy,name,width,size,weight){
    const label=fullLabel(name,size,weight,width-nameInkAllowance(size));
    return text(x,cy,name,size,weight,"start",`data-print-cell="name" data-full-text="${esc(name)}" data-cell-width="${width}"${label.attrs}`);
  }

  function printTypography(data){
    const [width,height]=PAPER_SIZE[data.printSettings?.paper]||PAPER_SIZE.A3;
    // Undo the SVG's physical paper scale for readable text and fixed row sizes.
    // Only a table that would overflow may shrink to retain every source row.
    const scale=Math.max(420/width,297/height);
    return {readable:true,scale,font:size=>Math.max(2.5,size)*scale};
  }

  function calendarSvg(data,x,y,width){
    const days=data.range.days,dayWidth=width/days.length,segments=kind=>{
      const out=[];days.forEach(day=>{const d=date(day),wk=isoWeek(day),key=kind==="month"?`${d.getUTCFullYear()}-${d.getUTCMonth()}`:`${isoWeekYear(day)}-${wk}`,label=kind==="month"?`${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`:`W${String(wk).padStart(2,"0")}`;const last=out.at(-1);if(last?.key===key)last.count++;else out.push({key,label,start:day,count:1});});return out;
    };
    const font=printTypography(data).font(2.5),scale=data.printSettings?.scale||"week",dayNames=[CWSL.t("Zo"),CWSL.t("Ma"),CWSL.t("Di"),CWSL.t("Wo"),CWSL.t("Do"),CWSL.t("Vr"),CWSL.t("Za")];
    const label=(cx,cy,value,w,h,kind,alternative="")=>{
      // Never discard an axis label because the column is narrow. Turn the
      // smallest labels to use the cell height and fit both dimensions.
      const shown=alternative&&printTextWidth(value,font,750)>w-.6?alternative:value;
      const rotate=w<font*1.8&&w<h,across=rotate?h:w,high=rotate?w:h;
      const sx=Math.min(1,across*.9/(printTextWidth(shown,font,750)+font*.35)),sy=Math.min(1,high*.67/font);
      const transform=`translate(${cx} ${cy})${rotate?" rotate(-90)":""} scale(${sx} ${sy}) translate(${-cx} ${-cy})`;
      return text(cx,cy,shown,font,750,"middle",`data-print-calendar="${kind}" transform="${transform}"`);
    };
    let out="",xx=x;
    segments("month").forEach(seg=>{
      const w=seg.count*dayWidth,d=date(seg.start),name=MONTHS[d.getUTCMonth()],year=String(d.getUTCFullYear());
      out+=rect(xx,y,w,scale==="month"?24:7);
      if(scale==="month")out+=label(xx+w/2,y+7,name,w,12,"month",name.slice(0,3))+label(xx+w/2,y+17,year,w,10,"year");
      else out+=label(xx+w/2,y+3.5,seg.label,w,7,"month",name.slice(0,3)+" "+year);
      xx+=w;
    });
    if(scale==="month")return out;
    xx=x;segments("week").forEach(seg=>{
      const w=seg.count*dayWidth;
      out+=rect(xx,y+7,w,scale==="day"?6:17,"#f3f6fa","#667b90",.18)+label(xx+w/2,y+(scale==="day"?10:12),seg.label,w,6,"week");
      if(scale==="week")out+=label(xx+w/2,y+19,nl(seg.start).slice(0,5),w,8,"week-start");
      xx+=w;
    });
    if(scale==="day")days.forEach((day,index)=>{
      const d=date(day),cx=x+index*dayWidth,fill=dayFill(data,day);
      out+=rect(cx,y+13,dayWidth,5.5,fill,"#95a4b5",.07)+rect(cx,y+18.5,dayWidth,5.5,fill,"#95a4b5",.07)
        +label(cx+dayWidth/2,y+15.75,pad(d.getUTCDate()),dayWidth,5.5,"day")+label(cx+dayWidth/2,y+21.25,dayNames[d.getUTCDay()],dayWidth,5.5,"weekday");
    });
    return out;
  }

  function labelGeometry(data,rowH){
    const {font,scale}=printTypography(data);
    const routeGap=Math.min(1.6*scale,rowH*.25),labelGap=routeGap+Math.min(.8*scale,rowH*.15);
    const barH=Math.min(rowH*.65,5.2*scale);
    return {routeGap,labelGap,barH,barFs:Math.min(font(2.5),barH*.6),phaseFs:Math.min(font(2.5),rowH*.32),
      milestoneSize:Math.min(2*scale,rowH*.35),milestoneFs:Math.min(font(2.5),rowH*.55)};
  }
  const milestoneAfter=row=>clean(row.labels?.after).split(" | ").filter(value=>value!==row.name).join(" | ");
  function outsideLabel(value,size,chartW,neighbor=""){
    // Adjacent labels share one budget in proportion to their measured width.
    // In particular, a short duration should leave room for a long task name.
    const width=printTextWidth(value,size,600);
    const combined=width+(neighbor?printTextWidth(neighbor,size,600):0);
    const limit=chartW*.28;
    return fullLabel(value,size,600,combined>limit?limit*width/combined:width);
  }
  const insideFits=(value,width,size)=>printTextWidth(value,size,900)+size*.2<=width-1.2;

  function includeDiagramLabels(data,{chartW,rowH}){
    if(data.lockedPeriod)return data.range;
    const {labelGap,barFs,phaseFs,milestoneSize,milestoneFs}=labelGeometry(data,rowH);
    const range=data.range,rows=data.rows.filter(row=>row.start&&row.end&&row.start>=range.start&&row.end<=range.end).map(row=>({
      row,from:daysBetween(range.start,row.start),to:daysBetween(row.end,range.end),span:daysBetween(row.start,row.end)+1
    }));
    // A longer calendar makes each day narrower. Refit until the outermost ink
    // has a full week of clear space at each edge, rounded to whole days.
    let left=0,right=0;
    for(;;){
      const dayW=chartW/(range.days.length+left+right);
      let nextLeft=left,nextRight=right;
      for(const {row,from,to,span} of rows){
        const {before="",inside="",after=""}=row.labels||{},fs=isSummary(row)?phaseFs:row.milestone?milestoneFs:barFs;
        // textLength fixes the advance, while the final glyph's ink can still
        // overhang it. Reserve that edge once, including for a pair of labels.
        const ink=clamp(fs*.6,1.15,1.45);
        const extent=(value,neighbor="")=>value?labelGap+outsideLabel(value,fs,chartW,neighbor).width+(neighbor?ink/2:ink):0;
        let l=extent(before),r=extent(after);
        if(isSummary(row)){
          if(inside)r=Math.max(r,phaseLabelInset+extent(inside)-labelGap-span*dayW);
        }else if(row.milestone){
          const extra=milestoneAfter(row);
          l+=milestoneSize-dayW/2;
          r=milestoneSize-(span-.5)*dayW+extent(row.name,extra)+extent(extra,row.name);
        }else if(inside&&!insideFits(inside,span*dayW,fs)){
          r=extent(inside,after)+extent(after,inside);
        }
        nextLeft=Math.max(nextLeft,Math.ceil(l/dayW)+PRINT_MARGIN_DAYS-from);
        nextRight=Math.max(nextRight,Math.ceil(r/dayW)+PRINT_MARGIN_DAYS-to);
      }
      if(nextLeft===left&&nextRight===right)break;
      left=nextLeft;right=nextRight;
    }
    if(!left&&!right)return range;
    const start=addDays(range.start,-left),end=addDays(range.end,right);
    return {start,end,days:Array.from({length:range.days.length+left+right},(_,i)=>addDays(start,i))};
  }

  function timelineSvg(data,{chartX,chartW,bodyY,calendarY,rowH,visibleRows,screen=false,showToday=true,shade=true,grid=true}){
    const {readable,scale:fontScale}=printTypography(data);
    const barNodes=[],labelObstacles=[],bodyH=visibleRows*rowH,bottomCalendarY=bodyY+bodyH,dayWidth=chartW/data.range.days.length;
    const {routeGap,labelGap,barH,barFs,phaseFs,milestoneSize,milestoneFs}=labelGeometry(data,rowH);
    const autoFit=!screen&&!data.lockedPeriod;
    let out="";
    data.range.days.forEach((day,index)=>{const d=date(day),x=chartX+index*dayWidth;if(shade&&dayFill(data,day)!=="#fff")out+=rect(x,bodyY,dayWidth,bodyH,dayFill(data,day),"none",0,`data-date="${day}" data-nonworking="${isNonWork(data,day)}"`);if(grid||d.getUTCDate()===1||d.getUTCDay()===1)out+=line(x,bodyY,x,bottomCalendarY,d.getUTCDate()===1?.45:d.getUTCDay()===1?.3:.075,d.getUTCDate()===1||d.getUTCDay()===1?"#657b91":"#9aaaba");});
    for(let index=0;index<=visibleRows;index++)out+=line(chartX,bodyY+index*rowH,chartX+chartW,bodyY+index*rowH,Math.min(.07,rowH*.04),"#777");
    const today=iso(new Date()),hasToday=today&&daysBetween(data.range.start,today)>=0&&daysBetween(today,data.range.end)>=0;
    if(showToday&&hasToday){const x=chartX+daysBetween(data.range.start,today)*dayWidth;out+=line(x,screen?calendarY:bodyY,x,bottomCalendarY,.45,"#176be8");if(!readable)out+=text(x+1,calendarY+2,CWSL.t("Vandaag"),1.05,900,"start",`fill="#176be8"`);}
    const appendLabel=(kind,row,value,x,y,available,size,anchor='start',neighbor='')=>{
      if(!value)return 0;
      const fitted=autoFit&&row.start>=data.range.start&&row.end<=data.range.end?outsideLabel(value,size,chartW,neighbor):fitPrintLabel(value,Math.max(0,available),size);if(!fitted.value)return 0;
      out+=text(x,y,fitted.value,size,600,anchor,`fill="#142b44" data-label-${kind}="1" data-row-id="${esc(row.id)}" data-full-label="${esc(clean(value))}"${fitted.attrs||""}`);
      const left=anchor==='end'?x-fitted.width:x;
      labelObstacles.push({id:`${row.id}:${kind}`,left,right:left+fitted.width,top:y-size*.8,bottom:y+size*.8});
      return fitted.width;
    };
    data.rows.forEach((row,index)=>{
      const y=bodyY+index*rowH;
      if(row.baselineStart&&row.baselineEnd&&row.baselineEnd>=data.range.start&&row.baselineStart<=data.range.end){const bs=row.baselineStart<data.range.start?data.range.start:row.baselineStart,be=row.baselineEnd>data.range.end?data.range.end:row.baselineEnd,bx=chartX+daysBetween(data.range.start,bs)*dayWidth,bw=(daysBetween(bs,be)+1)*dayWidth,bh=Math.min(.45,rowH*.1);out+=rect(bx,y+rowH-bh-Math.min(.15,rowH*.03),bw,bh,"#9caaba","none",0,`data-baseline="${esc(row.id)}"`);}
      if(!row.start||!row.end)return;
      if(row.end<data.range.start||row.start>data.range.end)return;
      const startIndex=clamp(daysBetween(data.range.start,row.start),0,data.range.days.length-1),endIndex=clamp(daysBetween(data.range.start,row.end),0,data.range.days.length-1),x=chartX+startIndex*dayWidth,width=Math.max(dayWidth,(endIndex-startIndex+1)*dayWidth);
      if(isSummary(row)){
        // A standard 8 mm row retains the same readable 2.5 mm phase text as
        // task labels; only compressed rows reduce it to their available space.
        const cy=y+rowH*.3,fs=phaseFs,stroke=Math.min(.8,rowH*.12);
        barNodes.push({id:row.id,left:x,right:x+width,top:cy-stroke/2,bottom:cy+stroke/2,centerY:cy});
        out+=line(x,cy,x+width,cy,stroke,"#455f78",`data-phase-bar="${esc(row.id)}"`)+line(x,cy,x,y+rowH*.8,stroke*.625,"#455f78")+line(x+width,cy,x+width,y+rowH*.8,stroke*.625,"#455f78");
        appendLabel('before',row,row.labels?.before,x-labelGap,cy,x-chartX-labelGap,fs,'end');
        appendLabel('summary',row,row.labels?.inside,x+phaseLabelInset,y+rowH-fs*.8-Math.min(.15*fontScale,rowH*.03),chartX+chartW-x-phaseLabelInset,fs);
        appendLabel('after',row,row.labels?.after,x+width+labelGap,cy,chartX+chartW-x-width-labelGap,fs);
        return;
      }
      if(row.milestone){
        const cx=x+dayWidth/2,cy=y+rowH/2,size=milestoneSize,fs=milestoneFs;
        barNodes.push({id:row.id,left:cx-size,right:cx+size,top:cy-size,bottom:cy+size,centerY:cy});
        out+=`<polygon data-milestone="${esc(row.id)}" points="${cx},${cy-size} ${cx+size},${cy} ${cx},${cy+size} ${cx-size},${cy}" fill="${esc(row.color)}" stroke="${row.critical?"#a65500":"#142b44"}" stroke-width="${Math.min(.25,rowH*.06)}"/>`;
        appendLabel('before',row,row.labels?.before,cx-size-labelGap,cy,cx-size-labelGap-chartX,fs,'end');
        const after=milestoneAfter(row),nameX=cx+size+labelGap;
        const nameW=appendLabel('milestone',row,row.name,nameX,cy,chartX+chartW-nameX,fs,'start',after);
        const afterX=nameX+nameW+labelGap;
        appendLabel('after',row,after,afterX,cy,chartX+chartW-afterX,fs,'start',row.name);
        return;
      }
      const barY=y+(rowH-barH)/2,labelFs=barFs,before=clean(row.labels?.before),inside=clean(row.labels?.inside),after=clean(row.labels?.after);
      const barShape=normalizeBarShape(row.barShape),barRadius=barShape==="rectangle"?0:barShape==="capsule"?Math.min(width,barH)/2:Math.min(.45,barH*.15,width/2);
      barNodes.push({id:row.id,left:x,right:x+width,top:barY,bottom:barY+barH,centerY:barY+barH/2});
      // A narrow task can be shorter than its duration label on a phone.
      // Reserve room on one side before placing the other labels or routing links.
      const inner=inside?fitPrintLabel(inside,width-1.2,labelFs,900).value:"";
      const moveDuration=inside&&(autoFit?!insideFits(inside,width,labelFs):screen&&inner!==inside&&inside.length<=10);
      let left=x-labelGap,right=x+width+labelGap;
      const cy=barY+barH/2;
      if(moveDuration){
        if(autoFit||chartX+chartW-right>=printTextWidth(inside,labelFs,600)+labelFs*.8)
          right+=appendLabel('inside',row,inside,right,cy,chartX+chartW-right,labelFs,'start',after)+labelGap;
        else left-=appendLabel('inside',row,inside,left,cy,left-chartX,labelFs,'end')+labelGap;
      }
      appendLabel('before',row,before,left,cy,left-chartX,labelFs,'end');
      out+=`<rect data-task-bar="${esc(row.id)}" data-bar-shape="${barShape}" x="${x}" y="${barY}" width="${width}" height="${barH}" rx="${barRadius}" fill="${esc(row.color)}" stroke="#000" stroke-width="${Math.min(.25,rowH*.06)}"/>`;
      if(row.critical)out+=line(x,barY,x+width,barY,Math.min(.6,rowH*.1),"#a65500",`data-critical="${esc(row.id)}"`);
      if(!moveDuration&&inside&&width>1.2)out+=text(x+.6,cy,inner,labelFs,900,"start",`fill="#fff" data-label-inside="1"`);
      appendLabel('after',row,after,right,cy,chartX+chartW-right,labelFs,'start',moveDuration?inside:'');
    });
    if(data.meta?.showDeps){
      const routing=window.CWS_GanttDependencyRouting||window.parent?.CWS_GanttDependencyRouting;
      // Route in larger coordinates for dense plans so the shared router's
      // minimum clearance does not overpower the shrunken row spacing.
      const routeScale=Math.max(1,2/rowH),scaled=node=>({...node,left:node.left*routeScale,right:node.right*routeScale,top:node.top*routeScale,bottom:node.bottom*routeScale,...(node.centerY==null?{}:{centerY:node.centerY*routeScale})});
      const routes=routing?.route(barNodes.map(scaled),data.dependencies||[],{gap:routeGap*routeScale,rowGap:rowH*.28*routeScale,obstacles:labelObstacles.map(scaled)})||[];
      const arrowSize=Math.min(1.5,rowH*.28);
      out+=`<defs><marker id="print-dependency-arrow" markerWidth="${arrowSize}" markerHeight="${arrowSize}" refX="5" refY="3" viewBox="0 0 6 6" orient="auto" markerUnits="userSpaceOnUse"><path d="M 0 0 L 6 3 L 0 6 Z" fill="#164679"/></marker></defs>`;
      for(const dependency of routes){
        if(!dependency.path)continue;
        const path=routeScale===1?dependency.path:dependency.points.map((point,index)=>`${index?"L":"M"} ${point.x/routeScale} ${point.y/routeScale}`).join(" ");
        out+=`<path d="${esc(path)}" fill="none" stroke="#fff" stroke-width="${Math.min(.65,rowH*.15)}" stroke-linejoin="round" stroke-linecap="round"/>`;
        out+=`<path data-dependency="${esc(dependency.type)}" data-from="${esc(dependency.from)}" data-to="${esc(dependency.to)}" d="${esc(path)}" fill="none" stroke="#164679" stroke-width="${Math.min(.25,rowH*.06)}" stroke-linejoin="round" stroke-linecap="round" marker-end="url(#print-dependency-arrow)"><title>${esc(dependency.type)} ${Number(dependency.lag)||0} d</title></path>`;
      }
    }
    return {svg:out,hasToday};
  }

  // Same calendar, routing and bar geometry on paper and in the scrollable reader.
  function readTimeline(data,{width,rowHeight,scale,showToday,shade,grid}){
    if(!data.range.days.length||!(width>0&&rowHeight>0))return {axis:"",body:""};
    const model={...data,printSettings:{paper:"A3",scale}},unit=rowHeight/ROW_HEIGHT_MM;
    const chartW=width/unit,visibleRows=model.rows.length;
    const wrap=(height,content)=>`<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 ${chartW} ${height}">${content}</svg>`;
    return {
      axis:wrap(24,calendarSvg(model,0,0,chartW)),
      body:wrap(visibleRows*ROW_HEIGHT_MM,timelineSvg(model,{chartX:0,chartW,bodyY:0,calendarY:0,rowH:ROW_HEIGHT_MM,visibleRows,screen:true,showToday,shade,grid}).svg)
    };
  }

  function pageLayout(data){
    const {scale:fontScale,font}=printTypography(data);
    const W=420,H=297,m=4,headerH=24,calendarH=24,calendarY=m+headerH;
    // A department may use a different task colour for each project phase.
    // Keep those colours in one swatch beside a single department name.
    const departments=new Map();
    for(const row of data.rows){
      if(isSummary(row))continue;
      const key=clean(row.dept).toLowerCase();
      if(!departments.has(key))departments.set(key,{dept:row.dept,colors:new Set()});
      departments.get(key).colors.add(row.color.toLowerCase());
    }
    const legendRows=[...departments.values()];
    const legendLines=Math.max(1,Math.ceil(legendRows.length/5));
    const legendH=Math.min(42,(9+legendLines*5)*fontScale),legendTitleH=Math.min(7*fontScale,legendH/3);
    const legendRowH=(legendH-legendTitleH-1)/legendLines,legendFs=Math.min(font(2.5),legendRowH*.55),visibleRows=data.rows.length+1;
    const availableBodyH=H-m-(calendarY+calendarH)-calendarH-1-legendH;
    const rowH=Math.min(ROW_HEIGHT_MM*fontScale,availableBodyH/visibleRows);
    const bodyY=calendarY+calendarH,bodyH=visibleRows*rowH,bottomCalendarY=bodyY+bodyH,legendY=bottomCalendarY+calendarH+1;
    const taskFs=Math.min(font(2.7),rowH*.58);
    const measured=data.rows.reduce((max,row)=>Math.max(max,taskIndent(row)+printTextWidth(row.name,taskFs,taskWeight(row))),0);
    // Keep at least 175 mm of the A3 viewBox for the diagram. Only excessive
    // lengths need horizontal compression after measuring all selected names.
    const cols=[10,clamp(measured+4+nameInkAllowance(taskFs),20,145),28,41,13];
    const colX=cols.map((_,i)=>m+cols.slice(0,i).reduce((a,b)=>a+b,0));
    const leftW=cols.reduce((a,b)=>a+b),chartX=m+leftW,chartW=W-2*m-leftW;
    return {W,H,m,headerH,calendarH,calendarY,leftW,chartX,chartW,legendRows,legendH,legendTitleH,legendRowH,legendFs,visibleRows,rowH,taskFs,bodyY,bodyH,bottomCalendarY,legendY,cols,colX};
  }

  function renderSvg(data,logoDataUrl=""){
    const branding=printBranding(data);logoDataUrl=safeRasterData(logoDataUrl);
    const {readable,scale:fontScale,font}=printTypography(data);
    const {W,H,m,headerH,calendarH,calendarY,leftW,chartX,chartW,legendRows,legendH,legendTitleH,legendRowH,legendFs,visibleRows,rowH,taskFs,bodyY,bodyH,bottomCalendarY,legendY,cols,colX}=pageLayout(data);
    const rowStroke=Math.min(.1,rowH*.05);
    let out=CWSL.html`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="420mm" height="297mm" viewBox="0 0 420 297" data-print-layout="single" data-chart-x="${chartX}" data-chart-width="${chartW}" data-row-count="${data.rows.length}" data-range-start="${data.range.start}" data-range-end="${data.range.end}">${rect(m,m,W-2*m,H-2*m,"#fff","#000",.45)}`;
    out+=rect(m,m,82,headerH,"#fff","#000",.18);
    if(logoDataUrl){const href=esc(logoDataUrl);out+=`<image href="${href}" xlink:href="${href}" x="${m+6}" y="${m+3.2}" width="70" height="${branding.internal?17.5:14.5}" preserveAspectRatio="xMidYMid meet" aria-label="${esc(branding.name)}"/>`;}
    if(!logoDataUrl||!branding.internal)out+=text(m+41,m+(logoDataUrl?21:12),readable?fitPrintLabel(branding.name,78,font(logoDataUrl?2:2.6),800).value:shorten(branding.name,48),font(logoDataUrl?2:2.6),800);
    const versionLabel=data.revision?CWSL.text`Revisie ${data.revision.revNo||""}`:data.meta?.generatedFromPreview?CWSL.t("Voorbeeld · niet opgeslagen"):CWSL.t("Live");
    out+=text(W/2,m+7.5,readable?fitPrintLabel(projectTitle(data.project),244,font(3.3),900).value:shorten(projectTitle(data.project),80),font(3.3),900)+text(W/2,m+13,readable?fitPrintLabel(CWSL.text`Opdrachtg.: ${projectClient(data.project)}`,244,font(2.15),800).value:CWSL.text`Opdrachtg.: ${shorten(projectClient(data.project),55)}`,font(2.15),800)+text(W/2,m+18,CWSL.text`Bouwplanning ${nl(data.range.start)} t/m ${nl(data.range.end)} · ${versionLabel}`,font(1.65),700);
    if(data.pageCount>1)out+=text(W-m-3,m+22,CWSL.text`Blad ${data.pageNumber} / ${data.pageCount} · regels ${data.rowStart+1}–${data.rowStart+data.rows.length} van ${data.totalRows}`,font(1.4),700,"end");
    out+=rect(m,calendarY,leftW,calendarH)+calendarSvg(data,chartX,calendarY,chartW);cols.forEach((w,index)=>out+=rect(colX[index],calendarY,w,calendarH));
    if(data.meta?.printSelection){const selection=data.meta.printSelection;out+=text(m+leftW/2,calendarY+6,fitPrintLabel(selection.departmentLabel,leftW-4,font(2.5),800).value,font(2.5),800,"middle",`data-print-department="${esc(selection.department)}"`);if(selection.resource||selection.search)out+=text(m+leftW/2,calendarY+12,CWSL.t("Huidige resource- en zoekfilters"),font(2.5),600);}
    [CWSL.t("Regel"),CWSL.t("Naam"),CWSL.t("Bouwkundig"),CWSL.t("Resource"),CWSL.t("Dagen")].forEach((item,index)=>out+=compactCell(colX[index]+cols[index]/2,calendarY+calendarH-font(2.5),item,cols[index]-.8,font(1.5),900,'data-print-header="1"'));
    for(let index=0;index<visibleRows;index++){
      const row=data.rows[index],y=bodyY+index*rowH,fill=row&&isSummary(row)?"#eaf3ff":index%2?"#f4f8fc":"#fff";cols.forEach((w,col)=>out+=rect(colX[col],y,w,rowH,fill,"#555",rowStroke));
      if(row){
        const cellFs=Math.min(font(2.5),rowH*.55),indent=taskIndent(row);
        // Chrome may paint long left-aligned text up to 0.56 em beyond its
        // advance. Reserve room for that ink without reducing the print font.
        const cell=(kind,x,value,available,size,weight=700,anchor="start")=>{
          const attrs=`data-print-cell="${kind}" data-full-text="${esc(value)}" data-cell-width="${available}"`;
          if(anchor==="middle")return compactCell(x,y+rowH/2,value,available,size,weight,attrs);
          return text(x,y+rowH/2,fitPrintLabel(value,available,size,weight,.65).value,size,weight,anchor,attrs);
        };
        out+=cell("number",m+5,row.no,8,taskFs,900,"middle")+taskNameCell(colX[1]+2+indent,y+rowH/2,row.name,cols[1]-4-indent,taskFs,taskWeight(row))
          +cell("department",colX[2]+2,readable?row.dept:shorten(row.dept,23),24,cellFs)+cell("resource",colX[3]+2,readable?row.resource:shorten(row.resource,33),37,cellFs)+cell("duration",colX[4]+cols[4]/2,row.durationText,11,cellFs,700,"middle");
      }
    }
    const plot=timelineSvg(data,{chartX,chartW,bodyY,calendarY,rowH,visibleRows});
    out+=plot.svg;
    const hasToday=plot.hasToday;
    out+=rect(m,bottomCalendarY,leftW,calendarH)+calendarSvg(data,chartX,bottomCalendarY,chartW);
    out+=rect(m,legendY,W-2*m,legendH,"#fff","#000",.3)+text(m+3,legendY+legendTitleH/2,CWSL.t("Legenda"),Math.min(font(2.5),legendTitleH*.65),900,"start");
    if(hasToday)out+=text(W-m-3,legendY+legendTitleH/2,CWSL.t("Vandaag"),Math.min(font(2.5),legendTitleH*.65),900,"end",'fill="#176be8"');
    legendRows.forEach((row,index)=>{
      const x=m+3+(index%5)*81,y=legendY+legendTitleH+Math.floor(index/5)*legendRowH,swatchH=Math.min(2.3*fontScale,legendRowH*.6);
      const top=y+(legendRowH-swatchH)/2,step=10/row.colors.size;
      [...row.colors].forEach((color,i)=>{out+=rect(x+i*step,top,step,swatchH,color,"none",0);});
      out+=rect(x,top,10,swatchH,"none","#000",Math.min(.15,swatchH*.1))
        +text(x+12,y+legendRowH/2,fitPrintLabel(row.dept,65,legendFs,700).value,legendFs,700,"start",`data-print-legend="1" data-full-text="${esc(row.dept)}"`);
    });
    return `${out}</svg>`;
  }

  function printPages(data,options={}){
    // One physical page is the contract, including callers with old saved
    // layout/maxRows options. Never partition rows, dates or dependencies.
    const settings={paper:Object.hasOwn(PAPER_SIZE,options.paper)?options.paper:"A3",layout:"single",scale:PRINT_SCALES.includes(options.scale)?options.scale:"week"};
    const page={...data,printSettings:settings,pageNumber:1,pageCount:1,rowStart:0,totalRows:data.rows.length};
    page.range=includeDiagramLabels(page,pageLayout(page));
    return [page];
  }
  function buildHtml(data,logoDataUrl="",options={},page=printPages(data,options)[0]){
    const name=fileName(page),paper=page.printSettings.paper;
    const [width,height]=PAPER_SIZE[paper];
    return CWSL.html`<!doctype html><html lang="${CWSL.get()}"><head><meta charset="utf-8"><title>${esc(name)}</title><style>@page{size:${width}mm ${height}mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.gantt-print-page{width:${width}mm;height:${height}mm;overflow:hidden;break-inside:avoid;page-break-inside:avoid}.gantt-print-page svg{width:100%;height:100%;display:block}@media screen{body{background:#e8eef5}.gantt-print-page{background:white;margin:0 auto;max-width:100%;height:auto}.gantt-print-page svg{height:auto}}</style></head><body data-cws-print-kind="gantt" data-pages="1" data-dependency-register="0"><section class="gantt-print-page" data-page="1">${renderSvg(page,logoDataUrl)}</section></body></html>`;
  }

  function resetLegacyPagePreference(){
    try{
      const key=`cws.print.r07.${companyBranding().id||"local"}.gantt`,saved=JSON.parse(window.localStorage.getItem(key)||"null");
      if(saved&&saved.layout!=="single")window.localStorage.setItem(key,JSON.stringify({...saved,layout:"single"}));
    }catch(_){}
  }

  let pdfScripts;
  function loadPdfScript(name){
    return new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="/assets/revision-pdf/"+name;
      script.onload=resolve;
      script.onerror=()=>{script.remove();reject(new Error(CWSL.t("PDF laden mislukt.")));};
      document.head.append(script);
    });
  }
  function captureRevisionPrint(period){
    const snapshot=prepareModel({scope:"all"}),choices=printDepartmentChoices(snapshot);
    const data=selectPrintModel(snapshot,choices,{department:choices.current,scope:"current"});
    const count=daysBetween(period.start,period.end)+1;
    if(count<1||count>36600)throw new Error(CWSL.t("Kies een geldige afdrukperiode."));
    data.lockedPeriod=true; // Archived revisions use the explicitly chosen date interval.
    data.range={...period,days:Array.from({length:count},(_,index)=>addDays(period.start,index))};
    const parents=new Map(data.rows.map(row=>[row.id,row.parent])),keep=new Set();
    for(const row of data.rows){
      if(!row.start||!row.end||row.start>period.end||row.end<period.start)continue;
      let id=row.id;
      while(id&&!keep.has(id)){keep.add(id);id=parents.get(id);}
    }
    data.rows=data.rows.filter(row=>keep.has(row.id));
    data.dependencies=(data.dependencies||[]).filter(dep=>keep.has(dep.from)&&keep.has(dep.to));
    return data;
  }
  async function archiveRevisionPdf(data,sequence){
    const revision={revNo:"R"+String(sequence).padStart(2,"0")};
    const logo=await resolveLogoDataUrl(data);
    pdfScripts||=(window.jspdf?Promise.resolve():loadPdfScript("jspdf.umd.min.js"))
      .then(()=>window.jspdf.jsPDF.API.svg?undefined:loadPdfScript("svg2pdf.umd.min.js"))
      .catch(error=>{pdfScripts=null;throw error;});
    await pdfScripts;
    const source=buildHtml({...data,revision},logo,{paper:"A3",scale:data.meta.zoom});
    const svg=new DOMParser().parseFromString(source,"text/html").querySelector("svg");
    // PDF standard fonts use Helvetica for the screen's Arial/Helvetica stack.
    for(const text of svg.querySelectorAll("text")){
      text.setAttribute("font-family","Helvetica");
      text.setAttribute("font-weight",Number(text.getAttribute("font-weight"))>=600?"bold":"normal");
    }
    const host=document.createElement("div");
    host.setAttribute("aria-hidden","true");host.style.cssText="position:fixed;left:-20000px;top:0;pointer-events:none";
    host.append(document.importNode(svg,true));document.body.append(host);
    try{
      const pdf=new window.jspdf.jsPDF({unit:"mm",format:"a3",orientation:"landscape",compress:true,putOnlyUsedFonts:true});
      const name=fileName(data).slice(0,195)+".pdf";
      pdf.setProperties({title:name,subject:revision.revNo,creator:"CWS Planning"});
      await pdf.svg(host.firstElementChild,{x:0,y:0,width:420,height:297});
      return {sequence,name,base64:pdf.output("datauristring").split(",")[1]};
    }finally{host.remove();}
  }
  async function showPrintPreview(source){
    const helper=deliveryPage?{openPrintPreview:window.CWS_PrintWorkflow?.open}:window.CWS_UI||window.UI;
    if(!helper?.openPrintPreview)throw new Error(CWSL.t("Afdrukvoorbeeld is nog niet beschikbaar. Vernieuw de pagina en probeer opnieuw."));
    const menu=document.getElementById("ganttContextMenu");menu?.classList?.remove("show");menu?.setAttribute?.("aria-hidden","true");
    const snapshot=source?.rows&&source?.range?source:prepareModel({scope:"all"}),choices=printDepartmentChoices(snapshot),version=snapshot.revision?CWSL.text`Revisie ${snapshot.revision.revNo||""}`:snapshot.meta?.generatedFromPreview?CWSL.t("Voorbeeld · nog niet opgeslagen"):CWSL.t("Live planning");
    const scale=PRINT_SCALES.includes(snapshot.meta?.zoom)?snapshot.meta.zoom:"week";
    const describe=data=>CWSL.text`${projectTitle(data.project)} · ${version} · ${data.meta.printSelection.departmentLabel} · ${data.meta.printSelection.scope==="all"?CWSL.t("Alle projectregels"):CWSL.t("Huidige resource- en zoekfilters")}. Eén pagina met een week ruimte aan beide kanten van de balken en teksten.`;
    const defaults={scope:"current",department:choices.current,paper:"A3",layout:"single",scale};
    resetLegacyPagePreference();
    return helper.openPrintPreview({
      key:"gantt",title:CWSL.t("Gantt · afdrukken"),description:describe(selectPrintModel(snapshot,choices,defaults)),outputId:"cwsGanttPrintFrame",
      defaults,
      fields:[
        {key:"department",label:CWSL.t("Afdeling"),persist:false,options:choices.options,help:CWSL.t("Kies alle afdelingen of de taken van één afdeling. Bijbehorende fasen blijven zichtbaar.")},
        {key:"scope",label:CWSL.t("Projectregels"),persist:false,options:[{value:"current",label:CWSL.t("Huidige resource- en zoekfilters")},{value:"all",label:CWSL.t("Alle projectregels")}],help:CWSL.t("De afdelingskeuze blijft bij beide opties gelden.")},
        {key:"paper",label:CWSL.t("Papier · liggend"),options:["A4","A3","A2","A1","A0"].map(value=>({value,label:value})),help:CWSL.t("Vaste regelhoogte van 8 mm. Alleen bij ruimtegebrek verkleinen om op één pagina te passen. Groter papier geeft meer ruimte.")},
        {key:"layout",label:CWSL.t("Verdeling"),persist:false,options:[{value:"single",label:CWSL.t("Altijd één pagina")}],help:CWSL.t("De tijdlijn laat vóór de eerste en na de laatste balk of tekst een week vrij.")},
        {key:"scale",label:CWSL.t("Tijdschaal"),options:[{value:"day",label:CWSL.t("Dag")},{value:"week",label:CWSL.t("Week")},{value:"month",label:CWSL.t("Maand")}]}
      ],
      render:async options=>{
        const data=printPages(selectPrintModel(snapshot,choices,options),options)[0];
        if(!data.rows.some(row=>!isSummary(row)))throw new Error(CWSL.t("Geen taken binnen deze afdeling en filters. Kies een andere afdeling of alle projectregels."));
        const logo=await resolveLogoDataUrl(data),html=buildHtml(data,logo,options,data);
        window.__CWS_BWS_PRINT_LAST_HTML__=html;window.__CWS_BWS_PRINT_LAST_MODEL__=data;window.__CWS_BWS_PRINT_LAST_FILENAME__=fileName(data);
        return {html,description:describe(data),summary:CWSL.text`${data.rows.length} regels · 1 planningsblad · ${options.paper} liggend · ${nl(data.range.start)} t/m ${nl(data.range.end)} · ${data.meta.printSelection.departmentLabel}`};
      }
    });
  }

  // Keep the historical API name, but every active entry first opens the same
  // settings/preview dialog. Only its confirmation may call native printing.
  async function printCurrentProject(){return showPrintPreview();}

  window.CWS_GanttSheet=Object.freeze({
    // The scrollable delivery reader keeps its existing navigation buffer.
    prepareDelivery:src=>prepareSourceModel(src,"",14),
    departmentChoices:printDepartmentChoices,
    select:(snapshot,choices,options)=>selectPrintModel(snapshot,choices,options,14),
    readTimeline, showPrintPreview, safeRasterData
  });

  function install(){
    if(!isGanttDocument())return false;
    if(document.__CWS_GANTT_A3===MARKER)return true;
    document.__CWS_GANTT_A3=MARKER;
    document.addEventListener("click",event=>{
      if(!isGanttPrintButton(event.target,document))return;
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();void showPrintPreview().catch(error=>(window.CWS_UI||window.UI)?.toast?.(error.message));
    },true);
    window.CWS_BWS_A3_PRINT={marker:MARKER,version:VERSION,printCurrentProject,showPrintPreview,captureRevisionPrint,archiveRevisionPdf,buildPrintModel:prepareModel,buildPrintHtml:(data,options)=>buildHtml(data,cachedLogoFor(data),options),printPages,resolveLogoDataUrl,isGanttDocument};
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
