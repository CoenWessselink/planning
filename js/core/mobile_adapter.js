const CWS_MobileAdapter = (() => {
  const DEVICE_CLASSES = ["is-mobile", "is-tablet", "is-desktop", "is-touch"];
  const RESPONSIVE_STYLESHEETS = [
    { marker:"r02", href:"css/r02.css?v=20261203-language-complete2", attr:"cwsR02VisualSystem" }
  ];
  let resizeQueued = false;
  let frameObserver = null;

  function profile(width = window.innerWidth) {
    if (width <= 430) return { family:"mobile", viewport:"mobile-small" };
    if (width <= 767) return { family:"mobile", viewport:"mobile-wide" };
    if (width <= 899) return { family:"tablet", viewport:"tablet-portrait" };
    if (width <= 1199) return { family:"tablet", viewport:"tablet-landscape" };
    return { family:"desktop", viewport:"desktop" };
  }

  function isTouchDevice(targetWindow = window) {
    return Boolean(targetWindow.matchMedia?.("(pointer: coarse)")?.matches || targetWindow.navigator?.maxTouchPoints > 0);
  }

  function applyClasses(doc, width = window.innerWidth, touch = isTouchDevice()) {
    if (!doc?.body || !doc.documentElement) return;
    const current = profile(width);
    [doc.documentElement, doc.body].forEach(node => {
      for(const name of DEVICE_CLASSES)node.classList.toggle(name,name==='is-touch'?touch:name===`is-${current.family}`);
      if(node.dataset.cwsViewport!==current.viewport)node.dataset.cwsViewport = current.viewport;
      if(node.dataset.cwsV100VisualSystem!=="true")node.dataset.cwsV100VisualSystem = "true";
    });
  }

  function ensureStylesheet(doc) {
    if (!doc?.head || /^about:(?:blank|srcdoc)(?:[?#]|$)/.test(String(doc.URL || ""))) return;
    RESPONSIVE_STYLESHEETS.forEach(sheet => {
      const selector = `link[data-cws-${sheet.marker}-stylesheet="true"]`;
      if (doc.querySelector(selector) || doc.querySelector('link[href*="css/r02.css"]')) return;
      const link = doc.createElement("link");
      link.rel = "stylesheet";
      link.href = new URL(sheet.href, document.baseURI).href;
      link.dataset[`cws${sheet.marker.toUpperCase()}Stylesheet`] = "true";
      link.dataset[sheet.attr] = "true";
      doc.head.appendChild(link);
    });
  }

  function improveAccessibility(doc) {
    doc.querySelectorAll(".modal, .dialog, .drawer, .cws-modal").forEach(dialog => {
      if (!dialog.hasAttribute("role")) dialog.setAttribute("role", "dialog");
      if (!dialog.hasAttribute("aria-modal")) dialog.setAttribute("aria-modal", "true");
    });
    doc.querySelectorAll("button").forEach(button => {
      if (button.getAttribute("aria-label") || button.textContent.trim()) return;
      const title = button.getAttribute("title");
      if (title) button.setAttribute("aria-label", title);
    });
  }

  function markScrollContainers(doc) {
    doc.querySelectorAll([
      ".table-wrap", ".tablewrap", ".matrix-wrap", ".heatmap-wrap",
      ".board-wrap", ".rep-right", ".assign-right", ".pb-right",
      ".tabs", ".tabs360", ".toolbar", ".buttonbar", ".filterbar"
    ].join(",")).forEach(element => element.classList.add("v100-scroll-container"));
  }

  function enhanceDocument(doc, width = window.innerWidth) {
    if (!doc?.body) return;
    ensureStylesheet(doc);
    applyClasses(doc, width, isTouchDevice());
    markScrollContainers(doc);
    improveAccessibility(doc);
    doc.body.classList.add("cws-responsive-frame");
  }

  function enhanceFrame() {
    const frame = document.getElementById("appFrame");
    if (!frame?.contentDocument) return;
    try {
      enhanceDocument(frame.contentDocument, window.innerWidth);
      if (!frameObserver) {
        frameObserver = new MutationObserver(records => {
          // Updating a drag label or live total adds only text. Re-scanning
          // every control and toggling all responsive classes for that text
          // forces a full-chart style/layout pass on every animation frame.
          if(!records.some(record=>Array.from(record.addedNodes).some(node=>node.nodeType===1&&node.isConnected)))return;
          if (resizeQueued) return;
          resizeQueued = true;
          requestAnimationFrame(() => {
            resizeQueued = false;
            try { enhanceDocument(frame.contentDocument, window.innerWidth); } catch {}
          });
        });
      }
      frameObserver.disconnect();
      const frameBody = frame.contentDocument?.body;
      if(frameBody instanceof Node) frameObserver.observe(frameBody, { childList:true, subtree:true });
    } catch {}
  }

  function apply() {
    applyClasses(document);
    ensureStylesheet(document);
    enhanceFrame();
  }

  function queueApply() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      apply();
    });
  }

  function bind() {
    apply();
    window.addEventListener("resize", queueApply, { passive:true });
    window.addEventListener("orientationchange", queueApply, { passive:true });
    document.getElementById("appFrame")?.addEventListener("load", () => requestAnimationFrame(enhanceFrame));
    document.addEventListener("cws:appchange", () => setTimeout(enhanceFrame, 60));
  }

  return { bind, apply, enhanceDocument, profile };
})();
