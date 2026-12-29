var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};

const UI = (() => {
  const uiScriptUrl = typeof document !== 'undefined' ? document.currentScript?.src : '';
  // The host dialog makes both the navigation and the editor inert. Direct
  // layer URLs have no shell, so load the same component on first use.
  async function confirmDelete(options) {
    if (!window.parent.CWSDelete) {
      if (window.parent !== window) return false;
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = '/css/delete-dialog.css?v=20261221';
      document.head.append(link);
      await import('/js/core/delete-dialog.js?v=20261221');
    }
    return window.parent.CWSDelete.ask({...options, owner:window});
  }
  const toastEl = () => document.getElementById("toast");
  let tmr = null;
  const toast = (msg) => {
    const el = toastEl();
    if (!el) { try{ if(window.parent!==window) window.parent.UI?.toast?.(msg); }catch(_){} return; }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(tmr);
    tmr = setTimeout(()=>el.classList.remove("show"), 1600);
  };

  const projectStatusModel=()=>{try{return window.CWS?.projectStatus||window.CWS_ProjectStatusModel||window.parent?.CWS?.projectStatus;}catch(_){return null;}};
  const statusToColor = (status) => {
    const color=projectStatusModel()?.colors?.[status];
    if(color)return color.dot;
    switch(status){
      case "In te plannen": return "var(--st-teplannen)";
      case "Te plannen": return "var(--st-teplannen)";
      case "Ingepland": return "var(--st-ingepland)";
      case "In uitvoering": return "var(--st-uitvoering)";
      case "Gereed": return "var(--st-gereed)";
      default: return "#64748b";
    }
  };

  const statusBadge = (status) => {
    const span = document.createElement("span");
    span.className = "badge";
    const palette=projectStatusModel()?.colors?.[status];
    span.style.background = palette?.background || statusToColor(status);
    if(palette)span.style.color=palette.text;
    span.textContent = ['In te plannen','Te plannen','Ingepland','In uitvoering','Gereed'].includes(status)?CWSL.t(status):status;
    return span;
  };

  const weekKey = (wk) => `${wk.year}-W${String(wk.week).padStart(2,"0")}`;

  const downloadText = (filename, text, mime="text/plain;charset=utf-8") => {
    const blob = new Blob([text], {type: mime});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 500);
  };

  const neutralizeSpreadsheetFormula = (value) => {
    // Calculated numbers are safe. Keep all user-entered strings protected.
    if (Number.isFinite(value)) return String(value);
    const text = value == null ? "" : String(value);
    return /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  };

  const downloadCSV = (filename, rows) => {
    const esc = (value) => {
      const text = neutralizeSpreadsheetFormula(value);
      if (/[",\n]/.test(text)) return '"' + text.replace(/"/g,'""') + '"';
      return text;
    };
    const csv = rows.map(row => row.map(esc).join(",")).join("\n");
    downloadText(filename, csv, "text/csv;charset=utf-8");
  };

  const companyPrintInfo = () => {
    const root = window.parent?.CWS || window.CWS || {};
    const owner = window.CWSCompany || window.parent?.CWSCompany;
    const st = root.getState?.() || {};
    const companyName = owner?.companyName?.() || root.getCompanyName?.() || (Array.isArray(st.settings?.tables?.company) && st.settings.tables.company[0]?.name) || st.company?.name || "CWS Planning";
    const candidate = typeof owner?.logoUrl === "function" ? owner.logoUrl() : root.getCompanyLogo?.();
    const logo = typeof candidate === "string" && candidate.length <= 4 * Math.ceil(2 * 1024 * 1024 / 3) + 64 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(candidate) ? candidate : "";
    const companyId = owner?.get?.()?.companyId;
    const resolveLogo = companyId && typeof owner?.resolveLogoDataUrl === "function" ? () => owner.resolveLogoDataUrl(companyId) : null;
    return { companyName, logo, resolveLogo };
  };

  // Chromium uses the outer tab title for "Save as PDF", even for a nested report.
  // Change only same-origin titles and leave a newer page's title untouched.
  let finishPrint;
  function printFrame(frame) {
    finishPrint?.();
    const win=frame.contentWindow, doc=frame.contentDocument;
    const filename=(doc.title || frame.title || CWSL.t("Afdruk"))
      .replace(/\.pdf$/i,"").replace(/[<>:"/\\|?*\x00-\x1f]+/g,"-").trim().replace(/[. ]+$/,"");
    const previous=[];
    for (let cursor=win;cursor;cursor=cursor.parent) {
      try {
        const current=cursor.document;
        previous.push([current,current.title]);
        current.title=filename;
      } catch { break; }
      if(cursor===cursor.parent)break;
    }
    const restore=()=>{
      clearTimeout(timer);
      win.removeEventListener("afterprint",restore);
      window.removeEventListener("pagehide",restore);
      for(const [target,oldTitle] of previous) if(target.title===filename)target.title=oldTitle;
      finishPrint=null;
    };
    const timer=setTimeout(restore,300000);
    finishPrint=restore;
    win.addEventListener("afterprint",restore,{once:true});
    window.addEventListener("pagehide",restore,{once:true});
    try { win.focus(); win.print(); } catch(error) { restore(); throw error; }
  }

  let printWorkflowLoading;
  const openPrintPreview = async config => {
    let companyId = "local";
    try {companyId = String((window.CWSCompany || window.parent?.CWSCompany)?.get?.()?.companyId || "local");} catch (_) {}
    if (!window.CWS_PrintWorkflow) {
      printWorkflowLoading ||= new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = new URL("print-workflow.js?v=20261214-planbord", uiScriptUrl || new URL("/js/core/ui.js", location.origin)).href;
        script.onload = resolve;
        script.onerror = () => {printWorkflowLoading = null; reject(new Error(CWSL.t("Afdrukmodule kon niet laden. Probeer opnieuw.")));};
        document.head.appendChild(script);
      });
      await printWorkflowLoading;
    }
    return window.CWS_PrintWorkflow.open({...config, companyId});
  };

  const printA3 = (title, subtitle, html, options = {}) => {
    const branding = companyPrintInfo(), companyName = branding.companyName;
    let logo = branding.logo, logoLoading;
    const extraCss = options.extraCss || "";
    const printDate = new Date().toLocaleString(CWSL.locale());
    const defaultPaper = String(options.paper || "A3 landscape").split(" ");
    const contentFor = chosen => {
      const value = options.renderContent?.({...chosen});
      return typeof value === "string" ? {html:value} : {html, ...(value || {})};
    };
    const buildDocument = (chosen, content=contentFor(chosen)) => {
      const logoHtml = logo ? `<img class="print-logo" src="${escapeHtml(logo)}" alt="Bedrijfslogo">` : `<img class="print-product-mark" src="/assets/website/cws-logo.svg" alt="CWS Planning">`;
      const contentTitle=String(content.title ?? title),contentSubtitle=String(content.subtitle ?? subtitle ?? "");
      const datePart=new Date().toLocaleDateString(CWSL.locale(),{day:"2-digit",month:"2-digit",year:"numeric"});
      const filename=contentTitle+" – "+datePart;
      // Use CSS code points, even for punctuation supplied by the tenant.
      const footer=Array.from([companyName,contentTitle,datePart].filter(Boolean).join(" · ").slice(0,100),c=>"\\"+c.codePointAt(0).toString(16)+" ").join("");
      const printScale={"80":.8,"100":1,"120":1.2}[chosen.reportScale]||1;
      const paper = `${chosen.paper} ${chosen.orientation}`;
      const pageSize=({"A0 landscape":"1189mm 841mm","A0 portrait":"841mm 1189mm","A1 landscape":"841mm 594mm","A1 portrait":"594mm 841mm","A2 landscape":"594mm 420mm","A2 portrait":"420mm 594mm"})[paper]||paper;
      return CWSL.html`<!doctype html><html lang="${CWSL.get()}"><head><meta charset="utf-8"/>
      <title>${escapeHtml(filename)}</title>
      <style>
        @font-face{font-family:"Open Sans";src:url("/assets/fonts/open-sans-regular.woff2");font-weight:400}
        @font-face{font-family:"Open Sans";src:url("/assets/fonts/open-sans-bold.woff2");font-weight:700}
        @page { size: ${pageSize}; margin: 12mm; font:8pt "Open Sans",Arial,sans-serif; color:#405f80;
          @bottom-left { content:"${footer}"; }
          @bottom-right { content:counter(page) " / " counter(pages); }
        }
        *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
        html,body{ width:100%; min-height:100%; }
        body{ font-family: "Open Sans",Arial,sans-serif; color:#142b44; margin:0; background:#fff; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
        .hdr{ display:flex; justify-content:space-between; align-items:flex-start; gap:18px; border-bottom:1px solid #cbd5e1; padding-bottom:10px; margin-bottom:12px;}
        .hdr h1{ margin:0; font-size:20px; line-height:1.15;}
        .hdr .sub{ font-size:11px; color:#475569; margin-top:3px;}
        .hdr .logo-wrap{min-width:150px;text-align:right;}
        .print-logo{max-width:170px;max-height:64px;object-fit:contain;}
        .print-product-mark{height:44px;width:44px;object-fit:contain;}
        table{ width:100%; border-collapse:collapse; font-size:${10.5*printScale}px; page-break-inside:auto;}
        tr{ page-break-inside:avoid; page-break-after:auto;}
        th,td{ border:1px solid #dbe3ef; padding:5px 7px; text-align:left; vertical-align:top;}
        th{ background:white; font-weight:700; color:#174e83;border-bottom:1.5px solid #176be8;}
        thead{display:table-header-group}tfoot{display:table-footer-group}th,td{overflow-wrap:anywhere}
        .print-meta{font-size:10px;color:#64748b;margin-top:5px;}
        .status-badge,.health-badge,.task-state{display:inline-flex;align-items:center;justify-content:center;padding:4px 8px;border-radius:999px;border:1px solid #dbe3ef;font-weight:800;font-size:10px;}
        .status-badge.gereed,.task-state.gereed{background:#dcfce7;border-color:#86efac;color:#166534;}
        .status-badge.vertraagd,.task-state.vertraagd{background:white;border:2px dashed #176be8;color:#142b44;}
        .status-badge.uitvoering,.task-state.lopend{background:#eff6ff;border-color:#bfdbfe;color:#1d4ed8;}
        .status-badge.aandacht,.health-badge.att-orange{background:white;border-color:#176be8;color:#174e83;}
        .status-badge.niet,.task-state.nvt,.health-badge.att-gray{background:#f8fafc;border-color:#e2e8f0;color:#475569;}
        .health-badge.att-green{background:#dcfce7;border-color:#86efac;color:#166534;}
        .health-badge.att-red{background:white;border:2px dashed #176be8;color:#142b44;}
        .progress{width:120px;height:10px;background:#e5e7eb;border-radius:999px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(15,23,42,.06);}
        .progress i{display:block;height:100%;background:#2f6fbd;border-radius:999px;}
        .smallmuted{color:#64748b;font-size:10px;}
        .print-summary{margin:0 0 12px;padding:8px 10px;background:#f1f5f9;font-weight:700;break-inside:avoid}
        ${extraCss}
      </style></head><body>
      <div class="hdr"><div><h1>${escapeHtml(contentTitle)}</h1><div class="sub"><b>${escapeHtml(companyName)}</b>${contentSubtitle ? ` · ${escapeHtml(contentSubtitle)}` : ""}</div><div class="print-meta">Afdruk: ${escapeHtml(printDate)}</div></div><div class="logo-wrap">${logoHtml}</div></div>
      ${content.summary ? CWSL.html`<p class="print-summary">${escapeHtml(content.summary)}</p>` : ""}${content.html}
    </body></html>`;
    };
    const defaults = {paper:defaultPaper[0], orientation:defaultPaper[1] || "landscape", ...(options.defaults || {})};
    if (options.returnHtml) return buildDocument(defaults);
    return openPrintPreview({
      key:options.key || document.body.dataset.module || location.pathname,
      title:CWSL.text`${title} · afdrukken`, description:subtitle || CWSL.t("Volledige lijst met de huidige filters."), defaults,
      fields:[
        {key:"paper",label:CWSL.t("Papierformaat"),options:["A4","A3","A2","A1","A0"].map(value=>({value,label:value}))},
        {key:"orientation",label:CWSL.t("Richting"),options:[{value:"landscape",label:CWSL.t("Liggend")},{value:"portrait",label:CWSL.t("Staand")}]},
        ...(options.fields || [])
      ],
      render:chosen=>{
        const render=()=>{const content=contentFor(chosen),html=buildDocument(chosen,content);return options.renderContent?{html,summary:content.summary,description:content.description}:html;};
        if(!branding.resolveLogo)return render();
        logoLoading ||= branding.resolveLogo().catch(error=>{logoLoading=null;throw error;});
        return logoLoading.then(value=>{logo=value;return render();});
      }
    }).catch(error=>toast(error.message));
  };

  // Rows are captured before opening. Department/selection controls only narrow
  // the caller's current accessible dataset; they never read a newer app state.
  const printTable = ({title,reportTitle,subtitle="",columns,rows,selectedIds=[],departments=[],departmentLabel=CWSL.t("Afdeling binnen huidige selectie"),departmentHelp="",paper="A3 landscape",key,defaults={},fields=[],validate,filterRow,selectColumns,renderRows,summary,description,extraCss=""}) => {
    const frozenRows=structuredClone(rows || []),frozenColumns=structuredClone(columns || []),selected=new Set(selectedIds.map(String));
    const selectedCount=frozenRows.filter(row=>selected.has(String(row.id))).length;
    const api=window.CWS||window.parent?.CWS,printState=api?.getState?.(),catalog=api?.departments?.list?.(printState)||departments;
    const labels=new Map(catalog.map(dept=>typeof dept==='string'?[dept,dept]:[String(dept.id),String(dept.name||dept.label||dept.id)]));
    const activeId=value=>String(api?.departments?.displayId?api.departments.displayId(value,printState):labels.has(String(value))?value:'');
    for(const row of frozenRows){row.departmentIds=[...new Set((row.departmentIds||[row.departmentId]).filter(Boolean).map(activeId).filter(Boolean))];if(Object.hasOwn(row.values||{},'department'))row.values.department=row.departmentIds.length?row.departmentIds.map(id=>labels.get(id)||CWSL.t('Zonder afdeling')).join(', '):CWSL.t('Zonder afdeling');}
    const deptIds=new Set(frozenRows.flatMap(row=>row.departmentIds));
    const deptOptions=[...deptIds].filter(Boolean).map(id=>({value:id,label:labels.get(id)||id})).sort((a,b)=>a.label.localeCompare(b.label,'nl'));
    if(deptOptions.length&&frozenRows.some(row=>!row.departmentIds.length)){deptOptions.push({value:'__unassigned__',label:CWSL.t('Zonder afdeling')});labels.set('__unassigned__',CWSL.t('Zonder afdeling'));}
    const contextFields=[
      ...(selectedCount?[{key:"selection",label:CWSL.t("Rijen"),persist:false,options:[{value:"current",label:CWSL.t("Alle rijen binnen huidige filters")},{value:"selected",label:CWSL.text`Geselecteerde rijen binnen filters (${selectedCount})`}]}]:[]),
      ...(deptOptions.length?[{key:"department",label:departmentLabel,help:departmentHelp,persist:false,options:[{value:"",label:CWSL.t("Alle afdelingen binnen selectie")},...deptOptions]}]:[]),
      ...fields.map(field=>({...field,persist:false}))
    ];
    return printA3(title,subtitle,"",{key,paper,extraCss,defaults:{selection:selectedCount?"selected":"current",department:"",...defaults},fields:contextFields,renderContent:chosen=>{
      validate?.(chosen);
      const visible=frozenRows.filter(row=>(chosen.selection!=="selected"||selected.has(String(row.id)))&&(!chosen.department||(chosen.department==='__unassigned__'?!row.departmentIds.length:row.departmentIds.includes(chosen.department)))&&(!filterRow||filterRow(row,chosen)));
      const shown=frozenColumns.filter(column=>(!column.departmentId||!chosen.department||String(column.departmentId)===chosen.department)&&(!selectColumns||selectColumns(column,chosen)));
      const html=renderRows?.(visible,chosen,shown)||CWSL.html('<table><thead><tr>')+shown.map(column=>CWSL.html('<th>')+escapeHtml(column.label)+'</th>').join('')+CWSL.html('</tr></thead><tbody>')+visible.map(row=>CWSL.html('<tr data-print-row="')+escapeHtml(row.id)+'">'+shown.map(column=>CWSL.html('<td>')+escapeHtml(row.values?.[column.key]??'')+'</td>').join('')+'</tr>').join('')+(visible.length?'':CWSL.html('<tr><td colspan="')+Math.max(1,shown.length)+'">'+escapeHtml(CWSL.t('Geen gegevens binnen deze selectie.'))+'</td></tr>')+'</tbody></table>';
      const departmentLabel=chosen.department?labels.get(chosen.department)||chosen.department:CWSL.t("Alle afdelingen binnen selectie");
      return {html,title:reportTitle?.(chosen) ?? title,subtitle:[subtitle,deptOptions.length?departmentLabel:""].filter(Boolean).join(' · '),summary:summary?summary(visible,chosen):`${visible.length} regels`,description:typeof description==='function'?description(chosen,visible):description||subtitle||CWSL.t("De huidige filters en kolommen blijven behouden.")};
    }});
  };

  const projectDepartmentIds = (state,projectId) => {
    const root=window.CWS||window.parent?.CWS,project=state.projects?.byId?.[projectId]||{},values=[];
    Object.entries(project.deptHours||{}).forEach(([dept,hours])=>{if(Number(hours)>0)values.push(dept);});
    (state.projects?.deptHours||[]).filter(row=>String(row.projectId||row.project)===String(projectId)&&Number(row.hours)>0).forEach(row=>values.push(row.deptId||row.dept||row.department));
    (state.ganttV2?.byProject?.[projectId]?.rows||[]).filter(row=>!/summary|phase|fase/i.test(row.type||'')).forEach(row=>values.push(row.department||row.departmentId||row.dept));
    (state.planningAssignments||[]).filter(row=>String(row.projectId)===String(projectId)).forEach(row=>values.push(row.departmentId||row.dept));
    const active=new Set((root?.departments?.list?.(state)||[]).map(dept=>String(dept.id||dept.name)));
    return [...new Set(values.filter(Boolean).map(value=>String(root?.departments?.displayId?root.departments.displayId(value,state):root?.departments?.resolve?.(value,state)||'')).filter(id=>id&&active.has(id)))];
  };

  // Cross-origin safe Apps Menu opener.
  // Layers are often embedded in iframes; direct parent access can throw SecurityError.
  const openAppsMenuSafe = () => {
    const w = window;
    try {
      if (w.parent && w.parent !== w && w.parent.AppsMenu && typeof w.parent.AppsMenu.show === "function") {
        w.parent.AppsMenu.show();
        return true;
      }
    } catch (e) {}
    try {
      if (w.top && w.top !== w && w.top.AppsMenu && typeof w.top.AppsMenu.show === "function") {
        w.top.AppsMenu.show();
        return true;
      }
    } catch (e) {}
    toast(CWSL.t("Apps Menu niet bereikbaar (embedded)."));
    return false;
  };

  // -----------------------------
  // Modal + Wizard helpers
  // -----------------------------
  const openModal = ({ title="", subtitle="", contentEl=null, actions=[], onClose=null } = {}) => {
    const previousFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'cws-modal-overlay';

    const modal = document.createElement('div');
    modal.className = 'cws-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('tabindex', '-1');

    const hdr = document.createElement('div');
    hdr.className = 'cws-modal-hdr';
    const h = document.createElement('div');
    h.innerHTML = CWSL.html`<div class="cws-modal-title">${escapeHtml(title)}</div>${subtitle ? CWSL.html`<div class="cws-modal-sub">${escapeHtml(subtitle)}</div>` : ''}`;
    const close = document.createElement('button');
    close.className = 'btn';
    close.textContent = '✕';
    close.title = CWSL.t('Sluiten');
    close.setAttribute('aria-label', CWSL.t('Sluiten'));
    hdr.appendChild(h);
    hdr.appendChild(close);

    const body = document.createElement('div');
    body.className = 'cws-modal-body';
    if (contentEl) body.appendChild(contentEl);

    const ftr = document.createElement('div');
    ftr.className = 'cws-modal-ftr';
    actions.forEach(a => {
      const b = document.createElement('button');
      b.className = a.className || (a.primary ? 'btn primary' : 'btn');
      b.textContent = a.label || CWSL.t('OK');
      b.addEventListener('click', async () => {
        try { if(a.onClick) await a.onClick({ close: api.close }); else api.close(); } catch (e) { console.error(e); toast(e.message || CWSL.t('Deze actie kon niet worden uitgevoerd.')); }
      });
      ftr.appendChild(b);
    });

    modal.appendChild(hdr);
    modal.appendChild(body);
    modal.appendChild(ftr);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    let closed = false;
    const onKey = (e) => {
      // Only the top dialog owns keyboard focus/Escape. Creating a record
      // inside a table must not close or trap focus in the underlying table.
      if (e.defaultPrevented || [...document.querySelectorAll('.cws-modal-overlay')].at(-1) !== overlay) return;
      if (e.key === 'Escape') api.close();
      if (e.key !== 'Tab') return;
      const focusable = Array.from(modal.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])'))
        .filter(el => !el.disabled && el.offsetParent !== null);
      if (!focusable.length) {
        e.preventDefault();
        modal.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const api = {
      close: () => {
        if (closed) return;
        closed = true;
        window.removeEventListener('keydown', onKey);
        try { onClose?.(); } catch (error) { console.error(error); }
        overlay.remove();
        if (previousFocus?.focus) requestAnimationFrame(() => previousFocus.focus());
      },
      overlay,
      modal,
      body
    };
    window.addEventListener('keydown', onKey);
    close.addEventListener('click', api.close);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) api.close(); });
    requestAnimationFrame(() => (modal.querySelector('button,input,select,textarea') || modal).focus());
    return api;
  };

  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // Selection belongs to the view, never to the saved planning state. Call
  // refresh after a filter/render, using stable record keys in data-cws-row-key.
  const tableSelections = new WeakMap();
  // Render only the viewport plus a small buffer. The caller retains the full
  // filtered order for selection, export and print. Ordinary tables opt out.
  function rowWindow({host, scroller, cards=false, refresh}) {
    const buffer=cards?4:8, fallback=cards?240:44, threshold=cards?32:80;
    let keys=[], make, frame=0, live=new Map(), first=-1, last=-1, pitch=fallback;
    let columns=1, gap=0, heights=new Map(), offsets=[], revision=0;
    const table=cards?null:host.closest('table');
    function spacer() {
      const row=document.createElement(cards?'div':'tr');
      row.setAttribute('aria-hidden','true');
      row.dataset.windowSpace='';
      if(cards) row.style.gridColumn='1/-1';
      else {
        const cell=row.insertCell();
        cell.style.cssText='padding:0!important;border:0!important;height:0!important;line-height:0';
      }
      return row;
    }
    const before=spacer(),after=spacer();
    function size(node,pixels) {
      if(!cards) node.cells[0].colSpan=table.tHead.rows[0].cells.length||1;
      node.style.height=Math.max(0,pixels-gap)+'px';
    }
    function layout() {
      const style=cards?getComputedStyle(host):null;
      columns=cards?Math.max(1,style.gridTemplateColumns.split(' ').length):1;
      gap=cards?parseFloat(style.rowGap)||0:0;
      offsets=[0];
      for(let i=0;i<keys.length;i+=columns) {
        offsets.push(offsets.at(-1)+(heights.get(i)??pitch));
      }
    }
    function lineAt(y) {
      let lo=0,hi=offsets.length-1;
      while(lo<hi){const mid=(lo+hi)>>1;if(offsets[mid+1]<=y)lo=mid+1;else hi=mid;}
      return Math.min(lo,offsets.length-2);
    }
    function draw(force=false, target=null) {
      if(!make)return;
      const virtual=keys.length>threshold;
      let start=0,end=keys.length;
      if(virtual) {
        const y=target===null?scroller.getBoundingClientRect().top-host.getBoundingClientRect().top:offsets[Math.floor(target/columns)];
        const a=lineAt(y),b=lineAt(y+scroller.clientHeight);
        if(!force && first<=Math.max(0,(a-2)*columns) && last>=Math.min(keys.length,(b+3)*columns))return;
        start=Math.max(0,(a-buffer)*columns);
        end=Math.min(keys.length,(b+buffer+1)*columns);
      }
      const next=new Map(), nodes=[], gen=revision;
      if(start){size(before,offsets[start/columns]);nodes.push(before);}
      for(let i=start;i<end;i++) {
        const key=keys[i],node=live.get(key)||make(key,i);
        if(cards){node.setAttribute('aria-posinset',String(i+1));node.setAttribute('aria-setsize',String(keys.length));}
        else node.setAttribute('aria-rowindex',String(i+2));
        nodes.push(node);next.set(key,node);
      }
      if(end<keys.length){size(after,offsets.at(-1)-offsets[end/columns]);nodes.push(after);}
      // Commit an editor before it leaves the buffer. Its blur may synchronously
      // start another render, in which case that newer view takes precedence.
      const focused=document.activeElement;
      if(host.contains(focused) && !nodes.some(n=>n.contains(focused))) {
        focused.blur();
        if(gen!==revision)return;
      }
      const keep=new Set(nodes);
      for(const node of [...host.children])if(!keep.has(node))node.remove();
      let cursor=host.firstElementChild;
      for(const node of nodes) {
        if(node===cursor)cursor=cursor.nextElementSibling;
        else host.insertBefore(node,cursor);
      }
      first=start;last=end;live=next;
      host.dataset.renderedCount=String(live.size);
      host.dataset.filteredCount=String(keys.length);
      table?.setAttribute('aria-rowcount',String(keys.length+1));
      refresh();
      if(!virtual)return;
      // Use measured row heights for wrapped labels, variable density and grids.
      const measured=[];
      for(let i=start;i<end;i+=columns) {
        const height=live.get(keys[i]).getBoundingClientRect().height;
        if(height>0){heights.set(i,height+gap);measured.push(height+gap);}
      }
      if(measured.length) {
        if(!start)pitch=measured.sort((a,b)=>a-b)[measured.length>>1];
        layout();
        if(start)size(before,offsets[start/columns]);
        if(end<keys.length)size(after,offsets.at(-1)-offsets[end/columns]);
      }
    }
    function scroll() {
      if(keys.length<=threshold||frame)return;
      frame=requestAnimationFrame(()=>{frame=0;draw();});
    }
    function keyboard(e) {
      if(keys.length<=threshold||!['Tab','ArrowUp','ArrowDown'].includes(e.key))return;
      if(e.key!=='Tab'&&!e.target.matches('.cws-row-selector'))return;
      const row=e.target.closest(cards?'[data-project-id]':'[data-cws-row-key]');
      if(!row)return;
      const i=keys.indexOf(cards?row.dataset.projectId:row.dataset.cwsRowKey);
      const next=i+(e.key==='ArrowUp'||(e.key==='Tab'&&e.shiftKey)?-1:1);
      if(next>=0&&next<keys.length&&(next<first||next>=last))draw(true,next);
    }
    const observer=new ResizeObserver(()=>{
      if(keys.length>threshold&&host.isConnected){heights.clear();layout();draw(true);}
    });
    observer.observe(scroller);
    scroller.addEventListener('scroll',scroll,{passive:true});
    host.addEventListener('keydown',keyboard,true);
    return {
      set(order,build,reuse=false) {
        revision++;
        const same=reuse&&order.length===keys.length&&order.every((key,i)=>keys[i]===key);
        keys=order;make=build;
        if(same){if(first>0&&scroller.scrollTop===0)draw(true);return;}
        if(!reuse)live.clear();
        heights.clear();layout();draw(true);
      },
      destroy(){
        cancelAnimationFrame(frame);observer.disconnect();
        scroller.removeEventListener('scroll',scroll);host.removeEventListener('keydown',keyboard,true);
        live.clear();keys=[];make=null;
      }
    };
  }

  const attachTableSelection = ({ table, toolbarHost=null, getAllKeys=null, getRowLabel=null, getFilteredKeys=null,
    getExportRows=null, filename='selectie.csv', onEdit=null, rowActions=null, editLabel='Rij bewerken', onDelete=null, deleteLabel='Alleen deze rij verwijderen…', onDeleteMany=null, outsideSelectionLabel=CWSL.t('buiten filter') } = {}) => {
    if (!table) return null;
    if (tableSelections.has(table)) return tableSelections.get(table);
    if (!document.querySelector('link[data-cws-table-interactions]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.dataset.cwsTableInteractions = '1';
      const sourceUrl = new URL(uiScriptUrl || 'js/core/ui.js', document.baseURI);
      const styleUrl = new URL('../../css/table-interactions.css', sourceUrl);
      styleUrl.search = sourceUrl.search;
      link.href = styleUrl.href;
      document.head.appendChild(link);
    }
    table.classList.add('cws-selectable-table');
    const selected = new Set();
    let anchor = null;
    let menu = null;
    let menuOrigin = null;
    let cardAnchor = null;
    const bar = document.createElement('div');
    bar.className = 'cws-table-selectionbar';
    bar.setAttribute('aria-label', CWSL.t('Rijselectie'));
    bar.innerHTML = CWSL.html`<span class="cws-selection-count" role="status" aria-live="polite" aria-atomic="true">0 geselecteerd</span>
      <button type="button" class="btn" data-selection-action="visible">Zichtbare selecteren</button>
      <button type="button" class="btn" data-selection-action="clear">Selectie wissen</button>
      ${getExportRows ? CWSL.html('<button type="button" class="btn" data-selection-action="copy">Selectie kopiëren</button><button type="button" class="btn" data-selection-action="export">Selectie exporteren</button>') : ''}
      ${onDeleteMany ? CWSL.html('<button type="button" class="btn r02-select-delete" data-selection-action="delete">Selectie verwijderen</button>') : ''}
      <span class="cws-selection-help">Vink rijen aan · Shift: bereik · Ctrl/Cmd: meerdere · ⋯: rijacties</span>`;
    if (toolbarHost) toolbarHost.appendChild(bar);
    else (table.closest('.table-wrap') || table).before(bar);
    const rows = () => Array.from(table.tBodies).flatMap(body => Array.from(body.rows)).filter(row => row.dataset.cwsRowKey != null && !row.hidden && row.style.display !== 'none');
    const keyOf = row => String(row.dataset.cwsRowKey);
    const filteredKeys = () => getFilteredKeys ? getFilteredKeys() : rows().map(keyOf);
    const keys = () => Array.from(selected);
    const labelOf = row => getRowLabel?.(keyOf(row), row) || row.dataset.cwsRowLabel || row.querySelector('td:not(.cws-selection-cell)')?.textContent?.trim() || 'rij';
    const rowByKey = key => rows().find(row => keyOf(row) === key);
    const isEditor = target => !!target.closest('input:not(.cws-row-selector),textarea,select,[contenteditable="true"],a,button:not(.cws-row-menu)');

    const update = () => {
      const shown = rows();
      const visibleKeys = new Set(getFilteredKeys ? filteredKeys() : shown.map(keyOf));
      const visibleSelected = keys().filter(key => visibleKeys.has(key)).length;
      shown.forEach(row => {
        const checked = selected.has(keyOf(row));
        row.classList.toggle('cws-row-selected', checked);
        row.setAttribute('aria-selected', String(checked));
        const checkbox = row.querySelector('.cws-row-selector');
        if (checkbox) checkbox.checked = checked;
      });
      const all = table.querySelector('.cws-select-visible');
      if (all) {
        all.checked = visibleKeys.size > 0 && visibleSelected === visibleKeys.size;
        all.indeterminate = visibleSelected > 0 && visibleSelected < visibleKeys.size;
        all.disabled = !visibleKeys.size;
        all.setAttribute('aria-label', all.checked ? CWSL.t('Zichtbare rijen deselecteren') : CWSL.t('Zichtbare rijen selecteren'));
      }
      const hidden = keys().filter(key => !visibleKeys.has(key)).length;
      bar.querySelector('.cws-selection-count').textContent = CWSL.text`${selected.size} geselecteerd${hidden ? ` · ${hidden} ${outsideSelectionLabel}` : ''}`;
      bar.classList.toggle('has-selection', selected.size > 0);
      bar.querySelectorAll('[data-selection-action]').forEach(button => {
        button.disabled = button.dataset.selectionAction === 'visible' ? !shown.length : !selected.size;
      });
    };
    const selectRange = (key, additive=false) => {
      const visible = filteredKeys();
      const start = visible.indexOf(anchor);
      const end = visible.indexOf(key);
      if (!additive) selected.clear();
      if (start < 0 || end < 0) { selected.add(key); anchor = key; }
      else visible.slice(Math.min(start, end), Math.max(start, end) + 1).forEach(id => selected.add(id));
    };
    const choose = (key, event, checkbox=false) => {
      if (event.shiftKey) selectRange(key, checkbox || event.ctrlKey || event.metaKey);
      else if (checkbox || event.ctrlKey || event.metaKey) {
        if (selected.has(key)) selected.delete(key); else selected.add(key);
        anchor = key;
      } else { selected.clear(); selected.add(key); anchor = key; }
      update();
    };
    const selectVisible = () => { filteredKeys().forEach(key => selected.add(key)); update(); };
    const clear = () => { selected.clear(); anchor = null; update(); };
    const focusRow = key => rowByKey(key)?.querySelector('.cws-row-selector')?.focus({ preventScroll: true });
    const closeMenu = (restoreFocus=false) => {
      if (!menu) return;
      menu.remove(); menu = null;
      document.removeEventListener('pointerdown', outsideMenu, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      if (restoreFocus && menuOrigin?.isConnected) menuOrigin.focus({ preventScroll: true });
      menuOrigin = null;
      cardAnchor = null;
    };
    const outsideMenu = event => { if (!menu?.contains(event.target)) closeMenu(); };
    const onScroll = event => {
      if (!menu) return;
      if (event.type === 'resize') { closeMenu(); return; }
      if (menu.contains(event.target)) return;
      // The final scroll notification from bringing a phone card into view
      // can arrive after contextmenu. Compare with the opening position, so
      // small successive user scrolls still accumulate and dismiss the menu.
      if (cardAnchor && menuOrigin?.isConnected && event.target === cardAnchor.panel) {
        const now = menuOrigin.getBoundingClientRect();
        if (Math.abs(now.top - cardAnchor.top) <= 6 && Math.abs(now.left - cardAnchor.left) <= 6) return;
      }
      closeMenu();
    };
    const exportSelection = () => { if (selected.size && getExportRows) downloadCSV(filename, getExportRows(keys())); };
    const copySelection = async () => {
      if (!selected.size || !getExportRows) return;
      const text = getExportRows(keys()).map(row => row.map(value => neutralizeSpreadsheetFormula(value).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
      try { await navigator.clipboard.writeText(text); toast(CWSL.t('Selectie gekopieerd')); }
      catch (_) {
        const field = document.createElement('textarea');
        field.className = 'input cws-selection-copy'; field.readOnly = true; field.value = text;
        field.setAttribute('aria-label', CWSL.t('Geselecteerde rijen om te kopiëren'));
        openModal({ title:CWSL.t('Selectie kopiëren'), subtitle:CWSL.t('Druk op Ctrl+C of Cmd+C om de geselecteerde rijen te kopiëren.'), contentEl:field,
          actions:[{ label:CWSL.t('Sluiten'), onClick:({close}) => close() }] });
        requestAnimationFrame(() => { field.focus(); field.select(); });
      }
    };
    const openMenu = (row, event, origin) => {
      closeMenu();
      const key = keyOf(row);
      // Committing a pending edit can rebuild every row. Keep the requested
      // record by key even if a filter or sort order changed during blur.
      if (table.contains(document.activeElement) && isEditor(document.activeElement)) {
        document.activeElement.blur();
        row = rowByKey(key);
        if (!row) return;
      }
      if (!selected.has(key)) { selected.clear(); selected.add(key); anchor = key; update(); }
      menuOrigin = origin?.isConnected ? origin : row.querySelector('.cws-row-menu');
      menu = document.createElement('div');
      menu.className = 'cws-table-contextmenu'; menu.setAttribute('role', 'menu');
      menu.setAttribute('aria-label', CWSL.text`Rijacties: ${labelOf(row)}`);
      const title = document.createElement('div'); title.className = 'cws-context-title';
      title.textContent = labelOf(row); menu.appendChild(title);
      const add = (label, action, danger=false) => {
        const button = document.createElement('button'); button.type = 'button'; button.setAttribute('role', 'menuitem');
        button.textContent = label;
        if (danger) button.className = 'cws-context-danger';
        button.addEventListener('click', () => { closeMenu(true); action(); }); menu.appendChild(button);
      };
      if (onEdit) add(editLabel, () => onEdit(key));
      for(const entry of rowActions?.(key)||[]) add(entry.label,entry.action);
      add(CWSL.t('Alleen deze rij selecteren'), () => { selected.clear(); selected.add(key); anchor = key; update(); });
      add(CWSL.t('Deze rij deselecteren'), () => { selected.delete(key); update(); });
      add(CWSL.t('Zichtbare rijen selecteren'), selectVisible);
      if (getExportRows) {
        add(`${CWSL.t('Selectie kopiëren')} (${selected.size})`, copySelection);
        add(`${CWSL.t('Selectie exporteren')} (${selected.size})`, exportSelection);
      }
      add(CWSL.t('Selectie wissen'), clear);
      if (onDelete) add(deleteLabel, () => onDelete(key), true);
      (table.closest('.cws-modal') || document.body).appendChild(menu);
      const bounds = (menuOrigin || row).getBoundingClientRect();
      const panel = menuOrigin?.closest('.mobile-project-card')?.closest('.projects-infinite-panel');
      cardAnchor = panel ? { panel, top: bounds.top, left: bounds.left } : null;
      const x = Number.isFinite(event?.clientX) ? event.clientX : bounds.left;
      const y = Number.isFinite(event?.clientY) ? event.clientY : bounds.bottom;
      const rect = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))}px`;
      menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))}px`;
      menu.addEventListener('keydown', event => {
        const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
        const index = items.indexOf(document.activeElement);
        if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape', 'Tab'].includes(event.key)) {
          event.preventDefault(); event.stopPropagation();
          if (event.key === 'Escape' || event.key === 'Tab') closeMenu(true);
          else items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        }
      });
      document.addEventListener('pointerdown', outsideMenu, true);
      document.addEventListener('scroll', onScroll, true);
      window.addEventListener('resize', onScroll);
      menu.querySelector('[role="menuitem"]')?.focus({ preventScroll:true });
    };
    const onClick = event => {
      if (event.target.closest('.cws-select-visible')) {
        filteredKeys().forEach(key => { if (event.target.checked) selected.add(key); else selected.delete(key); });
        update(); return;
      }
      const row = event.target.closest('tbody tr[data-cws-row-key]');
      if (!row || isEditor(event.target)) return;
      if (event.target.closest('.cws-row-menu')) { openMenu(row, null, event.target.closest('button')); return; }
      const checkbox = event.target.closest('.cws-row-selector');
      choose(keyOf(row), event, !!checkbox);
      if (!checkbox) focusRow(keyOf(row));
    };
    const onMenuMouseDown = event => {
      // Delay blur until we have the menu target, including on Windows where
      // contextmenu fires on mouseup. Keep ordinary left-click editing native.
      if ((event.button === 2 || event.target.closest('.cws-row-menu')) && event.target.closest('tbody tr[data-cws-row-key]')) event.preventDefault();
    };
    const onContextMenu = event => {
      const row = event.target.closest('tbody tr[data-cws-row-key]');
      if (!row) return;
      event.preventDefault(); event.stopPropagation(); openMenu(row, event);
    };
    const onKey = event => {
      const row = event.target.closest('tbody tr[data-cws-row-key]');
      if (!row) return;
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
        event.preventDefault(); event.stopPropagation(); openMenu(row, null, event.target); return;
      }
      if (isEditor(event.target) || event.target.closest('.cws-row-menu')) return;
      const key = keyOf(row);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') { event.preventDefault(); selectVisible(); return; }
      if (event.key === ' ' || event.key === 'Spacebar') { event.preventDefault(); choose(key, event, true); }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const shown = rows(); const next = shown[shown.indexOf(row) + (event.key === 'ArrowDown' ? 1 : -1)];
        if (next) { if (event.shiftKey) { if (!anchor) anchor = key; selectRange(keyOf(next), event.ctrlKey || event.metaKey); update(); } next.querySelector('.cws-row-selector')?.focus(); }
      }
    };
    const onBarClick = event => {
      const action = event.target.closest('[data-selection-action]')?.dataset.selectionAction;
      if (action === 'visible') selectVisible();
      if (action === 'clear') clear();
      if (action === 'export') exportSelection();
      if (action === 'copy') copySelection();
      if (action === 'delete' && onDeleteMany && selected.size) onDeleteMany(keys());
    };
    const refresh = () => {
      closeMenu();
      if (getAllKeys && (selected.size || anchor)) {
        const existing = new Set(getAllKeys().map(String));
        selected.forEach(key => { if (!existing.has(key)) selected.delete(key); });
        if (anchor && !existing.has(anchor)) anchor = null;
      }
      const header = table.tHead?.rows[0];
      if (header && !header.querySelector('.cws-selection-cell')) {
        const cell = document.createElement('th'); cell.className = 'cws-selection-cell'; cell.scope = 'col';
        cell.innerHTML = CWSL.html('<input type="checkbox" class="cws-select-visible" aria-label="Zichtbare rijen selecteren" title="Alleen zichtbare rijen selecteren/deselecteren">');
        header.prepend(cell);
      }
      rows().forEach(row => {
        if (!row.querySelector('.cws-selection-cell')) {
          const cell = document.createElement('td'); cell.className = 'cws-selection-cell';
          cell.innerHTML = CWSL.html('<span class="cws-selection-controls"><input type="checkbox" class="cws-row-selector"><button type="button" class="cws-row-menu" aria-haspopup="menu">⋯</button></span>');
          row.prepend(cell);
        }
        const label = labelOf(row);
        row.querySelector('.cws-row-selector').setAttribute('aria-label', CWSL.text`Selecteer ${label}`);
        row.querySelector('.cws-row-selector').setAttribute('aria-keyshortcuts', 'Shift+F10');
        const button = row.querySelector('.cws-row-menu');
        button.setAttribute('aria-label', CWSL.text`Rijacties ${label}`); button.title = CWSL.text`Rijacties ${label} (Shift+F10)`;
      });
      update();
    };
    table.addEventListener('click', onClick);
    table.addEventListener('mousedown', onMenuMouseDown);
    table.addEventListener('contextmenu', onContextMenu);
    table.addEventListener('keydown', onKey);
    bar.addEventListener('click', onBarClick);
    const openRowMenu = (key,event,origin) => {
      const card=origin?.closest?.('.mobile-project-card[data-cws-row-key]');
      const row = rowByKey(String(key)) || (card && keyOf(card)===String(key) ? card : null);
      if (row) openMenu(row,event,origin);
    };
    const api = { refresh, clear, selectVisible, openRowMenu, getSelectedKeys:keys, bar, destroy:() => {
      closeMenu(); table.removeEventListener('click', onClick); table.removeEventListener('contextmenu', onContextMenu);
      table.removeEventListener('mousedown', onMenuMouseDown);
      table.removeEventListener('keydown', onKey); bar.removeEventListener('click', onBarClick); bar.remove(); tableSelections.delete(table);
    } };
    tableSelections.set(table, api);
    refresh();
    return api;
  };

  // Column wizard (Planbord-style): show/hide, reorder, rename.
  // Column choices are personal view preferences, separate from shared planning.
  const tableColumnStorageKey = () => {
    const user = typeof CWS !== 'undefined' ? (CWS.getCurrentUser?.() || {}) : {};
    return 'cws.table-columns.v1:' + encodeURIComponent(window.parent.CWSCompany?.get()?.companyId || window.CWSCompany?.get()?.companyId || 'internal') + ':' + encodeURIComponent(String(user.email || user.id || 'local').toLowerCase());
  };
  const savedTableColumns = (tableKey, state) => {
    try {
      const saved = JSON.parse(localStorage.getItem(tableColumnStorageKey()) || '{}');
      if(Array.isArray(saved[tableKey])) return saved[tableKey];
    } catch(_) {}
    return state?.ui?.tableColumns?.[tableKey];
  };
  const getTableColumns = (tableKey, defaults = null) => {
    const state = typeof CWS !== 'undefined' && CWS.getState ? CWS.getState() : {};
    const saved = savedTableColumns(tableKey, state);
    return Array.isArray(saved) ? saved : defaults;
  };
  const persistTableColumns = (tableKey, columns) => {
    const update = ui => { ui.tableColumns = ui.tableColumns || {}; ui.tableColumns[tableKey] = columns; };
    if(typeof CWS !== 'undefined') {
      if(CWS.setUi) CWS.setUi(update);
      else CWS.setState(s => { s.ui = s.ui || {}; update(s.ui); return s; });
    }
    try {
      const storageKey = tableColumnStorageKey();
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
      localStorage.setItem(storageKey, JSON.stringify({...saved, [tableKey]: columns}));
    } catch(_) { toast(CWSL.t('Kolomkeuze geldt voor dit scherm; de browser kon de voorkeur niet bewaren.')); }
  };
  const openColumnWizard = ({ tableKey, columns, onApply }) => {
    const st = (typeof CWS !== 'undefined' && CWS.getState) ? CWS.getState() : {};
    const saved = savedTableColumns(tableKey, st);
    const defaultCols = (Array.isArray(columns) ? columns : []).map(c => ({...c}));
    const defaultByKey = new Map(defaultCols.map(c => [String(c.key), c]));
    const seen = new Set();
    const cols = [];
    if(saved && Array.isArray(saved)){
      saved.forEach(c => {
        const k = String(c.key);
        const base = defaultByKey.get(k) || {};
        cols.push({ ...base, ...c, locked: base.locked || c.locked });
        seen.add(k);
      });
    }
    defaultCols.forEach(c => { if(!seen.has(String(c.key))) cols.push({ ...c }); });

    const wrap = document.createElement('div');
    wrap.innerHTML = CWSL.html`
      <div class="smallmuted" style="margin-bottom:10px;">Kolommen verslepen, hernoemen en (de)selecteren. Wijzigingen worden opgeslagen.</div>
      <div class="cws-colwiz" id="colwiz"></div>
      <div class="smallmuted" style="margin-top:10px;">Tip: sleep via ☰ om volgorde te wijzigen.</div>
    `;
    const list = wrap.querySelector('#colwiz');

    const render = () => {
      list.innerHTML = '';
      cols.forEach((c, idx) => {
        const row = document.createElement('div');
        row.className = 'cws-colwiz-row';
        row.draggable = !c.locked;
        row.dataset.idx = String(idx);
        row.innerHTML = CWSL.html`
          <span class="cws-drag">☰</span>
          <label style="display:flex;align-items:center;gap:10px;flex:1;">
            <input type="checkbox" ${c.visible===false ? '' : 'checked'} />
            <span class="cws-colwiz-key">${escapeHtml(c.key||'')}</span>
            <input class="input" value="${escapeHtml(c.label||'')}" style="flex:1;" />
          </label>
          ${c.locked ? CWSL.html`<span class="pill">vast</span>` : CWSL.html`<button class="btn" data-act="del">Verwijder</button>`}
        `;
        const cb = row.querySelector('input[type=checkbox]');
        const inp = row.querySelector('input.input');
        cb.addEventListener('change', () => { c.visible = cb.checked; });
        inp.addEventListener('input', () => { c.label = inp.value; });
        const del = row.querySelector('[data-act=del]');
        if (del) del.addEventListener('click', () => {
          cols.splice(idx,1);
          render();
        });

        // dnd reorder
        row.addEventListener('dragstart', (e) => {
          if(c.locked){ e.preventDefault(); return; }
          e.dataTransfer.setData('text/plain', row.dataset.idx);
          e.dataTransfer.effectAllowed = 'move';
        });
        row.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect='move'; });
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          const from = parseInt(e.dataTransfer.getData('text/plain'),10);
          const to = parseInt(row.dataset.idx,10);
          if (!Number.isFinite(from)||!Number.isFinite(to)||from===to) return;
          const [it] = cols.splice(from,1);
          cols.splice(to,0,it);
          render();
        });
        list.appendChild(row);
      });
    };
    render();

    const api = openModal({
      title: CWSL.t('Kolommen beheren'),
      subtitle: tableKey,
      contentEl: wrap,
      actions: [
        { label: CWSL.t('Annuleren'), className: 'btn', onClick: ({close}) => close() },
        { label: CWSL.t('Toepassen'), className: 'btn primary', onClick: ({close}) => {
            try{
              persistTableColumns(tableKey, cols);
            }catch(e){}
            try{ onApply && onApply(cols); }catch(e){ console.error(e); }
            close();
        }}
      ]
    });
    return api;
  };

  const colorPalette = Object.freeze(Object.entries((typeof CWS!=="undefined"&&CWS.colors?.map)||{
    c1:"#2f6fbd",c2:"#16a34a",c3:"#f59e0b",c4:"#dc2626",c5:"#8b5cf6",c6:"#14b8a6",c7:"#f97316",c8:"#22c55e",c9:"#1e3a8a",c10:"#38bdf8",c11:"#06b6d4",c12:"#ec4899",c13:"#db2777",c14:"#4f46e5",c15:"#92400e",c16:"#84cc16",c17:"#166534",c18:"#991b1b",c19:"#6b7280",c20:"#111827"
  }).map(([value,color],index)=>Object.freeze({value,color,label:CWSL.t((typeof CWS!=="undefined"&&CWS.colors?.names?.[value])||["Blauw","Groen","Geel","Rood","Paars","Turquoise","Oranje","Lime","Donkerblauw","Hemelsblauw","Cyaan","Roze","Magenta","Indigo","Bruin","Olijf","Donkergroen","Donkerrood","Grijs","Zwart"][index]||value)})));
  function enhanceColorSelect(select,{palette=colorPalette}={}){
    if(!select||select.dataset.colorEnhanced==="true")return select?.__colorPicker;
    select.dataset.colorEnhanced="true";
    const wrapper=document.createElement("span"),trigger=document.createElement("button");
    wrapper.className="cws-color-picker";Object.assign(wrapper.style,{display:"inline-flex",position:"relative",minWidth:"0",maxWidth:"100%",width:"100%",boxSizing:"border-box"});
    select.parentNode.insertBefore(wrapper,select);wrapper.append(select,trigger);
    Object.assign(select.style,{position:"absolute",width:"1px",height:"1px",opacity:"0",pointerEvents:"none"});select.tabIndex=-1;select.setAttribute("aria-hidden","true");
    trigger.type="button";trigger.className="btn cws-color-trigger";trigger.setAttribute("aria-haspopup","listbox");trigger.setAttribute("aria-expanded","false");
    const label=select.getAttribute("aria-label")||CWSL.t("Kleur kiezen");trigger.setAttribute("aria-label",label);
    Object.assign(trigger.style,{width:"100%",minWidth:"0",maxWidth:"100%",boxSizing:"border-box",overflow:"hidden",display:"flex",alignItems:"center",gap:"8px",minHeight:"32px",padding:"5px 8px",textAlign:"left",background:"#fff"});
    let menu=null;
    const entryFor=(value,text)=>{
      const known=palette.find(item=>String(item.value)===value)||palette.find(item=>String(item.color).toLowerCase()===value.toLowerCase());
      return known?{...known,value}:{value,label:text||CWSL.text`Eigen kleur (${value})`,color:/^#[0-9a-f]{3,8}$/i.test(value)?value:"#64748b"};
    };
    function content(button,entry){
      button.replaceChildren();const swatch=document.createElement("span"),name=document.createElement("span");swatch.className="cws-color-swatch";swatch.setAttribute("aria-hidden","true");Object.assign(swatch.style,{display:"inline-block",width:"22px",height:"18px",flex:"0 0 22px",border:"1px solid rgba(15,23,42,.25)",borderRadius:"4px",backgroundColor:entry.color});
      name.className="cws-color-label";name.textContent=entry.label;
      Object.assign(name.style,{minWidth:"0",flex:"1 1 auto",...(button===trigger?{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}:{whiteSpace:"normal",overflowWrap:"anywhere"})});
      button.title=entry.label;button.append(swatch,name);
    }
    function refresh(){const option=select.options[select.selectedIndex];content(trigger,entryFor(select.value,option?.textContent));trigger.disabled=select.disabled;}
    const outside=event=>{if(!wrapper.contains(event.target)&&!menu?.contains(event.target))close(false);};
    function close(focus=true){if(!menu)return;menu.remove();menu=null;trigger.setAttribute("aria-expanded","false");document.removeEventListener("pointerdown",outside,true);window.removeEventListener("resize",resize);if(focus&&trigger.isConnected)trigger.focus();}
    const resize=()=>close(false);
    function open(){
      if(trigger.disabled)return;if(menu)return close();
      menu=document.createElement("div");menu.className="cws-color-menu";menu.setAttribute("role","listbox");menu.setAttribute("aria-label",label);
      const rect=trigger.getBoundingClientRect();Object.assign(menu.style,{position:"fixed",left:Math.max(8,Math.min(rect.left,window.innerWidth-252))+"px",top:Math.min(rect.bottom+4,Math.max(8,window.innerHeight-340))+"px",width:Math.max(220,Math.min(300,rect.width))+"px",maxHeight:"320px",overflowY:"auto",zIndex:"100000",padding:"6px",border:"1px solid #cbd5e1",borderRadius:"10px",boxShadow:"0 12px 30px #0f172a30",background:"#fff",display:"grid",gap:"2px"});
      for(const option of select.options){
        const button=document.createElement("button");button.type="button";button.setAttribute("role","option");button.setAttribute("aria-selected",String(option.value===select.value));button.dataset.value=option.value;button.disabled=option.disabled;Object.assign(button.style,{display:"flex",alignItems:"center",gap:"9px",minHeight:"32px",padding:"6px 8px",border:"0",borderRadius:"6px",background:option.value===select.value?"#e5efff":"#fff",textAlign:"left",color:"#0f172a",font:"inherit",cursor:"pointer"});content(button,entryFor(option.value,option.textContent));
        button.onclick=()=>{select.value=option.value;close();refresh();select.dispatchEvent(new Event("change",{bubbles:true}));};menu.append(button);
      }
      menu.onkeydown=event=>{const choices=[...menu.querySelectorAll('button:not(:disabled)')],index=choices.indexOf(document.activeElement);if(event.key==="Escape"){event.preventDefault();event.stopPropagation();close();}else if(["ArrowDown","ArrowUp","Home","End"].includes(event.key)){event.preventDefault();const next=event.key==="Home"?0:event.key==="End"?choices.length-1:(index+(event.key==="ArrowDown"?1:-1)+choices.length)%choices.length;choices[next]?.focus();}else if(event.key==="Tab")close(false);};
      document.body.append(menu);trigger.setAttribute("aria-expanded","true");document.addEventListener("pointerdown",outside,true);window.addEventListener("resize",resize);(menu.querySelector('[aria-selected="true"]')||menu.querySelector('button:not(:disabled)'))?.focus();
    }
    trigger.onclick=open;trigger.onkeydown=event=>{if(event.key==="ArrowDown"||event.key==="ArrowUp"){event.preventDefault();open();}};select.addEventListener("change",refresh);refresh();
    return select.__colorPicker={refresh,close,trigger};
  }

  // Generic Table Manager (Phase 21): CRUD + search + export + column wizard.
  // Data is stored at statePath, e.g. "settings.datasets.clients" (array of objects).
  // Column layout uses the same personal cache as the column wizard.
  const openTableManager = ({
    title = CWSL.t('Tabel'),
    subtitle = '',
    tableKey = 'table',
    statePath = '',
    defaultRow = () => ({}),
    columns = [],
    // Optional extra buttons to add to the toolbar
    // Example: [{ label:'Werkweek & kalender', act:'openWorkweek', primary:true }]
    extraButtons = [],
    // Optional handler for custom toolbar actions
    onAction = null,
    // Optional callback invoked after any add/edit/delete write
    onChange = null,
    // Optional custom delete handler. Return false to keep the table unchanged.
    onDelete = null,
    onOpenRow = null,
    // Optional authoritative writer, used by Settings for department management.
    // Receives the row mutator and returns { ok, errors? } synchronously.
    onWriteRows = null,
    // Optional form-based creation and department tabs; table editing stays
    // on the same authoritative row writer as the existing inline controls.
    onCreate = null,
    createLabel = CWSL.t('Nieuw'),
    filters = null,
    canEdit = () => true,
  } = {}) => {
    const getAtPath = (obj, path) => {
      const parts = (path||'').split('.').filter(Boolean);
      let cur = obj;
      for (const p of parts){ if(!cur) return undefined; cur = cur[p]; }
      return cur;
    };
    const ensureAtPath = (obj, path, fallback) => {
      const parts = (path||'').split('.').filter(Boolean);
      let cur = obj;
      for (let i=0;i<parts.length;i++){
        const p = parts[i];
        if(i===parts.length-1){
          if (cur[p] == null) cur[p] = fallback;
          return cur[p];
        }
        cur[p] = cur[p] || {};
        cur = cur[p];
      }
      return cur;
    };

    const st0 = (typeof CWS !== 'undefined' && CWS.getState) ? CWS.getState() : {};
    const savedCols = savedTableColumns(tableKey, st0);
    const defaultCols = (Array.isArray(columns) ? columns : []).map(c=>({...c}));
    const defaultByKey = new Map(defaultCols.map(c => [String(c.key), c]));
    const seenCols = new Set();
    let cols = [];
    if(savedCols && Array.isArray(savedCols)){
      savedCols.forEach(c => { const k=String(c.key); const base=defaultByKey.get(k)||{}; cols.push({...base, ...c, locked:base.locked||c.locked}); seenCols.add(k); });
    }
    defaultCols.forEach(c => { if(!seenCols.has(String(c.key))) cols.push({...c}); });
    cols.forEach(c => { if (c.visible == null) c.visible = true; });

    const wrap = document.createElement('div');
    wrap.style.display = 'grid';
    wrap.style.gridTemplateRows = filters ? 'auto auto auto 1fr auto' : 'auto auto 1fr auto';
    wrap.style.gap = '10px';
    wrap.style.minHeight = '520px';

    const top = document.createElement('div');
    top.style.display = 'flex';
    top.style.gap = '10px';
    top.style.flexWrap = 'wrap';
    top.style.alignItems = 'center';
    const extraBtnHtml = (Array.isArray(extraButtons) ? extraButtons : []).map(b=>{
      const cls = (b && b.primary) ? 'btn primary' : 'btn';
      const act = (b && b.act) ? String(b.act) : '';
      const label = (b && b.label) ? String(b.label) : '';
      return CWSL.html`<button class="${cls}" data-act="${escapeHtml(act)}">${escapeHtml(label)}</button>`;
    }).join('');

    top.innerHTML = CWSL.html`
      <input class="input" data-el="q" placeholder="Zoeken…" style="min-width:240px;"/>
      <button class="btn" data-act="clear">Leeg</button>
      <button class="btn" data-act="cols">Kolommen</button>
      <button class="${onCreate ? 'btn primary' : 'btn'}" data-act="add">${escapeHtml(createLabel)}</button>
      <button class="btn" data-act="export">Export CSV</button>
      ${extraBtnHtml}
    `;

    const editable = () => typeof canEdit === 'function' ? canEdit() !== false : canEdit !== false;
    let activeFilter = String(filters?.initialId ?? 'all');
    const tabs = filters ? document.createElement('div') : null;
    if (tabs) {
      tabs.className = 'cws-table-filter-tabs';
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', filters.label || CWSL.t('Afdelingen'));
    }

    const tableWrap = document.createElement('div');
    tableWrap.className = 'table-wrap';
    tableWrap.style.maxHeight = '440px';

    const table = document.createElement('table');
    table.innerHTML = CWSL.html`<thead><tr></tr></thead><tbody></tbody>`;
    tableWrap.appendChild(table);

    const footer = document.createElement('div');
    footer.className = 'footerbar';
    footer.innerHTML = CWSL.html`<div class="smallmuted" data-el="count">0 items</div><div class="smallmuted">${escapeHtml(subtitle||'')}</div>`;

    if (tabs) wrap.appendChild(tabs);
    wrap.appendChild(top);
    wrap.appendChild(tableWrap);
    wrap.appendChild(footer);

    const els = {
      q: top.querySelector('[data-el=q]'),
      count: footer.querySelector('[data-el=count]'),
      headRow: table.querySelector('thead tr'),
      body: table.querySelector('tbody')
    };

    const readRows = () => {
      const st = (typeof CWS !== 'undefined' && CWS.getState) ? CWS.getState() : {};
      const arr = getAtPath(st, statePath);
      return Array.isArray(arr) ? arr : [];
    };
    // Keep view selection attached to records through edits/deletes, including
    // legacy datasets without IDs. These keys are never added to stored rows.
    let rowKeys = [];
    let rowSnapshots = [];
    let filteredRowKeys = [];
    let nextRowKey = 0;
    let selection = null;
    const snapshotRow = row => ({ id:row?.id == null || row.id === '' ? null : String(row.id), raw:JSON.stringify(row) });
    const rememberRows = (rows, keys) => {
      rowKeys = keys;
      rowSnapshots = rows.map(snapshotRow);
    };
    const reconcileKeys = rows => {
      const available = new Map();
      const identity = snapshot => snapshot.id===null ? 'raw:'+snapshot.raw : 'id:'+snapshot.id;
      // Consume duplicates in their original order, including legacy rows.
      for(let index=rowSnapshots.length-1;index>=0;index--){
        const id=identity(rowSnapshots[index]);
        if(!available.has(id))available.set(id,[]);
        available.get(id).push(rowKeys[index]);
      }
      const nextKeys = rows.map(row=>available.get(identity(snapshotRow(row)))?.pop() ?? `row-${++nextRowKey}`);
      rememberRows(rows, nextKeys);
    };
    const writeRows = (fn) => {
      try{
        if (!editable()) return false;
        reconcileKeys(readRows());
        let changedKeys = null;
        const mutateRows = arr => {
          const before = arr.slice();
          const next = fn(arr);
          const used = new Set();
          changedKeys = next.map(row => {
            const index = before.findIndex((previous, i) => !used.has(i) && (previous === row || (row?.id && String(previous?.id) === String(row.id))));
            if (index < 0) return `row-${++nextRowKey}`;
            used.add(index);
            return rowKeys[index] || `row-${++nextRowKey}`;
          });
          return next;
        };
        if(typeof onWriteRows === 'function'){
          const result = onWriteRows(mutateRows);
          if(result?.ok !== true){
            toast((result?.errors || ['Wijziging kon niet worden toegepast.']).join(' '));
            return false;
          }
        }else CWS.setState(s => {
          const arr = ensureAtPath(s, statePath, []);
          const next = mutateRows(Array.isArray(arr) ? arr.slice() : []);
          // write back
          const parts = (statePath||'').split('.').filter(Boolean);
          let cur = s;
          for (let i=0;i<parts.length;i++){
            const p = parts[i];
            if(i===parts.length-1){ cur[p] = next; break; }
            cur[p] = cur[p] || {};
            cur = cur[p];
          }
          return s;
        });
        // fire callback after state applied
        // Run synchronously so computed/read-only columns (e.g. totals)
        // can be updated before the next render.
        try{
          if(typeof onChange === 'function') { try{ onChange(); }catch(_){} }
        }catch(_){ }
        const applied = readRows();
        if (changedKeys?.length === applied.length) rememberRows(applied, changedKeys);
        else reconcileKeys(applied);
        return true;
      }catch(e){ console.error(e); toast(e?.message || CWSL.t('Wijziging kon niet worden toegepast.')); return false; }
    };

    const visibleCols = () => cols.filter(c => c.visible !== false);
    const matchesView = (row, state) => {
      if (filters?.match && !filters.match(row, activeFilter, state)) return false;
      const query = (els.q.value || '').toLocaleLowerCase(CWSL.locale()).trim();
      return !query || JSON.stringify(row || {}).toLocaleLowerCase(CWSL.locale()).includes(query);
    };
    const exportRows = selectedKeys => {
      const all = readRows();
      // Another view may have changed/reordered the backing array while this
      // modal was open. Resolve selected records again before exporting data.
      reconcileKeys(all);
      selection?.refresh();
      const chosen = selectedKeys ? new Set(selectedKeys) : null;
      const vcols = visibleCols();
      const state = CWS.getState();
      return [vcols.map(c => c.label || c.key), ...all.flatMap((row, index) => {
        if (chosen && !chosen.has(rowKeys[index])) return [];
        if (filters && !chosen && !matchesView(row, state)) return [];
        return [vcols.map(c => typeof c.valueGetter === 'function' ? c.valueGetter(row, { rowIndex:index, rows:all, state }) : (row?.[c.key] ?? ''))];
      })];
    };
    const deleteRow = async key => {
      if (!editable()) return;
      const rows = readRows();
      reconcileKeys(rows);
      const index = rowKeys.indexOf(key);
      if (index < 0) return;
      if (typeof onDelete === 'function') {
        const handled = await onDelete({ row:rows[index], index, rows, render, writeRows });
        if (handled !== false) render();
        return;
      }
      const row = rows[index];
      const name = row.name || row.title || row.label || [row.projectId,row.dept].filter(Boolean).join(' · ') || row.id || title;
      const kind = tableKey==='settings.employees' ? 'employee' : 'row';
      if (!await confirmDelete({kind, name}) || !editable()) return;
      const current = readRows();
      reconcileKeys(current);
      const target = rowKeys.indexOf(key);
      if (target < 0 || JSON.stringify(current[target]) !== JSON.stringify(row)) return;
      if(!writeRows(arr => { arr.splice(target, 1); return arr; })) return;
      render();
      if(readRows().length!==current.length-1)return;
      window.parent.CWSDelete.undo(CWSL.t('Rij verwijderd'),()=>{
        if(!editable()||!table.isConnected)return;
        writeRows(arr=>{arr.splice(target,0,row);return arr;});
        render();
      },window);
    };
    const colorApi = () => (typeof CWS !== 'undefined' && CWS.colors) ? CWS.colors : null;
    const colorMap = () => colorApi()?.map || {};
    const colorNames = () => colorApi()?.names || {};
    const normalizeColor = (value) => colorApi()?.normalize ? colorApi().normalize(value) : String(value || '');
    const colorOptionsHtml = (value) => {
      const map = colorMap();
      const names = colorNames();
      const raw=String(value??""),key=Object.keys(map).find(k=>k===raw||map[k].toLowerCase()===raw.toLowerCase()||String(names[k]).toLowerCase()===raw.toLowerCase())||raw;
      const custom=raw&&!Object.hasOwn(map,key)?CWSL.html`<option value="${escapeHtml(raw)}" selected>Eigen kleur (${escapeHtml(raw)})</option>`:"";
      return custom+Object.keys(map).map(k => CWSL.html`<option value="${escapeHtml(k)}" ${k===key?'selected':''}>${escapeHtml(CWSL.t(names[k] || k))}</option>`).join('');
    };
    const departmentOptionsHtml = (value) => {
      const st = (typeof CWS !== 'undefined' && CWS.getState) ? CWS.getState() : {};
      const departments = (typeof CWS !== 'undefined') ? CWS.departments : null;
      const rows = departments?.list?.(st) || [];
      const current = String(value ?? '');
      const resolved = current ? departments?.resolve?.(current, st) : null;
      const placeholder = CWSL.html`<option value="" ${!current?'selected':''}>${rows.length ? 'Afdeling kiezen' : 'Maak een afdeling aan in Instellingen'}</option>`;
      const options = rows.map(row => CWSL.html`<option value="${escapeHtml(row.id)}" ${String(row.id)===String(resolved)?'selected':''}>${escapeHtml(row.name || row.id)}</option>`).join('');
      // Keep an existing historical reference visible, but do not offer it as a
      // department for a new assignment or infer departments from employees.
      const retained = current && !resolved
        ? CWSL.html`<option value="${escapeHtml(current)}" selected disabled data-department-reference="retained">${escapeHtml(departments?.label?.(current, st) || `${current} (niet ingesteld)`)}</option>`
        : '';
      return placeholder + options + retained;
    };

    let previousFilter='';
    const render = () => {
      const rows = readRows();
      const state = CWS.getState();
      if(employeeWindow){
        const filter=JSON.stringify([activeFilter,els.q.value]);
        if(previousFilter!==filter)tableWrap.scrollTop=0;
        previousFilter=filter;
      }
      reconcileKeys(rows);
      if (tabs) {
        const items = filters.getItems?.(rows, state) || [];
        if (!items.some(item => String(item.id) === activeFilter)) activeFilter = String(items[0]?.id || 'all');
        tabs.replaceChildren();
        for (const item of items) {
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('role', 'tab');
          button.dataset.tableFilter = String(item.id);
          button.setAttribute('aria-selected', String(String(item.id) === activeFilter));
          button.tabIndex = String(item.id) === activeFilter ? 0 : -1;
          const name = document.createElement('span'), count = document.createElement('span');
          name.textContent = item.label;
          count.className = 'cws-table-filter-count';
          count.textContent = String(item.count ?? rows.filter(row => filters.match(row, String(item.id), state)).length);
          button.append(name, count);
          button.onclick = () => {
            activeFilter = String(item.id);
            selection?.clear();
            filters.onChange?.(activeFilter);
            render();
            [...tabs.children].find(tab => tab.dataset.tableFilter === activeFilter)?.focus({preventScroll:true});
          };
          tabs.append(button);
        }
      }
      top.querySelector('[data-act="add"]').disabled = !editable();
      const vcols = visibleCols();
      els.headRow.innerHTML = '';
      vcols.forEach(c => {
        const th = document.createElement('th');
        th.textContent = c.label || c.key;
        th.dataset.key = c.key;
        els.headRow.appendChild(th);
      });
      const thAct = document.createElement('th');
      thAct.textContent = CWSL.t('Acties');
      thAct.style.textAlign = 'right';
      thAct.style.width = '120px';
      if(statePath === 'settings.tables.departments'){
        Object.assign(thAct.style, { position:'sticky', right:'0', background:'var(--panel, #fff)', zIndex:'3' });
      }
      els.headRow.appendChild(thAct);

      const indices = [], departmentChoices=new Map();
      rows.forEach((row,idx)=>{if(matchesView(row,state))indices.push(idx);});
      filteredRowKeys=indices.map(index=>rowKeys[index]);
      function makeRow(key,position){
        const idx=indices[position], r=rows[idx];
        const tr = document.createElement('tr');
        tr.dataset.idx = String(idx);
        if(typeof onOpenRow==='function')tr.addEventListener('dblclick',event=>{event.preventDefault();onOpenRow({row:r,index:idx});});
        tr.dataset.cwsRowKey = rowKeys[idx];
        tr.dataset.cwsRowLabel = String(r?.name || r?.projectId || r?.code || r?.id || `rij ${idx + 1}`);
        vcols.forEach(c => {
          const td = document.createElement('td');
          const ro = !!(c.readonly || c.readOnly) || !editable();
          const isColor = !ro && (c.type === 'color' || String(c.key).toLowerCase() === 'color');
          const isDepartment = !ro && (c.type === 'department' || ['dept','department','afdeling'].includes(String(c.key).toLowerCase()));
          td.contentEditable = (ro || isColor || isDepartment) ? 'false' : 'true';
          td.dataset.key = c.key;
          // Support computed columns
          let cellVal = '';
          try{
            if(typeof c.valueGetter === 'function'){
              cellVal = c.valueGetter(r, { rowIndex: idx, rows, state: (typeof CWS!=='undefined' && CWS.getState)?CWS.getState():{} })
            } else {
              cellVal = (r?.[c.key] ?? '');
            }
          }catch(_){ cellVal = (r?.[c.key] ?? ''); }
          if(isColor){
            const raw=String(cellVal??''),known=colorPalette.find(entry=>entry.value===raw||entry.color.toLowerCase()===raw.toLowerCase());
            const hex = known?.color || (/^#[0-9a-f]{3,8}$/i.test(raw)?raw:'#64748b');
            td.innerHTML = CWSL.html`<span class="color-pick"><span class="color-swatch" style="background:${escapeHtml(hex)}"></span><select class="input" data-kind="color">${colorOptionsHtml(cellVal)}</select></span>`;
            const sel = td.querySelector('select');
            sel.addEventListener('change', () => {
              writeRows(arr => { const rr = arr[idx] || {}; rr[c.key] = colorMap()[sel.value] || sel.value; arr[idx] = rr; return arr; });
              render();
            });
            enhanceColorSelect(sel);
            tr.appendChild(td);
            return;
          }
          if(isDepartment){
            if(!departmentChoices.has(cellVal))departmentChoices.set(cellVal,departmentOptionsHtml(cellVal));
            td.innerHTML = CWSL.html`<select class="input" data-kind="department">${departmentChoices.get(cellVal)}</select>`;
            const sel = td.querySelector('select');
            sel.addEventListener('change', () => {
              writeRows(arr => { const rr = arr[idx] || {}; rr[c.key] = sel.value; arr[idx] = rr; return arr; });
              render();
            });
            tr.appendChild(td);
            return;
          }
          td.textContent = (cellVal ?? '').toString();
          const originalText = td.textContent;
          td.addEventListener('blur', () => {
            const key = td.dataset.key;
            if(ro || td.textContent === originalText) return;
            let val = td.textContent;
            // Basic typing support
            if(c.type === 'number'){
              const num = parseFloat(String(val).replace(',','.'));
              val = Number.isFinite(num) ? num : 0;
            }
            if(c.type === 'boolean'){
              const s = String(val).toLowerCase().trim();
              val = (s === 'true' || s === '1' || s === 'ja' || s === 'yes');
            }
            writeRows(arr => {
              const rr = arr[idx] || {};
              rr[key] = val;
              arr[idx] = rr;
              return arr;
            });
            // Re-render so computed/read-only values (e.g. totals) update immediately.
            render();
          });
          tr.appendChild(td);
        });
        const tdA = document.createElement('td');
        tdA.style.textAlign = 'right';
        if(statePath === 'settings.tables.departments'){
          Object.assign(tdA.style, { position:'sticky', right:'0', background:'var(--panel, #fff)', zIndex:'1', whiteSpace:'nowrap' });
        }
        tdA.innerHTML = CWSL.html`<button class="btn" data-act="del">Verwijder</button>`;
        tdA.querySelector('[data-act=del]').disabled = !editable();
        tdA.querySelector('[data-act=del]').addEventListener('click', () => deleteRow(tr.dataset.cwsRowKey));
        tr.appendChild(tdA);
        return tr;
      }
      if(employeeWindow) employeeWindow.set(filteredRowKeys,makeRow);
      else {
        const fragment=document.createDocumentFragment();
        filteredRowKeys.forEach((key,i)=>fragment.appendChild(makeRow(key,i)));
        els.body.replaceChildren(fragment);
        selection?.refresh();
      }
      els.count.textContent = CWSL.text`${indices.length} items`;
    };

    top.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if(!b) return;
      const act = b.dataset.act;
      if(act === 'clear'){ els.q.value=''; render(); }
      if(act === 'add'){
        if (!editable()) return;
        if (typeof onCreate === 'function') {
          onCreate({
            filterValue:activeFilter,
            addRow:row => {
              if (!writeRows(arr => { arr.push(row); return arr; })) return false;
              els.q.value = '';
              if (filters?.match && !filters.match(row, activeFilter, CWS.getState())) {
                activeFilter = 'all';
                filters.onChange?.(activeFilter);
              }
              render();
              return true;
            }
          });
        } else {
          writeRows(arr => { arr.push(defaultRow()); return arr; });
          render();
        }
      }
      if(act === 'export'){
        downloadCSV(`${tableKey}.csv`, exportRows());
      }
      if(act === 'cols'){
        openColumnWizard({ tableKey, columns: cols, onApply: (newCols) => { cols = newCols.map(c=>({...c})); render(); } });
      }
      // Custom actions
      if(act && act !== 'clear' && act !== 'add' && act !== 'export' && act !== 'cols'){
        try{ if(typeof onAction === 'function') onAction(act, { close: ()=>{ try{ api && api.close && api.close(); }catch(_){} } }); }catch(_){ }
      }
    });
    els.q.addEventListener('input', render);
    tabs?.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const buttons = [...tabs.querySelectorAll('[role="tab"]')], index = buttons.indexOf(event.target);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next]?.click();
    });

    const employeeWindow=tableKey==='settings.employees' ? rowWindow({host:els.body, scroller:tableWrap, refresh:()=>selection?.refresh()}) : null;
    selection = attachTableSelection({ table, getAllKeys:() => rowKeys, getFilteredKeys:employeeWindow?()=>filteredRowKeys:null,
      getExportRows:exportRows, filename:`${tableKey}-selectie.csv`, onDelete:editable() ? deleteRow : null,
      onEdit:key => {
        render();
        const row = Array.from(els.body.rows).find(row => row.dataset.cwsRowKey === key);
        row?.querySelector('[contenteditable="true"],select,input:not(.cws-row-selector)')?.focus();
      }
    });

    const api = openModal({
      title,
      subtitle,
      contentEl: wrap,
      actions: [ { label: CWSL.t('Sluiten'), className: 'btn', onClick: ({close}) => close() } ],
      onClose:() => {employeeWindow?.destroy();selection.destroy();}
    });
    // Opening an empty table is read-only. Its first explicit edit creates it.
    render();
    return api;
  };

  return { toast, confirmDelete, statusBadge, statusToColor, weekKey, downloadText, downloadCSV, neutralizeSpreadsheetFormula, companyPrintInfo, printFrame, printA3, printTable, projectDepartmentIds, openPrintPreview, openAppsMenuSafe, openModal, openColumnWizard, openTableManager, attachTableSelection, rowWindow, colorPalette, enhanceColorSelect, getTableColumns };
})();

// Expose UI helpers globally for layer scripts
try {
  if (typeof window !== 'undefined') {
    window.CWS_UI = window.CWS_UI || UI;
    window.UI = window.UI || UI;
  }
} catch {}
