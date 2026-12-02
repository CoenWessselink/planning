    (async()=>{
      try{
        await window.CWSCompany?.initialize();
        document.body.dataset.cwsBuild = "CWS_PLANNING_R06_20261201";
        CWS_Shell.bind();
        window.CWSCompany?.mount();
        AppsMenu.render();
        AppsMenu.bind();
        CWS_ExcelImport.bind();
        CWS_GlobalSearch.bind();
        CWS_MobileAdapter.bind();
        Router.boot();
        CWS_Responsive.bind();
        CWS_DefaultEmptyProjectFilter.bind();
        document.body.dataset.cwsShellReady = "true";

        await CWS.init();

        const refreshStatus = CWS_Shell.refreshStatus;

        refreshStatus();
        CWS.subscribe(refreshStatus);
        AppsMenu.render();
        Router.markReady();
        document.body.dataset.cwsReady = "true";
        window.CWSDemo?.mount?.();

        const runDemoData = () => {
          if(!CWS.hasPermission("admin_settings")){
            CWS.audit("demo_data_attempt_blocked", { reason:"permission", role:CWS.getState().user?.role || "unknown" });
            return UI.toast("Alleen een beheerder kan demo data laden.");
          }
          const metrics = CWS.getStateMetrics?.() || {};
          CWS.audit("demo_data_attempt", { projectCount:Number(metrics.projectCount || 0) });
          const typed = prompt(`Demo data vervangt de huidige planning (${metrics.projectCount || 0} projecten). Typ exact DEMO OVERSCHRIJVEN om door te gaan.`);
          if(typed !== "DEMO OVERSCHRIJVEN") return UI.toast("Demo data geblokkeerd; bestaande planning blijft veilig.");
          CWS.recovery?.createRecoverySnapshot?.("before_demo_reset");
          CWS.resetDemo();
          UI.toast("Demo data geladen.");
          setTimeout(()=>Router.loadApp("projecten"), 80);
        };

        const runClearData = () => {
          if(!CWS.hasPermission("admin_settings")){
            CWS.audit("clear_data_attempt_blocked", { reason:"permission", role:CWS.getState().user?.role || "unknown" });
            return UI.toast("Alleen een beheerder kan alle data wissen.");
          }
          const metrics = CWS.getStateMetrics?.() || {};
          CWS.audit("clear_data_attempt", { projectCount:Number(metrics.projectCount || 0) });
          const typed = prompt(`Data leegmaken verwijdert de huidige planning (${metrics.projectCount || 0} projecten). Typ exact DATA LEEGMAKEN om door te gaan.`);
          if(typed !== "DATA LEEGMAKEN") return UI.toast("Data leegmaken geblokkeerd; bestaande planning blijft veilig.");
          if(!confirm("Alle CWS Planning-data verwijderen? Deze actie kan niet ongedaan worden gemaakt.")) return;
          CWS.recovery?.createRecoverySnapshot?.("before_clear_all");
          CWS.clearAll();
          UI.toast("Data geleegd.");
          Router.loadApp("projecten");
        };

        window.CWS_AdminDataActions = {
          importExcel: () => CWS_ExcelImport.open?.(),
          demoData: runDemoData,
          clearData: runClearData,
        };

        window.addEventListener("message", event => {
          const trustedFrame = document.getElementById("appFrame")?.contentWindow;
          if(event.origin !== location.origin || !trustedFrame || event.source !== trustedFrame) return;
          const type = event?.data?.type;
          if(type === "cws_apps_menu") return AppsMenu.show();
          if(type === "cws_admin_import_excel") return window.CWS_AdminDataActions.importExcel();
          if(type === "cws_admin_demo_data") return window.CWS_AdminDataActions.demoData();
          if(type === "cws_admin_clear_data") return window.CWS_AdminDataActions.clearData();
        });
      }catch(error){
        console.error("Boot failed", error);
        Router.showBootError?.(String(error.message || error));
        const warning = document.getElementById("storageWarning");
        warning.hidden = false;
        warning.textContent = "De planning kon niet worden geladen. Probeer opnieuw of open Meldingen voor herstel.";
        document.body.dataset.cwsBootError = "true";
      }
    })();
