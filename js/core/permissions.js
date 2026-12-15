/* Role-based permissions: restrict actions (Phase 18 uses CWS.hasPermission). */
const Permissions = (() => {
  const appPerm = (appId) => {
    switch(appId){
      case "rapporten": return "view_reports";
      case "dashboard": return "view_reports";
      case "instellingen": return "admin_settings";
      case "rollenrechten": return "admin_settings";
      case "nietwerkbaredagen": return "admin_settings";
      case "werknemerswerkweek": return "admin_settings";
      case "importexport": return "import_data";
      case "audit": return "audit_view";
      case "preflight": return "admin_settings";
      case "resources": return "view_resources";
      case "mijnwerk": return "view_own_work";
      case "afdelingsplanning":
      case "afdelingsplanning-maand":
      case "afdelingsplanning-week":
      case "afdelingsplanning-dag":
      case "werkvoorraad":
      case "conflicten":
        return "view_planning";
      default: return "view_planning"; // projecten/gantt/planbord/capaciteit/toewijzingen
    }
  };

  const can = (roleIgnored, action, ctx={}) => {
    const trustedUser=CWS?.getCurrentUser?.() || {};
    const caps=window.CWSCompany?.get?.()?.company?.moduleRights||trustedUser.moduleRights||{};
    const current=(typeof document!=='undefined'?document.getElementById?.('appFrame')?.dataset?.loadedApp:null)||ctx.appId||'';
    const module=current.startsWith('afdelingsplanning-')?'afdelingsplanning':({'capaciteit-dagplanning':'capaciteit',nietwerkbaredagen:'instellingen',werknemerswerkweek:'instellingen'})[current]||current;
    if(action==='switch_app'&&caps[ctx.appId]==='none'&&trustedUser.role!=='admin')return false;
    if(trustedUser.role!=='admin'&&['none','view'].includes(caps[module])&&
      ['edit_project','create_project','edit_projects','edit_planning','planning_assign','invite_employee','drag_planbord','drag_gantt','auto_plan','admin_settings','import_data','update_own_task','manage_project'].includes(action))return false;
    if(trustedUser.accessScope === "projects" || window.CWSCompany?.planningOnly?.()){
      if(action === "open_apps_menu") return false;
      if(action === "switch_app") return ctx.appId === "gantt";
      const permission=window.CWS_ProjectAccess?.allowed?.(action,ctx);
      return permission === true;
    }
    if(window.CWS_ProjectAccess?.allowed?.(action,ctx) === true) return true;
    if(trustedUser.role==="afdelingsplanner" && ["drag_gantt","edit_project","create_project","edit_projects","invite_employee","auto_plan","admin_settings","import_data"].includes(action))return false;
    if(trustedUser.role==="afdelingsplanner" && ["edit_planning","planning_assign","drag_planbord"].includes(action)){
      const grants=Array.isArray(trustedUser.departmentIds)?trustedUser.departmentIds:[];
      const requested=ctx.departmentId || ctx.dept;
      return requested ? grants.includes(CWS.departments?.resolve?.(requested,CWS.getState())) : grants.length>0;
    }
    // Always allow opening menu/switching; Router will gate per-app.
    if(action === "open_apps_menu") return true;
    if(action === "switch_app"){
      if (ctx.appId === "mijnwerk" && trustedUser.accessScope === "company" && !trustedUser.supportReadOnly && window.CWSCompany?.moduleAllowed("mijnwerk")) {
        return CWS.hasPermission("view_own_work") || CWS.hasPermission("view_planning");
      }
      const perm = appPerm(ctx.appId||"");
      if(!CWS?.hasPermission){
        console.warn("Permissions draait tijdelijk in legacy compatibiliteitsmodus.");
        return true;
      }
      if(perm === "view_planning") return CWS.hasPermission("view_planning") || CWS.hasPermission("view_projects");
      return CWS.hasPermission(perm);
    }

    // Map generic actions to permissions
    const map = {
      view: "view_planning",
      edit_project: "edit_projects",
      create_project: "edit_projects",
      edit_projects: "edit_projects",
      edit_planning: "edit_planning",
      planning_assign: "planning_assign",
      invite_employee: "invite_employee",
      view_resources: "view_resources",
      view_own_work: "view_own_work",
      view_shared_readonly: "view_shared_readonly",
      print_export: "print_export",
      drag_planbord: "edit_planning",
      drag_gantt: "edit_planning",
      auto_plan: "auto_plan",
      view_reports: "view_reports",
      admin_settings: "admin_settings",
      import_data: "import_data"
    };
    const p = map[action] || action;
    if(!CWS?.hasPermission){
      console.warn("Permissions draait tijdelijk in legacy compatibiliteitsmodus.");
      return true;
    }
    return CWS.hasPermission(p);
  };

  return { can };
})();
