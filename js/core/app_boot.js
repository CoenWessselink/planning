var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
    (async()=>{
      try{
        await window.CWSLocale?.ready();
        await window.CWSCompany?.initialize();
        CWS_Shell.bind();
        window.CWSCompany?.mount();
        if (!window.CWSCompany?.planningOnly?.()) {
          AppsMenu.render();
          AppsMenu.bind();
          CWS_ExcelImport.bind();
          CWS_GlobalSearch.bind();
        }
        CWS_MobileAdapter.bind();
        Router.boot();
        CWS_Responsive.bind();
        CWS_DefaultEmptyProjectFilter.bind();
        document.body.dataset.cwsShellReady = "true";

        await CWS.init();

        const languageBefore=window.CWSLocale?.get();
        const settings=CWS.getState().settings||{},storedLocale=settings.datasets?.locale;
        const legacyLocale=storedLocale?.byId?.[storedLocale?.order?.[0]]||storedLocale||{};
        await window.CWSLocale?.usePreferenceAsync(settings.preferences?.language||legacyLocale.language);
        if(languageBefore!==window.CWSLocale?.get()){
          // Source constants are evaluated at boot. Reload once after resolving
          // a legacy company preference so shell and iframe agree from the start.
          location.replace(window.CWSLocale.url(location.href));return;
        }

        const refreshStatus = CWS_Shell.refreshStatus;

        refreshStatus();
        CWS.subscribe(refreshStatus);
        window.CWSCompany?.refreshNavigation?.();
        CWS_Responsive.ensureBottomNav();
        if (!window.CWSCompany?.planningOnly?.()) AppsMenu.render();
        Router.markReady();
        document.body.dataset.cwsReady = "true";
        window.CWSDemo?.mount?.();
        window.CWSOffline?.start();

        const runDemoData = () => {
          if(!CWS.hasPermission("admin_settings")){
            CWS.audit("demo_data_attempt_blocked", { reason:"permission", role:CWS.getState().user?.role || "unknown" });
            return UI.toast(CWSL.t("Alleen een beheerder kan demo data laden."));
          }
          const metrics = CWS.getStateMetrics?.() || {};
          CWS.audit("demo_data_attempt", { projectCount:Number(metrics.projectCount || 0) });
          const typed = prompt(CWSL.text`Demo data vervangt de huidige planning (${metrics.projectCount || 0} projecten). Typ exact DEMO OVERSCHRIJVEN om door te gaan.`);
          if(typed !== "DEMO OVERSCHRIJVEN") return UI.toast(CWSL.t("Demo data geblokkeerd; bestaande planning blijft veilig."));
          CWS.recovery?.createRecoverySnapshot?.("before_demo_reset");
          CWS.resetDemo();
          UI.toast(CWSL.t("Demo data geladen."));
          setTimeout(()=>Router.loadApp("projecten"), 80);
        };

        const runClearData = async () => {
          if(!CWS.hasPermission("admin_settings")){
            CWS.audit("clear_data_attempt_blocked", { reason:"permission", role:CWS.getState().user?.role || "unknown" });
            return UI.toast(CWSL.t("Alleen een beheerder kan alle data wissen."));
          }
          const metrics = CWS.getStateMetrics?.() || {};
          CWS.audit("clear_data_attempt", { projectCount:Number(metrics.projectCount || 0) });
          const typed = prompt(CWSL.text`Data leegmaken verwijdert de huidige planning (${metrics.projectCount || 0} projecten). Typ exact DATA LEEGMAKEN om door te gaan.`);
          if(typed !== "DATA LEEGMAKEN") return UI.toast(CWSL.t("Data leegmaken geblokkeerd; bestaande planning blijft veilig."));
          if(!await UI.confirmDelete({message:CWSL.t("Alle CWS Planning-data verwijderen? Deze actie kan niet ongedaan worden gemaakt.")})||!CWS.hasPermission("admin_settings"))return;
          CWS.recovery?.createRecoverySnapshot?.("before_clear_all");
          CWS.clearAll();
          UI.toast(CWSL.t("Data geleegd."));
          Router.loadApp("projecten");
        };

        window.CWS_AdminDataActions = {
          importExcel: () => CWS_ExcelImport.open?.({legacy:true}),
          demoData: runDemoData,
          clearData: runClearData,
        };

        window.addEventListener("message", event => {
          const trustedFrame = document.getElementById("appFrame")?.contentWindow;
          if(event.origin !== location.origin || !trustedFrame || event.source !== trustedFrame) return;
          if (window.CWSCompany?.planningOnly?.()) return;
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
        warning.textContent = CWSL.t("De planning kon niet worden geladen. Probeer opnieuw of open Meldingen voor herstel.");
        document.body.dataset.cwsBootError = "true";
      }
    })();
