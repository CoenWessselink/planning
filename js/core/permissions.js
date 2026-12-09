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
    if(trustedUser.accessScope === "projects"){
      if(action === "open_apps_menu") return true;
      if(action === "switch_app") return ["projecten","gantt","capaciteit","capaciteit-dagplanning"].includes(ctx.appId);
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
