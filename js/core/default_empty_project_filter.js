/* Visual input hints only. Each module owns its filters and remembered context. */
const CWS_DefaultEmptyProjectFilter = (() => {
  let bound = false;

  function enhanceFrame() {
    const frame = document.getElementById("appFrame");
    try {
      const doc = frame?.contentDocument;
      if(!doc?.body) return;
      doc.querySelectorAll("#search,#mobileProjectSearch,#fuzzyQ,#projectSearch").forEach(input => {
        input.autocomplete = "off";
      });
      const ganttSearch = doc.getElementById("projectSearch");
      if(ganttSearch && !ganttSearch.placeholder) {
        ganttSearch.placeholder = "Zoek projectnummer, naam of opdrachtgever...";
      }
    } catch (_) {}
  }

  function bind() {
    if(bound) return;
    bound = true;
    document.getElementById("appFrame")?.addEventListener("load", enhanceFrame);
    enhanceFrame();
  }

  return { bind, enhanceFrame };
})();
