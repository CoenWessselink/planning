var CWSL = (typeof window!=="undefined"&&window.CWSLocale) || {t:s=>s,html:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),text:(s,...v)=>typeof s==="string"?s:s.reduce((a,p,i)=>a+(i?String(v[i-1]??""):"")+p,""),locale:()=>"nl-NL",get:()=>"nl",url:s=>s};
/* Shared, read-only print preview. Rendering and printing use the same document. */
(() => {
  "use strict";
  if (window.CWS_PrintWorkflow) return;
  let active = null;
  const paperSizes = Object.freeze({A4:Object.freeze([210,297]),A3:Object.freeze([297,420]),A2:Object.freeze([420,594]),A1:Object.freeze([594,841]),A0:Object.freeze([841,1189])});
  const paperOptions = Object.freeze(Object.keys(paperSizes).map(value => Object.freeze({value,label:value})));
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
      #cwsPrintDialog{box-sizing:border-box;width:min(1180px,96vw);max-width:96vw;height:min(860px,94vh);max-height:94vh;padding:0;border:1px solid #cbd8e6;border-radius:12px;background:#fff;color:#142b44;box-shadow:0 20px 70px #142b4440;font:14px Arial,"Liberation Sans",sans-serif;overflow:hidden}
      #cwsPrintDialog::backdrop{background:#10263e88}
      #cwsPrintDialog *{box-sizing:border-box}
      #cwsPrintDialog .print-workflow{height:100%;display:flex;flex-direction:column;min-height:0}
      #cwsPrintDialog header{padding:18px 22px 14px;border-bottom:1px solid #d6e4ef;display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
      #cwsPrintDialog h2{font-size:20px;line-height:1.3;margin:0 0 5px}
      #cwsPrintDialog p{margin:0;color:#52677d;font-size:13px;line-height:1.45}
      #cwsPrintDialog .print-content{display:grid;grid-template-columns:255px minmax(0,1fr);flex:1;min-height:0}
      #cwsPrintDialog .print-options{padding:20px;overflow:auto;border-right:1px solid #d6e4ef;display:flex;flex-direction:column;gap:16px;background:#f7f9fc}
      #cwsPrintDialog label{display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:700;color:#142b44}
      #cwsPrintDialog select,#cwsPrintDialog input[type="date"]{width:100%;min-height:38px;padding:8px;border:1px solid #bdcddd;border-radius:6px;background:white;color:#142b44;font:13px Arial,"Liberation Sans",sans-serif}
      #cwsPrintDialog .print-field[hidden]{display:none!important}
      #cwsPrintDialog .print-field-help{font-size:11px;font-weight:400;line-height:1.4;color:#52677d}
      #cwsPrintDialog .print-field-checkbox{display:grid;grid-template-columns:18px 1fr;align-items:start;font-weight:400;line-height:1.4}
      #cwsPrintDialog .print-field-checkbox input{grid-column:1;grid-row:1;margin:2px 0;accent-color:#176be8}
      #cwsPrintDialog .print-field-checkbox .print-field-caption{grid-column:2;grid-row:1}
      #cwsPrintDialog .print-field-checkbox .print-field-help{grid-column:2}
      #cwsPrintDialog select:disabled,#cwsPrintDialog input:disabled{background:#edf1f6;color:#62758b;cursor:default}
      #cwsPrintDialog .print-remember{display:flex;flex-direction:row;align-items:flex-start;font-weight:400;line-height:1.4}
      #cwsPrintDialog .print-remember input{margin:2px 2px 0 0;accent-color:#176be8}
      #cwsPrintDialog .print-preview-wrap{display:flex;flex-direction:column;min-width:0;min-height:0;padding:16px;background:#e8eef5;gap:10px}
      #cwsPrintDialog .print-preview-label{font-size:12px;color:#52677d;display:flex;justify-content:space-between;gap:8px}
      #cwsPrintDialog .print-preview-viewport{position:relative;flex:1;min-width:0;min-height:120px;overflow:hidden;background:#dfe7ef}
      #cwsPrintDialog iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:1px solid #bacbdc;background:white;border-radius:2px;transform-origin:top left}
      #cwsPrintDialog footer{padding:14px 20px;border-top:1px solid #d6e4ef;display:flex;align-items:center;justify-content:space-between;gap:16px}
      #cwsPrintDialog .print-footer-actions{display:flex;gap:8px;flex-shrink:0}
      #cwsPrintDialog button{font:700 13px Arial,"Liberation Sans",sans-serif;border:1px solid #bdcddd;border-radius:6px;padding:9px 13px;min-height:36px;background:white;color:#142b44;cursor:pointer;white-space:nowrap}
      #cwsPrintDialog button.print-primary{background:#176be8;color:white;border-color:#176be8}
      #cwsPrintDialog button:disabled{opacity:.55;cursor:wait}
      #cwsPrintDialog button:focus-visible,#cwsPrintDialog select:focus-visible,#cwsPrintDialog input:focus-visible{outline:3px solid #8ebaf6;outline-offset:2px}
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
    const frame = element("iframe"); frame.id = id; frame.title = title || CWSL.t("Afdruk");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1200px;height:850px;border:0;pointer-events:none";
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    doc.open(); doc.write(html); doc.close();
    try {await waitForAssets(doc); validate();} catch (error) {frame.remove(); throw error;}
    // Keep the actual output available while the system print window is open.
    frame.contentWindow.addEventListener("afterprint", () => setTimeout(() => frame.remove(), 1000), {once:true});
    setTimeout(() => frame.remove(), 300000);
    try {window.UI?.printFrame ? window.UI.printFrame(frame) : frame.contentWindow.print();} catch (error) {frame.remove(); throw error;}
    return true;
  }
  function open(config) {
    if (typeof config?.render !== "function") throw new Error(CWSL.t("Afdrukvoorbeeld ontbreekt."));
    active?.close(); installStyle();
    const owner = config.companyId ?? companyId(), storageKey = `cws.print.r07.${owner}.${config.key || "overview"}`;
    if (companyId() !== owner) throw new Error(CWSL.t("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw."));
    const fields = config.fields || [], values = {...config.defaults}, priorFocus = document.activeElement;
    let remembered = {};
    try { remembered = JSON.parse(localStorage.getItem(storageKey) || "{}"); } catch (_) {}
    if (!remembered || typeof remembered !== "object" || Array.isArray(remembered)) remembered = {};
    const resolve = value => typeof value === "function" ? value({...values}) : value;
    const initialValue = (field, preferred) => {
      if (field.type === "checkbox") return preferred === true || preferred === "true";
      if (field.type === "date") return String(preferred ?? "");
      const available = (field.options || []).map(option => String(option.value));
      if (!available.length) throw new Error(CWSL.text`Afdrukkeuzes ontbreken voor ${field.label || field.key}.`);
      const fallback = String(config.defaults?.[field.key]);
      return available.includes(String(preferred)) ? String(preferred) : available.includes(fallback) ? fallback : available[0];
    };
    for (const field of fields) {
      const preferred = field.persist === false ? values[field.key] : remembered[field.key] ?? values[field.key];
      values[field.key] = initialValue(field, preferred);
    }
    const dialog = element("dialog"); dialog.id = "cwsPrintDialog"; dialog.setAttribute("aria-labelledby", "cwsPrintTitle");
    const shell = element("div", undefined, "print-workflow"), header = element("header"), heading = element("div");
    const title = element("h2", config.title || CWSL.t("Afdrukken")); title.id = "cwsPrintTitle";
    const description = element("p", resolve(config.description) || CWSL.t("Kies de instellingen en controleer het voorbeeld.")); description.id = "cwsPrintDescription";
    heading.append(title, description);
    const closeButton = element("button", CWSL.t("Sluiten ×")); closeButton.type = "button"; closeButton.setAttribute("aria-label", CWSL.t("Afdrukvoorbeeld sluiten"));
    header.append(heading, closeButton);
    const content = element("div", undefined, "print-content"), controls = element("div", undefined, "print-options");
    const previewWrap = element("div", undefined, "print-preview-wrap"), previewLabel = element("div", undefined, "print-preview-label");
    const stateLabel = element("span", CWSL.t("Voorbeeld voorbereiden…")); stateLabel.id = "cwsPrintStatus"; stateLabel.setAttribute("role", "status");
    previewLabel.append(element("strong", CWSL.t("Afdrukvoorbeeld")), stateLabel);
    const preview = element("iframe"); preview.id = "cwsPrintPreview"; preview.title = CWSL.t("Afdrukvoorbeeld"); preview.setAttribute("sandbox", "allow-same-origin");
    const previewViewport = element("div", undefined, "print-preview-viewport");
    previewViewport.append(preview); previewWrap.append(previewLabel, previewViewport); content.append(controls, previewWrap);
    const footer = element("footer"), actions = element("div", undefined, "print-footer-actions");
    const cancel = element("button", CWSL.t("Annuleren")), print = element("button", CWSL.t("Afdrukken / PDF"), "print-primary"); print.id = "cwsPrintConfirm"; print.disabled = true;
    actions.append(cancel, print);
    footer.append(element("p", CWSL.t("Kies hierna je printer of ‘Opslaan als PDF’ in het afdrukvenster.")), actions);
    shell.append(header, content, footer); dialog.append(shell); document.body.append(dialog);
    let sequence = 0, currentHtml = "", closed = false, printing = false, rendering = Promise.resolve(), resizeObserver;
    const fieldControls = new Map();
    const syncControls = () => {
      for (const field of fields) {
        const nodes = fieldControls.get(field.key);
        if (!nodes) continue;
        const visible = field.visibleWhen === undefined || !!resolve(field.visibleWhen);
        nodes.label.hidden = !visible;
        nodes.control.disabled = !visible || !!resolve(field.disabledWhen);
        if (field.type === "date") {
          nodes.control.min = String(resolve(field.min) || "");
          nodes.control.max = String(resolve(field.max) || "");
        }
        const helpText = String(resolve(field.help) || "");
        nodes.help.textContent = helpText; nodes.help.hidden = !helpText;
      }
    };
    const fitPreview = () => {
      const width = previewViewport.clientWidth, height = previewViewport.clientHeight;
      if (closed || !width || !height) return;
      const paper = paperSizes[values.paper] || paperSizes.A3;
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
      const version = ++sequence; currentHtml = ""; print.disabled = true; stateLabel.className = ""; stateLabel.textContent = CWSL.t("Voorbeeld voorbereiden…");
      syncControls();
      description.textContent = resolve(config.description) || CWSL.t("Kies de instellingen en controleer het voorbeeld.");
      rendering = Promise.resolve().then(() => {
        if (companyId() !== owner) throw new Error(CWSL.t("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw."));
        return config.render({...values});
      }).then(result => {
        if (closed || version !== sequence) return;
        if (companyId() !== owner) throw new Error(CWSL.t("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw."));
        const html = typeof result === "string" ? result : result?.html;
        if (typeof html !== "string" || !html.trim()) throw new Error(CWSL.t("Het afdrukvoorbeeld is leeg."));
        currentHtml = html; preview.srcdoc = html; fitPreview();
        if (result?.description !== undefined) description.textContent = String(result.description);
        stateLabel.textContent = result?.summary || CWSL.t("Voorbeeld gereed"); print.disabled = printing;
      }).catch(error => {
        if (closed || version !== sequence) return;
        currentHtml = ""; preview.srcdoc = ""; print.disabled = true;
        stateLabel.textContent = error.message || CWSL.t("Afdrukvoorbeeld kon niet worden gemaakt."); stateLabel.className = "print-error";
      });
      return rendering;
    };
    for (const field of fields) {
      const label = element("label", field.type === "checkbox" ? undefined : field.label, field.type === "checkbox" ? "print-field print-field-checkbox" : "print-field"), control = element(["date","checkbox"].includes(field.type) ? "input" : "select");
      label.setAttribute("data-print-field", field.key); control.name = field.key; control.id = `cwsPrint-${field.key}`;
      if (field.type === "date") control.type = "date";
      else if (field.type === "checkbox") { control.type = "checkbox"; control.checked = values[field.key]; }
      else for (const option of field.options) { const opt = element("option", option.label); opt.value = option.value; control.append(opt); }
      control.value = values[field.key];
      const change = () => {
        const value = field.type === "checkbox" ? control.checked : control.value;
        if (control.disabled || values[field.key] === value) return;
        values[field.key] = value; update();
      };
      control.addEventListener("change", change);
      if (field.type === "date") control.addEventListener("input", change);
      const help = element("span", "", "print-field-help"); help.id = `cwsPrint-${field.key}-help`;
      if (field.help) control.setAttribute("aria-describedby", help.id);
      if (field.type === "checkbox") label.append(control, element("span", field.label, "print-field-caption"), help);
      else label.append(control, help);
      controls.append(label); fieldControls.set(field.key, {label, control, help});
    }
    const rememberLabel = element("label", undefined, "print-remember"), remember = element("input"); remember.type = "checkbox"; remember.checked = true; remember.id = "cwsPrintRemember";
    rememberLabel.append(remember, element("span", CWSL.t("Opmaakinstellingen onthouden voor dit overzicht"))); controls.append(rememberLabel);
    const reset = element("button", CWSL.t("Standaardinstellingen")); reset.type = "button";
    reset.onclick = () => {
      try { localStorage.removeItem(storageKey); } catch (_) {}
      for (const field of fields) {
        values[field.key] = initialValue(field, config.defaults?.[field.key]);
        const control = fieldControls.get(field.key).control;
        if (field.type === "checkbox") control.checked = values[field.key];
        else control.value = values[field.key];
      }
      update();
    };
    controls.append(reset);
    closeButton.onclick = cancel.onclick = close; dialog.addEventListener("cancel", event => {event.preventDefault(); close();});
    print.onclick = async () => {
      if (!currentHtml || closed || printing) return;
      const printedSequence = sequence, printedHtml = currentHtml, printedValues = {...values};
      printing = true; print.disabled = true;
      try {
        if (companyId() !== owner) throw new Error(CWSL.t("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw."));
        try {
          if (remember.checked) { const saved = {}; for (const field of fields) if (field.persist !== false) saved[field.key] = printedValues[field.key]; localStorage.setItem(storageKey, JSON.stringify(saved)); }
          else localStorage.removeItem(storageKey);
        } catch (_) { /* Private browsing may disable preference storage; printing still works. */ }
        if (config.beforePrint) await config.beforePrint(printedHtml, printedValues);
        const validate = () => {
          if (closed || companyId() !== owner) throw new Error(CWSL.t("De bedrijfskeuze is gewijzigd. Open de afdruk opnieuw."));
          if (sequence !== printedSequence) throw new Error(CWSL.t("De afdrukinstellingen zijn gewijzigd. Controleer het nieuwe voorbeeld en druk opnieuw af."));
        };
        validate();
        await printDocument(printedHtml, config.title, config.outputId, validate);
        stateLabel.textContent = CWSL.t("Afdrukvenster geopend");
      } catch (error) {if (!closed && sequence === printedSequence) {stateLabel.textContent = error.message; stateLabel.className = "print-error";}}
      finally {printing = false; if (!closed) print.disabled = !currentHtml;}
    };
    active = {dialog, close, getValues:() => ({...values}), getHtml:() => currentHtml, ready:() => rendering};
    preview.addEventListener("load", fitPreview);
    if (typeof window.ResizeObserver === "function") { resizeObserver = new window.ResizeObserver(fitPreview); resizeObserver.observe(previewViewport); }
    dialog.showModal(); fitPreview(); update(); controls.querySelector("select")?.focus();
    return active;
  }
  window.CWS_PrintWorkflow = Object.freeze({open, printDocument, paperSizes, paperOptions});
})();
