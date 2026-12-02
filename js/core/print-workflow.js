/* Shared, read-only print preview. Rendering and printing use the same document. */
(() => {
  "use strict";
  if (window.CWS_PrintWorkflow) return;
  let active = null;
  const companyId = () => {
    try { return String((window.CWSCompany || window.parent?.CWSCompany)?.get?.()?.companyId || "local"); }
    catch (_) { return "local"; }
  };
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function installStyle() {
    if (document.getElementById("cwsPrintWorkflowStyle")) return;
    const style = element("style"); style.id = "cwsPrintWorkflowStyle";
    style.textContent = `
      #cwsPrintDialog{box-sizing:border-box;width:min(1180px,96vw);max-width:96vw;height:min(860px,94vh);max-height:94vh;padding:0;border:1px solid #cbd8e6;border-radius:12px;background:#fff;color:#142b44;box-shadow:0 20px 70px #142b4440;font:14px Arial,sans-serif;overflow:hidden}
      #cwsPrintDialog::backdrop{background:#10263e88}
      #cwsPrintDialog *{box-sizing:border-box}
      #cwsPrintDialog .print-workflow{height:100%;display:flex;flex-direction:column;min-height:0}
      #cwsPrintDialog header{padding:18px 22px 14px;border-bottom:1px solid #d6e4ef;display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
      #cwsPrintDialog h2{font-size:20px;line-height:1.3;margin:0 0 5px}
      #cwsPrintDialog p{margin:0;color:#52677d;font-size:13px;line-height:1.45}
      #cwsPrintDialog .print-content{display:grid;grid-template-columns:255px minmax(0,1fr);flex:1;min-height:0}
      #cwsPrintDialog .print-options{padding:20px;overflow:auto;border-right:1px solid #d6e4ef;display:flex;flex-direction:column;gap:16px;background:#f7f9fc}
      #cwsPrintDialog label{display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:700;color:#142b44}
      #cwsPrintDialog select{width:100%;min-height:38px;padding:8px;border:1px solid #bdcddd;border-radius:6px;background:white;color:#142b44;font:13px Arial,sans-serif}
      #cwsPrintDialog .print-remember{display:flex;flex-direction:row;align-items:flex-start;font-weight:400;line-height:1.4}
      #cwsPrintDialog .print-remember input{margin:2px 2px 0 0;accent-color:#176be8}
      #cwsPrintDialog .print-preview-wrap{display:flex;flex-direction:column;min-width:0;min-height:0;padding:16px;background:#e8eef5;gap:10px}
      #cwsPrintDialog .print-preview-label{font-size:12px;color:#52677d;display:flex;justify-content:space-between;gap:8px}
      #cwsPrintDialog .print-preview-viewport{position:relative;flex:1;min-width:0;min-height:120px;overflow:hidden;background:#dfe7ef}
      #cwsPrintDialog iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:1px solid #bacbdc;background:white;border-radius:2px;transform-origin:top left}
      #cwsPrintDialog footer{padding:14px 20px;border-top:1px solid #d6e4ef;display:flex;align-items:center;justify-content:space-between;gap:16px}
      #cwsPrintDialog .print-footer-actions{display:flex;gap:8px;flex-shrink:0}
      #cwsPrintDialog button{font:700 13px Arial,sans-serif;border:1px solid #bdcddd;border-radius:6px;padding:9px 13px;min-height:36px;background:white;color:#142b44;cursor:pointer;white-space:nowrap}
      #cwsPrintDialog button.print-primary{background:#176be8;color:white;border-color:#176be8}
      #cwsPrintDialog button:disabled{opacity:.55;cursor:wait}
      #cwsPrintDialog button:focus-visible,#cwsPrintDialog select:focus-visible{outline:3px solid #8ebaf6;outline-offset:2px}
      #cwsPrintDialog .print-error{color:#b92727}
      @media(max-width:700px){#cwsPrintDialog{width:98vw;max-width:98vw;height:96vh;max-height:96vh}#cwsPrintDialog header{padding:12px}#cwsPrintDialog .print-content{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}#cwsPrintDialog .print-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:12px;max-height:220px;border-right:0;border-bottom:1px solid #d6e4ef}#cwsPrintDialog .print-remember{grid-column:1/-1}#cwsPrintDialog .print-preview-wrap{padding:9px}#cwsPrintDialog footer{padding:10px;flex-wrap:wrap}#cwsPrintDialog footer p{font-size:11px}#cwsPrintDialog .print-footer-actions{margin-left:auto}}
    `;
    document.head.appendChild(style);
  }
  async function waitForAssets(doc) {
    if (doc.fonts?.ready) await doc.fonts.ready;
    await Promise.all([...doc.images].map(img => img.complete ? Promise.resolve() : new Promise(resolve => {
      img.addEventListener("load", resolve, {once:true}); img.addEventListener("error", resolve, {once:true}); setTimeout(resolve, 3000);
    })));
  }
  async function printDocument(html, title, id = "cwsPrintOutput", validate = () => {}) {
    document.getElementById(id)?.remove();
    const frame = element("iframe"); frame.id = id; frame.title = title || "Afdruk";
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1200px;height:850px;border:0;pointer-events:none";
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    doc.open(); doc.write(html); doc.close();
    try {await waitForAssets(doc); validate();} catch (error) {frame.remove(); throw error;}
    // Keep the actual output available while the system print window is open.
    frame.contentWindow.addEventListener("afterprint", () => setTimeout(() => frame.remove(), 1000), {once:true});
    setTimeout(() => frame.remove(), 300000);
    frame.contentWindow.focus();
    try {frame.contentWindow.print();} catch (error) {frame.remove(); throw error;}
    return true;
  }
  function open(config) {
    if (typeof config?.render !== "function") throw new Error("Afdrukvoorbeeld ontbreekt.");
    active?.close(); installStyle();
    const owner = config.companyId ?? companyId(), storageKey = `cws.print.r07.${owner}.${config.key || "overview"}`;
    if (companyId() !== owner) throw new Error("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw.");
    const fields = config.fields || [], values = {...config.defaults}, priorFocus = document.activeElement;
    let remembered = {};
    try { remembered = JSON.parse(localStorage.getItem(storageKey) || "{}"); } catch (_) {}
    for (const field of fields) {
      const available = field.options.map(option => String(option.value));
      const preferred = field.persist === false ? values[field.key] : remembered[field.key] ?? values[field.key];
      values[field.key] = available.includes(String(preferred)) ? String(preferred) : available[0];
    }
    const dialog = element("dialog"); dialog.id = "cwsPrintDialog"; dialog.setAttribute("aria-labelledby", "cwsPrintTitle");
    const shell = element("div", undefined, "print-workflow"), header = element("header"), heading = element("div");
    const title = element("h2", config.title || "Afdrukken"); title.id = "cwsPrintTitle";
    heading.append(title, element("p", config.description || "Kies de instellingen en controleer het voorbeeld."));
    const closeButton = element("button", "Sluiten ×"); closeButton.type = "button"; closeButton.setAttribute("aria-label", "Afdrukvoorbeeld sluiten");
    header.append(heading, closeButton);
    const content = element("div", undefined, "print-content"), controls = element("div", undefined, "print-options");
    const previewWrap = element("div", undefined, "print-preview-wrap"), previewLabel = element("div", undefined, "print-preview-label");
    const stateLabel = element("span", "Voorbeeld voorbereiden…"); stateLabel.id = "cwsPrintStatus"; stateLabel.setAttribute("role", "status");
    previewLabel.append(element("strong", "Afdrukvoorbeeld"), stateLabel);
    const preview = element("iframe"); preview.id = "cwsPrintPreview"; preview.title = "Afdrukvoorbeeld"; preview.setAttribute("sandbox", "allow-same-origin");
    const previewViewport = element("div", undefined, "print-preview-viewport");
    previewViewport.append(preview); previewWrap.append(previewLabel, previewViewport); content.append(controls, previewWrap);
    const footer = element("footer"), actions = element("div", undefined, "print-footer-actions");
    const cancel = element("button", "Annuleren"), print = element("button", "Afdrukken / PDF", "print-primary"); print.id = "cwsPrintConfirm"; print.disabled = true;
    actions.append(cancel, print);
    footer.append(element("p", "Kies hierna je printer of ‘Opslaan als PDF’ in het afdrukvenster."), actions);
    shell.append(header, content, footer); dialog.append(shell); document.body.append(dialog);
    let sequence = 0, currentHtml = "", closed = false, printing = false, rendering = Promise.resolve(), resizeObserver;
    const fitPreview = () => {
      const width = previewViewport.clientWidth, height = previewViewport.clientHeight;
      if (closed || !width || !height) return;
      const paper = {A4:[210,297],A3:[297,420],A2:[420,594],A1:[594,841],A0:[841,1189]}[values.paper] || [297,420];
      // Lay out at the real paper width, then scale only the iframe on screen.
      // The original HTML stays untouched for the actual printer/PDF output.
      const naturalWidth = Math.ceil(paper[values.orientation === "portrait" ? 0 : 1] * 96 / 25.4);
      const scale = Math.min(1, width / naturalWidth);
      preview.style.width = `${naturalWidth}px`;
      preview.style.height = `${height / scale}px`;
      preview.style.left = `${Math.max(0, (width - naturalWidth * scale) / 2)}px`;
      preview.style.transform = `scale(${scale})`;
      preview.setAttribute("data-preview-fit", "paper");
      preview.setAttribute("data-preview-scale", String(scale));
    };
    const close = () => {
      if (closed) return; closed = true; sequence++;
      resizeObserver?.disconnect();
      if (dialog.open) dialog.close(); dialog.remove();
      if (active?.dialog === dialog) active = null;
      if (priorFocus?.isConnected) priorFocus.focus();
    };
    const update = () => {
      const version = ++sequence; currentHtml = ""; print.disabled = true; stateLabel.className = ""; stateLabel.textContent = "Voorbeeld voorbereiden…";
      rendering = Promise.resolve().then(() => {
        if (companyId() !== owner) throw new Error("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw.");
        return config.render({...values});
      }).then(result => {
        if (closed || version !== sequence) return;
        if (companyId() !== owner) throw new Error("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw.");
        const html = typeof result === "string" ? result : result?.html;
        if (typeof html !== "string" || !html.trim()) throw new Error("Het afdrukvoorbeeld is leeg.");
        currentHtml = html; preview.srcdoc = html; fitPreview();
        stateLabel.textContent = result?.summary || "Voorbeeld gereed"; print.disabled = printing;
      }).catch(error => {
        if (closed || version !== sequence) return;
        currentHtml = ""; preview.srcdoc = ""; print.disabled = true;
        stateLabel.textContent = error.message || "Afdrukvoorbeeld kon niet worden gemaakt."; stateLabel.className = "print-error";
      });
      return rendering;
    };
    for (const field of fields) {
      const label = element("label", field.label), select = element("select"); select.name = field.key; select.id = `cwsPrint-${field.key}`;
      for (const option of field.options) { const opt = element("option", option.label); opt.value = option.value; select.append(opt); }
      select.value = values[field.key]; select.addEventListener("change", () => { values[field.key] = select.value; update(); });
      label.append(select); controls.append(label);
    }
    const rememberLabel = element("label", undefined, "print-remember"), remember = element("input"); remember.type = "checkbox"; remember.checked = true; remember.id = "cwsPrintRemember";
    rememberLabel.append(remember, element("span", "Instellingen onthouden voor dit overzicht")); controls.append(rememberLabel);
    const reset = element("button", "Standaardinstellingen"); reset.type = "button";
    reset.onclick = () => {
      try { localStorage.removeItem(storageKey); } catch (_) {}
      for (const field of fields) { values[field.key] = String(config.defaults?.[field.key] ?? field.options[0].value); controls.querySelector(`[name="${field.key}"]`).value = values[field.key]; }
      update();
    };
    controls.append(reset);
    closeButton.onclick = cancel.onclick = close; dialog.addEventListener("cancel", event => {event.preventDefault(); close();});
    print.onclick = async () => {
      if (!currentHtml || closed || printing) return;
      const printedSequence = sequence, printedHtml = currentHtml, printedValues = {...values};
      printing = true; print.disabled = true;
      try {
        if (companyId() !== owner) throw new Error("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw.");
        try {
          if (remember.checked) { const saved = {}; for (const field of fields) if (field.persist !== false) saved[field.key] = printedValues[field.key]; localStorage.setItem(storageKey, JSON.stringify(saved)); }
          else localStorage.removeItem(storageKey);
        } catch (_) { /* Private browsing may disable preference storage; printing still works. */ }
        if (config.beforePrint) await config.beforePrint(printedHtml, printedValues);
        const validate = () => {
          if (closed || companyId() !== owner) throw new Error("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw.");
          if (sequence !== printedSequence) throw new Error("De afdrukinstellingen zijn gewijzigd. Controleer het nieuwe voorbeeld en druk opnieuw af.");
        };
        validate();
        await printDocument(printedHtml, config.title, config.outputId, validate);
        stateLabel.textContent = "Afdrukvenster geopend";
      } catch (error) {if (!closed && sequence === printedSequence) {stateLabel.textContent = error.message; stateLabel.className = "print-error";}}
      finally {printing = false; if (!closed) print.disabled = !currentHtml;}
    };
    active = {dialog, close, getValues:() => ({...values}), getHtml:() => currentHtml, ready:() => rendering};
    preview.addEventListener("load", fitPreview);
    if (typeof window.ResizeObserver === "function") { resizeObserver = new window.ResizeObserver(fitPreview); resizeObserver.observe(previewViewport); }
    dialog.showModal(); fitPreview(); update(); controls.querySelector("select")?.focus();
    return active;
  }
  window.CWS_PrintWorkflow = Object.freeze({open, printDocument});
})();
