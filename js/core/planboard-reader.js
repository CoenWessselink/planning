/* A compact, non-editing projection of the regular timeline. Reuse its
 * canonical bookings, filters, date arithmetic and virtualized rows. */
(() => {
  "use strict";
  const W = window;
  const t = key => W.CWSLocale?.t?.(key) || key;
  const board = () => W.CWS_DayPlanningBoard;
  const viewer = () => !!W.parent.CWSMobileView?.state()?.viewer;
  const node = (tag, text) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  };
  const button = (text, label, action) => {
    const el = node("button", text);
    el.type = "button";
    el.setAttribute("aria-label", t(label));
    el.onclick = action;
    return el;
  };
  function sheet(title) {
    document.querySelector("dialog.dp-reader-sheet")?.close();
    const dialog = node("dialog"), head = node("div"), body = node("div");
    dialog.className = "dp-reader-sheet";
    dialog.setAttribute("aria-label", title);
    head.className = "dp-reader-title";
    head.append(node("strong",title),button("×","Sluiten",()=>dialog.close()));
    dialog.append(head,body);
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.onclick = event => {
      if (event.target === dialog && event.clientY < dialog.getBoundingClientRect().top) dialog.close();
    };
    let start;
    head.ontouchstart = e => { start = e.touches[0].clientY; };
    head.ontouchend = e => { if (e.changedTouches[0].clientY - start > 60) dialog.close(); };
    return {body,dialog};
  }
  function details(items, value, label) {
    if (!items.length) return;
    const {body,dialog} = sheet(value(items[0],"activity"));
    const list = node("dl");
    const render = item => {
      list.replaceChildren();
      for (const key of ["project","phase","date","time","hours","status","department","people","teams","resources","location","notes"]) {
        const text = value(item,key);
        if (!text || text === "—" || (key === "time" && !item.startTime)) continue;
        list.append(node("dt",label(key)),node("dd",text));
      }
    };
    if (items.length > 1) {
      const picker = node("select");
      picker.setAttribute("aria-label",t("Datum"));
      for (const item of items) picker.append(node("option",value(item,"date")+" · "+value(item,"time")));
      picker.onchange = () => render(items[picker.selectedIndex]);
      body.append(picker);
    }
    body.append(list);
    render(items[0]);
    dialog.showModal();
  }
  function filters(toolbar) {
    const {body,dialog} = sheet(t("Filters")), form = node("form");
    // Borrow only the read controls. No editor or management controls
    // are mounted or wired up inside this sheet.
    const template = node("template");
    template.innerHTML = toolbar();
    const controls = new Map();
    for (const [key,label] of [["date","Datum"],["query","Zoeken"],["departmentId","Afdeling"],["projectId","Project"],["resourceId","Mens of middel"],["status","Status"]]) {
      const input = template.content.querySelector('[data-dp="'+key+'"]');
      const field = node("label",t(label));
      input.className = "";
      input.removeAttribute("data-dp");
      input.required = key==="date";
      controls.set(key,input);
      field.append(input);
      form.append(field);
    }
    const apply = button(t("Toepassen"),"Toepassen");
    apply.type = "submit";
    const reset = button(t("Filters wissen"),"Filters wissen",()=>{
      dialog.close();
      board().setState({query:"",departmentId:"",projectId:"",resourceId:"",resourceType:"",status:"all",myPlanning:false,freeOnly:false});
    });
    form.onsubmit = event => {
      event.preventDefault();
      dialog.close();
      board().setState(Object.fromEntries([...controls].map(([key,input])=>[key,input.value])));
    };
    form.append(reset,apply);
    body.append(form);
    dialog.showModal();
  }
  function settings(markup,weekend,darkMode) {
    const {body,dialog} = sheet(t("Planningweergave en zoom"));
    const form=node("form"), template=node("template");
    template.innerHTML=markup;
    for (const key of ["cardSize","cardDetail"]) {
      const field=template.content.querySelector('[data-dp="'+key+'"]');
      field.name=key;
      field.className="";
      form.append(field.closest("label"));
    }
    for (const [key,label,checked] of [["weekend","Weekend",weekend],["darkMode","Donkere modus",darkMode]]) {
      const field=node("label",t(label)), input=node("input");
      input.type="checkbox";
      input.checked=checked;
      input.name=key;
      field.prepend(input);
      form.append(field);
    }
    const apply=button(t("Toepassen"),"Toepassen");
    apply.type="submit";
    form.append(apply);
    form.onsubmit=event=>{
      event.preventDefault();
      dialog.close();
      const {cardSize,cardDetail,weekend,darkMode}=form.elements;
      board().setState({cardSize:cardSize.value,cardDetail:cardDetail.value,weekend:weekend.checked,darkMode:darkMode.checked});
    };
    body.append(form);
    dialog.showModal();
  }
  function legend(items,projectName,appearance) {
    const {body,dialog}=sheet(t("Legenda"));
    const entries=new Map(items.map(item=>[item.projectId,item]));
    for (const [id,item] of entries) {
      const row=node("p",projectName(id));
      row.className="dp-legend-row";
      row.style.cssText=appearance(item);
      body.append(row);
    }
    const warning=node("p","!  "+t("Aandacht nodig"));
    warning.className="dp-legend-row";
    warning.style.setProperty("--dp-card-accent","#c78418");
    body.append(warning);
    dialog.showModal();
  }
  function pinch(area, timeline, zoom) {
    let gesture;
    const distance = ([a,b]) => Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
    area.addEventListener("touchstart",event=>{
      if (event.touches.length!==2) return;
      event.preventDefault();
      const [a,b]=event.touches, rect=area.getBoundingClientRect();
      const x=(a.clientX+b.clientX)/2-rect.left, y=(a.clientY+b.clientY)/2-rect.top;
      gesture={x,y,left:area.scrollLeft+x,top:area.scrollTop+y,length:Math.max(1,distance(event.touches)),zoom};
    },{passive:false});
    area.addEventListener("touchmove",event=>{
      if (!gesture || event.touches.length!==2) return;
      event.preventDefault();
      gesture.zoom=Math.round(Math.max(45,Math.min(200,zoom*distance(event.touches)/gesture.length)));
      timeline.style.zoom=gesture.zoom/100;
      timeline.style.setProperty("--reader-scale",gesture.zoom/100);
      area.scrollLeft=gesture.left*gesture.zoom/zoom-gesture.x;
      area.scrollTop=gesture.top*gesture.zoom/zoom-gesture.y;
    },{passive:false});
    const finish = () => {
      if (!gesture) return;
      const next = gesture.zoom;
      gesture = null;
      if (next!==zoom && viewer()) board().setState({contentZoom:next});
    };
    area.ontouchend=area.ontouchcancel=finish;
    return () => !!gesture;
  }
  function mount({root,view,heading,navigate,toolbar,itemsFor,value,label,empty}) {
    const container = root.querySelector(".dp-board");
    const bar = node("div");
    bar.className="dp-reader-bar";
    const lens=node("select");
    lens.setAttribute("aria-label",t("Planningstype"));
    for (const [key,text] of [["work","Projecten"],["people","Mensen"],["resources","Middelen"]]) {
      const option=node("option",t(text));
      option.value=key;
      lens.append(option);
    }
    lens.value=view.lens;
    lens.onchange=()=>board().setState({lens:lens.value,resourceType:"",resourceId:"",collapsed:[]});
    const date=button(heading,"Datum",()=>filters(toolbar));
    date.setAttribute("aria-label",heading+" · "+t("Filters"));
    date.className="dp-reader-period";
    if(view.query||view.projectId||view.departmentId||view.resourceId||view.resourceType||view.status!=="all"||view.myPlanning||view.freeOnly) date.classList.add("is-filtered");
    bar.append(lens,button("‹","Vorige periode",()=>navigate(-1)),date,button("›","Volgende periode",()=>navigate(1)));
    container.prepend(bar);
    const area=container.querySelector("[data-dp-scroll]"), timeline=area.querySelector(".dp-timeline");
    timeline.style.zoom=view.contentZoom/100;
    timeline.style.setProperty("--reader-scale",view.contentZoom/100);
    if (empty) {
      const message = node("div",t("Geen werk ingepland"));
      message.className="dp-reader-empty";
      message.append(button(t("Filters"),"Filters",()=>filters(toolbar)));
      container.append(message);
    }
    const open = target => {
      const block=target.closest(".dp-block");
      if (block) return details(itemsFor(block),value,label);
      const date=target.closest('[data-action="open-date"]')?.dataset.date;
      if (date && view.scale!=="detail") board().setState({date,scale:"detail",datedPeriod:"",periodDays:0});
    };
    area.onclick=event=>open(event.target);
    area.onkeydown=event=>{
      if (["Enter"," "].includes(event.key) && event.target.matches(".dp-block")) {
        event.preventDefault();
        open(event.target);
      }
    };
    area.ondragstart=event=>event.preventDefault();
    return pinch(area,timeline,view.contentZoom);
  }
  W.CWSPlanboardReader=Object.freeze({mount,filters,settings,legend,viewer});
})();
