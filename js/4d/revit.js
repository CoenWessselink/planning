// Reader for the local pyRevit export. The source RVT never goes through this module.
const LIMIT = 64 * 1024 * 1024;
const MAX_ELEMENTS = 40000, MAX_TRIANGLES = 2000000;
const LIMIT_MESSAGE = 'De Revit-export is te groot. Exporteer een kleinere 3D-weergave (max. 64 MiB, 40.000 elementen, 2 miljoen driehoeken).';
const clean = value => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 512)
  : '';
const count = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const quantity = n => Number.isFinite(n) && n >= 0 ? n : null;

function asMesh(vertices, triangles) {
  if (!Array.isArray(vertices) || !Array.isArray(triangles) ||
      vertices.length < 9 || vertices.length % 3 || !triangles.length || triangles.length % 3) return null;
  const n = vertices.length / 3;
  for (const v of vertices) if (!Number.isFinite(v) || Math.abs(v) > 1e7) return null;
  for (let k = 0; k < triangles.length; k += 3) {
    const a = triangles[k], b = triangles[k + 1], c = triangles[k + 2];
    if (!Number.isInteger(a) || !Number.isInteger(b) || !Number.isInteger(c) ||
        Math.min(a, b, c) < 0 || Math.max(a, b, c) >= n || a === b || b === c || a === c) return null;
  }
  return { positions: new Float32Array(vertices), indices: new Uint32Array(triangles) };
}

export async function readRevit(file) {
  if (!file || /\.rvt$/i.test(file.name || '') || typeof file.text !== 'function') {
    throw new Error('Open het RVT-model in Revit en kies CWS → Planning → Exporteer 4D. Selecteer hier het .cws4d.json-bestand.');
  }
  if (file.size > LIMIT) throw new Error(LIMIT_MESSAGE);
  const text = await file.text();
  if (text.length > LIMIT) throw new Error(LIMIT_MESSAGE);
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw new Error('Dit is geen leesbare Revit-export. Exporteer de 3D-weergave opnieuw met de CWS-knop.'); }
  if (data?.format !== 'CWS-4D' || data.version !== 1 || data.source !== 'Revit' ||
      data.units !== 'm' || (data.upAxis != null && data.upAxis !== 'Z') || !Array.isArray(data.objects)) {
    throw new Error('Onbekend Revit-formaat. Gebruik de CWS 4D-export voor Revit, versie 1 (meters, Z omhoog).');
  }
  if (data.objects.length > MAX_ELEMENTS) throw new Error(LIMIT_MESSAGE);
  const objects = [], warnings = [], ids = new Set();
  let skipped = 0, badQuantities = 0, triangleCount = 0;
  for (const item of data.objects) {
    const id = clean(item?.id);
    if (!id || id !== item.id) { skipped++; continue; }
    if (ids.has(id)) throw new Error('Dubbele Revit-objectcode. Exporteer de weergave opnieuw om verkeerde koppelingen te voorkomen.');
    ids.add(id);
    if (Array.isArray(item.indices)) triangleCount += item.indices.length / 3;
    if (triangleCount > MAX_TRIANGLES) throw new Error(LIMIT_MESSAGE);
    const mesh = asMesh(item.vertices, item.indices);
    if (!mesh) { skipped++; continue; }
    const kind = clean(item.category) || clean(item.kind) || clean(item.type) || 'Revit';
    const assembly = clean(item.assembly), partMark = clean(item.partMark), zone = clean(item.zone);
    const kg = quantity(item.kg), hours = quantity(item.hours);
    if ((item.kg != null && kg === null) || (item.hours != null && hours === null)) badQuantities++;
    objects.push({
      id, name: clean(item.name) || clean(item.type) || kind, phase: clean(item.phase),
      mark: clean(item.mark) || assembly || partMark, grid: clean(item.grid), activity: clean(item.activity),
      kind, material: clean(item.material), kg, hours, meshes: [mesh],
      globalId: clean(item.globalId), type: clean(item.type), partMark, assembly, zone, level: clean(item.level)
    });
  }
  if (!objects.length) throw new Error('Geen bruikbare 3D-elementen. Kies in Revit een 3D-weergave met zichtbare modelonderdelen.');
  if (skipped) warnings.push(skipped + ' Revit-elementen overgeslagen wegens ongeldige geometrie of een ontbrekende objectcode.');
  if (badQuantities) warnings.push('Ongeldige uren of gewichten genegeerd bij ' + badQuantities + ' elementen.');
  const report = data.report;
  if (count(report?.links)) warnings.push('Niet meegeleverd uit gekoppelde modellen: ' + report.links + ' koppelingen. Exporteer elk bronmodel afzonderlijk.');
  if (count(report?.empty)) warnings.push('Modelobjecten zonder driehoeksgeometrie in deze Revit-weergave: ' + report.empty + '.');
  if (count(report?.failed)) warnings.push('Tijdens de Revit-export overgeslagen door leesfouten: ' + report.failed + '.');
  if (count(report?.metadata)) warnings.push('Ontbrekende of dubbelzinnige waarden voor ingevulde parameters: ' + report.metadata + '. Controleer de koppelingen.');
  const grids = [];
  let badGrids = count(report?.grids), gridPoints = 0;
  if (data.grids != null && !Array.isArray(data.grids)) badGrids++;
  for (const axis of Array.isArray(data.grids) ? data.grids : []) {
    const label = clean(axis?.label), pts = axis?.points;
    if (!label || !Array.isArray(pts) || pts.length < 2 ||
        !pts.every(p => Array.isArray(p) && p.length === 3 && p.every(v => Number.isFinite(v) && Math.abs(v) <= 1e7)) ||
        !pts.some(p => p[0] !== pts[0][0] || p[1] !== pts[0][1] || p[2] !== pts[0][2])) {
      badGrids++;
      continue;
    }
    gridPoints += pts.length;
    if (grids.length >= 10000 || gridPoints > 300000) throw new Error(LIMIT_MESSAGE);
    grids.push({ label, points: pts });
  }
  if (badGrids) warnings.push('Niet-leesbare Revit-stramienen overgeslagen: ' + badGrids + '.');
  return { objects, grids, warnings };
}
