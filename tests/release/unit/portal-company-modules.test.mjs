import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const read = file => readFileSync(new URL("../../../js/" + file, import.meta.url), "utf8");
const portal = read("portal/portal.js");
const context = read("core/company_context.js");
const part = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

// Exercise the portal dialog and its PATCH callback without starting the session.
function fixture(lang = "nl") {
  let html, submit, saved;
  const controls = new Map();
  const control = (value, required = false) => ({value,required,listeners:new Map(),addEventListener(type,listener){this.listeners.set(type,listener);},input(value){this.value=value;this.listeners.get("input")?.({target:this});}});
  const sandbox = {
    window: { addEventListener() {} }, document: { readyState: "loading", addEventListener() {},querySelector(selector){return controls.get(selector)||null;} },
    URL, location: { href: "https://example.test/?lang=" + lang },
    session: null, context: { companyId: "qa", company: { moduleIds: ["*", "mijnwerk"] } },
    dialog(_title, markup, save) {
      html = markup; submit = save; controls.clear();
      for(const match of markup.matchAll(/<input\b([^>]*)>/g)){const id=/\bid="([^"]+)"/.exec(match[1])?.[1];if(id)controls.set("#"+id,control(/\bvalue="([^"]*)"/.exec(match[1])?.[1]||"",/\brequired(?:\s|$)/.test(match[1])));}
      for(const match of markup.matchAll(/<select\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)){const options=Array.from(match[2].matchAll(/<option value="([^"]*)"([^>]*)>/g));controls.set("#"+match[1],control((options.find(option=>/\bselected\b/.test(option[2]))||options[0])?.[1]||""));}
    },
    FormData: class { constructor(ids) { this.getAll = () => ids; } },
    api(_path, { body }) { saved = Array.from(body.moduleIds); },
    refreshSession() {}, render() {}, toast() {},
  };
  const ui = runInNewContext([
    read("core/locale.js"), read("core/locale-catalog.js"), read("portal/locale-catalog.js"),
    part(portal, "const L=window.CWSLocale", "let session = null"),
    part(portal, "function packageIncludesModule", "async function invitationView"),
    part(context, "function planningOnly", "function companyName"),
    "({ platformCompanyDialog, companyModules, moduleAllowed, visibleModuleCount })",
  ].join("\n"), sandbox);
  return {
    ...ui,
    company:sandbox.context.company,
    open(moduleIds, id = "qa", details = {}) { ui.platformCompanyDialog({ ...details,id,moduleIds }); return html; },
    control(id) { return controls.get("#field-"+id); },
    async save(ids) { await submit({}, ids); return saved; },
  };
}

const ids = html => Array.from(html.matchAll(/name="moduleIds" value="([^"]+)"/g), match => match[1]);
const checked = html => Array.from(html.matchAll(/name="moduleIds" value="([^"]+)" checked/g), match => match[1]);

test("Klantmenu en interne opties volgen de vrijgave van Planning in alle drie de talen", () => {
  for (const [lang, heading, internal, daily] of [
    ["nl", "Modules in het klantmenu", "Interne modules", "Dagplanning valt onder Capaciteit"],
    ["en", "Modules in the customer menu", "Internal modules", "Daily planning is part of Capacity"],
    ["de", "Module im Kundenmenü", "Interne Module", "Die Tagesplanung gehört zu Kapazität"],
  ]) {
    const ui = fixture(lang);
    const html = ui.open(["*"]);
    const dossier = ui.companyModules({ id: "qa", moduleIds: ["*"] });
    for (const view of [html, dossier]) {
      assert.ok(view.includes(heading) && view.includes(internal) && view.includes(daily));
    }
    const [menu, hidden] = html.split("<h3>" + internal + "</h3>");
    assert.deepEqual(ids(menu), ids(html).filter(ui.moduleAllowed));
    assert.equal(ids(hidden).length, 14);
    assert.equal(ui.moduleAllowed("capaciteit-dagplanning"), true);
    assert.equal(checked(menu).length, 4);
    assert.equal(dossier.split("<h3>" + internal + "</h3>")[0].match(/<span>/g).length, 4);
  }
});

test("Pakketvolgorde, wildcard, Mijn werk en de interne omgeving blijven behouden", async () => {
  const ui = fixture();
  const internal = ui.open(["*"], "internal");
  assert.ok(internal.includes("Beschikbare modules") && !internal.includes("Interne modules"));
  assert.equal(checked(internal).length, 19);
  assert.deepEqual(await ui.save(checked(internal)), ["*"]);

  const all = checked(ui.open(["*"]));
  assert.deepEqual(await ui.save(all), ["*"]);
  assert.deepEqual(await ui.save([...all, "mijnwerk"]), ["*", "mijnwerk"]);
  const subset = all.filter(id => id !== "dashboard");
  assert.deepEqual(await ui.save(subset), ids(internal).filter(id => subset.includes(id)));
  const withWork = checked(ui.open(["*", "mijnwerk"]));
  assert.equal(withWork.length, 19);
  assert.deepEqual(await ui.save(withWork.filter(id => id !== "mijnwerk")), ["*"]);
  assert.deepEqual(await ui.save(checked(ui.open(["dashboard", "gantt"]))), ["dashboard", "gantt"]);
});

test("Projectuitnodigingen bieden alleen Gantt aan, ook vóór het laden van de identiteit", () => {
  const ui = fixture();
  const ids = ["projecten","capaciteit","capaciteit-dagplanning","gantt","instellingen","mijnwerk"];
  ui.company.accessScope = "projects";
  assert.deepEqual(ids.filter(ui.moduleAllowed), ["gantt"]);
  assert.equal(ui.visibleModuleCount(ui.company), 1);
  ui.company.moduleIds = ["projecten","capaciteit"];
  assert.equal(ui.visibleModuleCount(ui.company), 0);
  assert.deepEqual(ids.filter(ui.moduleAllowed), []);
});


test("De werkelijke proefperiodecontrols vereisen een reden uitsluitend bij verlenging of heractivering", () => {
  const ui=fixture();ui.open(["gantt"],"qa",{trial:{enabled:true,startsAt:"2026-12-01T00:00:00Z",endsAt:"2026-12-17T10:00:00Z"}});
  const reason=ui.control("trialReason"),enabled=ui.control("trialEnabled"),end=ui.control("trialEnd");
  assert.equal(reason.required,false);end.input("2026-12-18T10:00");assert.equal(reason.required,true);
  enabled.input("0");assert.equal(reason.required,false);end.input("2026-12-17T10:00");enabled.input("1");assert.equal(reason.required,false);
  ui.open(["gantt"],"qa",{trial:{enabled:false,startsAt:"2026-12-01T00:00:00Z",endsAt:"2026-12-17T10:00:00Z"}});assert.equal(ui.control("trialReason").required,false);ui.control("trialEnabled").input("1");assert.equal(ui.control("trialReason").required,true);
});
