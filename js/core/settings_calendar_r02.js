/* One calendar editor for company and employee availability; opening never writes. */
(function(){
  "use strict";
  const CWS=window.parent.CWS||window.CWS, UI=window.UI;
  const personal=document.body.dataset.calendarScope==="employee";
  const keys=["mon","tue","wed","thu","fri","sat","sun"],days=["Maandag","Dinsdag","Woensdag","Donderdag","Vrijdag","Zaterdag","Zondag"];
  let year=new Date().getFullYear(),selected=personal?String(CWS.getState().ui?.selectedEmployeeId||""):"";
  const $=id=>document.getElementById(id),own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
  const canEdit=()=>!!CWS.hasPermission("admin_settings");
  const empKey=(e,i)=>String(e.id||e.resourceId||e.email||`employee-index-${i}`);
  const employees=()=>CWS.getState().settings?.tables?.employees||[];
  const selectedEmployee=()=>employees().find((e,i)=>empKey(e,i)===selected)||null;
  function model(){
    const st=CWS.getState(),e=personal?selectedEmployee():null,legacy=personal?st.settings?.employeeWork?.[e?.id]:st.settings?.nonWorking;
    const canonical=personal?e:st.settings?.calendar;
    const week=personal?CWS.calendar.employeeWorkweek(st,e):CWS.calendar.workweek(st);
    const overrides={};
    if(!personal)(st.settings?.tables?.calendar||[]).forEach(row=>{if(typeof row.isWorking==="boolean")overrides[row.date]=!row.isWorking;});
    Object.entries(legacy?.overrides||{}).forEach(([date,v])=>{if(typeof v==="boolean")overrides[date]=!v;});
    Object.entries(canonical?.overrides||{}).forEach(([date,v])=>{if(typeof v==="boolean")overrides[date]=v;});
    return {week,overrides,employee:e,state:st};
  }
  function mutate(action,fn){
    if(!canEdit())return UI.toast("Alleen een beheerder kan kalenders wijzigen.");
    const result=CWS.mutate(action,{employeeId:personal?selected:null},s=>{
      s.settings=s.settings||{};let target;
      if(personal){target=(s.settings.tables?.employees||[]).find((e,i)=>empKey(e,i)===selected);if(!target)throw new Error("De medewerker is niet meer aanwezig.");}
      else target=s.settings.calendar=s.settings.calendar||{};
      fn(target,s);
    });
    if(!result.ok)UI.toast(result.errors?.[0]||"Kalender kon niet worden opgeslagen.");
    render();
  }
  function render(){
    const emps=employees();if(personal&&!emps.some((e,i)=>empKey(e,i)===selected))selected=emps.length?empKey(emps[0],0):"";
    $("calendarEmployee").hidden=!personal;$("calendarEmployee").replaceChildren();
    emps.forEach((e,i)=>{const option=new Option(`${e.name||e.email||"Medewerker"}${e.dept?` · ${e.dept}`:""}`,empKey(e,i));$("calendarEmployee").add(option);});$("calendarEmployee").value=selected;
    $("calendarYear").textContent=String(year);$("calendarTitle").textContent=personal?"Werkweek en kalender per medewerker":"Bedrijfskalender";
    $("calendarEmpty").hidden=!personal||!!emps.length;$("calendarGrid").hidden=personal&&!emps.length;$("calendarWeek").hidden=personal&&!emps.length;
    $("calendarReset").disabled=!canEdit()||(personal&&!emps.length);
    $("calendarWeekendOptions").hidden=personal;
    if(personal&&!emps.length)return;
    const current=model();$("calendarWeek").replaceChildren();
    if(!personal){
      const marker=$("calendarHighlightWeekends"),block=$("calendarBlockWeekends");
      marker.checked=current.state.settings?.preferences?.ganttHighlightWeekends!==false;
      marker.disabled=block.disabled=!canEdit();block.checked=!current.week[6]&&!current.week[7];block.indeterminate=current.week[6]!==current.week[7];
      marker.onchange=()=>mutate("calendar_display_changed",(_target,state)=>{state.settings.preferences={...(state.settings.preferences||{}),ganttHighlightWeekends:marker.checked};});
      block.onchange=()=>mutate("calendar_weekends_changed",target=>{target.workweek={...current.week,6:!block.checked,7:!block.checked};});
    }
    days.forEach((name,i)=>{const label=document.createElement("label"),check=document.createElement("input");check.type="checkbox";check.checked=!!current.week[i+1];check.disabled=!canEdit();check.setAttribute("aria-label",`${name} werkdag`);check.onchange=()=>mutate("calendar_workweek_changed",target=>{target.workweek={...current.week,[i+1]:check.checked};if(personal)target.workdays=["Ma","Di","Wo","Do","Vr","Za","Zo"].filter((_,j)=>target.workweek[j+1]).join(",");});label.append(check,document.createTextNode(name));$("calendarWeek").append(label);});
    $("calendarGrid").replaceChildren();
    for(let month=0;month<12;month++){
      const section=document.createElement("section");section.className="r02-calendar-month";
      const heading=document.createElement("h2");heading.textContent=new Date(year,month,1).toLocaleDateString("nl-NL",{month:"long",year:"numeric"});section.append(heading);
      const grid=document.createElement("div");grid.className="r02-calendar-days";
      const sundayFirst=current.state.settings?.preferences?.weekStart===0;
      (sundayFirst?["Zo","Ma","Di","Wo","Do","Vr","Za"]:["Ma","Di","Wo","Do","Vr","Za","Zo"]).forEach(day=>{const el=document.createElement("span");el.className="r02-calendar-dow";el.textContent=day;grid.append(el);});
      const offset=(new Date(year,month,1).getDay()+(sundayFirst?0:6))%7;for(let i=0;i<offset;i++)grid.append(document.createElement("span"));
      const count=new Date(year,month+1,0).getDate();for(let day=1;day<=count;day++){
        const date=`${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
        const closedByCompany=personal&&CWS.calendar.isNonWorkingDate(current.state,date);
        const nonwork=personal?CWS.calendar.isEmployeeNonWorkingDate(current.state,current.employee,date):CWS.calendar.isNonWorkingDate(current.state,date);
        const button=document.createElement("button");button.className=`r02-calendar-day ${nonwork?"nonwork":"work"}${own(current.overrides,date)?" exception":""}`;button.textContent=String(day);button.dataset.date=date;
        button.title=`${date} · ${nonwork?"Niet-werkdag":"Werkdag"}${closedByCompany?" · Bedrijf gesloten":own(current.overrides,date)?" · uitzondering":""}`;button.setAttribute("aria-label",button.title);button.setAttribute("aria-pressed",String(!nonwork));button.disabled=!canEdit()||closedByCompany;
        button.onclick=()=>mutate("calendar_day_changed",target=>{target.overrides={...(target.overrides||{}),[date]:!nonwork};});grid.append(button);
      }
      section.append(grid);$("calendarGrid").append(section);
    }
  }
  const popup=window.frameElement?.cwsSettingsPopupKey==="kalender";
  if(popup){
    $("calendarBack").hidden=true;
    $("calendarTitle").hidden=true;
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!document.querySelector(".cws-modal-overlay")){event.preventDefault();window.frameElement?.cwsCloseDialog?.();}});
  }
  $("calendarBack").onclick=()=>popup?window.frameElement?.cwsCloseDialog?.():window.parent.Router?.loadApp("instellingen");
  $("calendarEmployee").onchange=event=>{selected=event.target.value;render();};
  $("calendarPrev").onclick=()=>{year--;render();};$("calendarNext").onclick=()=>{year++;render();};
  $("calendarReset").onclick=()=>{
    const content=document.createElement("p");content.textContent=`Herstel alle datumuitzonderingen in ${year} naar het ingestelde weekpatroon${personal?" voor deze medewerker":""}. Andere jaren blijven behouden.`;
    UI.openModal({title:"Jaaruitzonderingen herstellen",contentEl:content,actions:[{label:"Annuleren"},{label:"Weekpatroon herstellen",primary:true,onClick:({close})=>{
      const current=model();mutate("calendar_year_reset",target=>{target.overrides={...(target.overrides||{})};for(const date of Object.keys(current.overrides)){if(date.startsWith(`${year}-`)){const weekday=new Date(`${date}T12:00:00`).getDay()||7;target.overrides[date]=!current.week[weekday];}}});close();
    }}]});
  };
  $("calendarManageEmployees").onclick=()=>{CWS.setUi(ui=>{ui.settingsAutoOpen="werknemers";});window.parent.Router?.loadApp("instellingen");};
  render();
})();
