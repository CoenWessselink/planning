var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* Reuse the canonical settings editors without navigating away from Gantt. */
(() => {
  "use strict";
  const targets = {
    afdelingen: { title: CWSL.t("Afdelingen"), subtitle: CWSL.t("Beheer actieve afdelingen. Bestaande planning en uren blijven behouden."), file: "laag10_instellingen.html" },
    taken: { title: CWSL.t("Standaard taken"), subtitle: CWSL.t("Beheer templates met fasen, taken, afdelingen en afhankelijkheden."), file: "laag10_instellingen.html" },
    kalender: { title: CWSL.t("Niet werkbare dagen"), subtitle: CWSL.t("Werkweek, feestdagen en datumuitzonderingen voor het bedrijf."), file: "laag10_nietwerkbaredagen.html" }
  };
  let active = null;
  function open(key, { onClose, onSelect } = {}) {
    const target = targets[key];
    if (!target) return null;
    let host = window;
    try { if (window.parent !== window && window.parent.location.origin === location.origin) host = window.parent; } catch { return null; }
    const ui = host.CWS_UI || host.UI;
    if (!host.CWS?.hasPermission?.("admin_settings")) {
      ui?.toast?.("Alleen een beheerder kan deze instellingen wijzigen.");
      return null;
    }
    if (!ui?.openModal) return null;
    active?.close();
    const content = host.document.createElement("div"), frame = host.document.createElement("iframe");
    content.style.cssText = "height:min(75dvh,900px);min-height:220px;position:relative;";
    frame.title = target.title;
    frame.tabIndex = 0;
    frame.dataset.planningSettings = key;
    frame.style.cssText = "display:block;width:100%;height:100%;border:0;background:transparent;";
    const url = new URL(target.file, document.baseURI);
    url.searchParams.set("popup", key);
    url.searchParams.set("v", "20261203-gantt-controls");
    content.append(frame);
    const dialog = ui.openModal({
      title: target.title,
      subtitle: target.subtitle,
      contentEl: content,
      actions: [{ label: CWSL.t("Sluiten") }],
      onClose: () => {
        if (active === dialog) active = null;
        frame.remove();
        // The shell restores focus to appFrame on its next animation frame.
        // Return to the originating button after that restoration has completed.
        host.requestAnimationFrame(() => host.requestAnimationFrame(() => onClose?.()));
      }
    });
    active = dialog;
    dialog.modal.classList.add("cws-planning-settings-dialog");
    dialog.modal.setAttribute("aria-label", target.title);
    dialog.modal.style.width = "min(1500px,96vw)";
    dialog.modal.style.maxHeight = "calc(100dvh - 24px)";
    dialog.body.style.padding = "0 12px";
    dialog.body.style.overflow = "hidden";
    frame.cwsSettingsPopupKey = key;
    if(key==="taken" && onSelect)frame.cwsSelectTemplate=(id,entry)=>{
      if(onSelect(id,entry)===true)dialog.close();
    };
    frame.cwsCloseDialog = () => dialog.close();
    frame.addEventListener("load", () => {
      try {
        const editor = frame.contentWindow;
        if (key !== "kalender" && !editor.CWS_Settings?.openPopup?.(key)) throw new Error(CWSL.t("De instellingen konden niet worden geopend."));
        frame.focus();
      } catch (error) {
        const notice = host.document.createElement("p");
        notice.setAttribute("role", "alert");
        notice.textContent = error.message || CWSL.t("De instellingen konden niet worden geopend. Sluit dit venster en probeer opnieuw.");
        content.replaceChildren(notice);
      }
    }, { once: true });
    frame.src = url.href;
    return dialog;
  }
  window.addEventListener("pagehide", () => active?.close());
  window.CWSPlanningSettingsDialog = { open };
})();
