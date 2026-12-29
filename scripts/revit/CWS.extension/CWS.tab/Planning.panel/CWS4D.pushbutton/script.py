# -*- coding: utf-8 -*-
"""Exporteer de 3D-weergave en projectstramienen naar een lokaal CWS 4D-bestand."""
from __future__ import print_function
import json
import math
import re
from pyrevit import DB, forms, revit

__title__ = 'Exporteer 4D'
__author__ = 'CWS Planning'
__min_revit_ver__ = 2022
LIMIT = 64 * 1024 * 1024

# Prioriteit van links naar rechts. Alleen deze parameters worden uitgelezen.
FIELDS = {
    'phase': ('CWS_Montagefase', 'Montagefase', 'Montage fase', 'Assembly Phase',
              'Erection Phase', 'Fase', 'Phase', 'PHASE'),
    'mark': ('CWS_Merk', 'Montagemerk', 'Merknummer', 'Merk', 'ASSEMBLY_POS',
             'Assembly Mark', 'Mark'),
    'partMark': ('Onderdeelnummer', 'Posnummer', 'PART_POS', 'Part Mark'),
    'assembly': ('Samenstelling', 'Assembly Number', 'Assemblage'),
    'zone': ('CWS_Zone', 'Montagevak', 'Montagezone', 'Zone', 'Work Zone'),
    'grid': ('CWS_Stramien', 'Stramien', 'Stramienen', 'Aslijn', 'Grid', 'Gridline'),
    'activity': ('CWS_Activiteit', 'Activiteit', 'Werkzaamheid', 'Bewerking', 'Activity', 'Work Type'),
    'material': ('CWS_Materiaal', 'Staalkwaliteit', 'Materiaalkwaliteit', 'Materiaal', 'Material'),
    'globalId': ('IfcGUID', 'IFC GUID'),
    'kg': ('CWS_kg', 'Gewicht (kg)', 'Gewicht [kg]', 'Massa (kg)', 'Weight (kg)',
           'Weight [kg]', 'Massa', 'Mass', 'Gewicht', 'Weight'),
    'hours': ('CWS_Uren', 'Montage-uren', 'Montageuren', 'Arbeidsuren', 'Uren', 'Hours',
              'Installation Hours', 'Labor Hours')
}

try:
    text = unicode
except NameError:
    text = str


def label(obj):
    if obj is None:
        return ''
    try:
        return text(obj.Name or '').strip()
    except Exception:
        try:
            return text(DB.Element.Name.GetValue(obj) or '').strip()
        except Exception:
            return ''


def related(doc, element_id):
    return doc.GetElement(element_id) if element_id and element_id != DB.ElementId.InvalidElementId else None


def value_string(doc, p):
    if not p or not p.HasValue:
        return ''
    if p.StorageType == DB.StorageType.ElementId:
        name = label(related(doc, p.AsElementId()))
        if name:
            return name
    if p.StorageType == DB.StorageType.String:
        return text(p.AsString() or '').strip()
    return text(p.AsValueString() or '').strip()


def amount(p, field):
    if p.StorageType == DB.StorageType.Double:
        val = p.AsDouble()
        spec = p.Definition.GetDataType()
        if spec != DB.SpecTypeId.Number:
            unit = DB.UnitTypeId.Kilograms if field == 'kg' else DB.UnitTypeId.Hours
            if not DB.UnitUtils.IsValidUnit(spec, unit):
                raise ValueError('unit')
            val = DB.UnitUtils.ConvertFromInternalUnits(val, unit)
    elif p.StorageType == DB.StorageType.Integer:
        val = p.AsInteger()
    else:
        raw = text(p.AsString() or '').strip().lower()
        suffix = 'kg' if field == 'kg' else '(?:uur|uren|h|u|hours?)'
        if not re.match(r'^\d+(?:[.,]\d+)?\s*(?:' + suffix + ')?$', raw):
            raise ValueError('number')
        val = float(re.sub(suffix + '$', '', raw).strip().replace(',', '.'))
    if math.isnan(val) or math.isinf(val) or val < 0:
        raise ValueError('range')
    return round(val, 6)


def read_field(doc, owners, field, report):
    numeric = field in ('kg', 'hours')
    missing = None if numeric else ''
    try:
        for owner in owners:
            if owner is None:
                continue
            for key in FIELDS[field]:
                found = [p for p in owner.GetParameters(key) if p.HasValue]
                if len(found) > 1:
                    raise ValueError('ambiguous')
                if found:
                    if numeric:
                        return amount(found[0], field)
                    value = value_string(doc, found[0])
                    if value:
                        return value
    except Exception:
        report['metadata'] += 1
    return missing


def metadata(doc, e, report):
    typ = related(doc, e.GetTypeId())
    parent = related(doc, e.AssemblyInstanceId)
    record = dict(id=text(e.UniqueId), name=label(e), type=label(typ), category=label(e.Category),
                  level=label(related(doc, e.LevelId)))
    for field in FIELDS:
        # Never assign an assembly total to each of its components.
        if field in ('globalId', 'kg', 'hours'):
            owners = (e,)
        elif field in ('phase', 'assembly', 'zone', 'grid'):
            owners = (e, parent, typ)
        else:
            owners = (e, typ)
        record[field] = read_field(doc, owners, field, report)
    if not record['mark']:
        record['mark'] = value_string(doc, e.get_Parameter(DB.BuiltInParameter.ALL_MODEL_MARK))
    if not record['assembly'] and parent:
        record['assembly'] = value_string(doc, parent.get_Parameter(DB.BuiltInParameter.ALL_MODEL_MARK)) or label(parent)
    if not record['phase']:
        record['phase'] = label(related(doc, e.CreatedPhaseId))
    if not record['material']:
        try:
            names = set(label(related(doc, i)) for i in e.GetMaterialIds(False))
            record['material'] = ' / '.join(sorted(n for n in names if n))
        except Exception:
            report['metadata'] += 1
    return record


def xyz(p):
    # Revit internal feet, model-local origin, right-handed XYZ.
    return tuple(round(v * 0.3048, 6) for v in (p.X, p.Y, p.Z))


def triangles(geometry):
    if geometry is None:
        return
    for g in geometry:
        if isinstance(g, DB.GeometryInstance):
            # GetInstanceGeometry already includes the instance transform.
            for mesh in triangles(g.GetInstanceGeometry()):
                yield mesh
        elif isinstance(g, DB.Solid):
            for face in g.Faces:
                yield face.Triangulate()
        elif isinstance(g, DB.Mesh):
            yield g


def geometry_data(e, options):
    vertex, index, seen = [], [], {}
    for mesh in triangles(e.get_Geometry(options)):
        for i in range(mesh.NumTriangles):
            tri = mesh.get_Triangle(i)
            points = [xyz(tri.get_Vertex(j)) for j in range(3)]
            if len(set(points)) < 3:
                continue
            for p in points:
                if p not in seen:
                    seen[p] = len(seen)
                    vertex.extend(p)
                index.append(seen[p])
    return vertex, index


def grid_data(doc, report):
    # Grids are project datums. Many 3D views hide them even when the building is visible.
    names, grids = {}, []
    for group in DB.FilteredElementCollector(doc).OfClass(DB.MultiSegmentGrid):
        try:
            for eid in group.GetGridIds():
                names[eid] = label(group)
        except Exception:
            report['grids'] += 1
    for grid in DB.FilteredElementCollector(doc).OfClass(DB.Grid):
        try:
            name = names.get(grid.Id) or label(grid)
            points = [xyz(p) for p in grid.Curve.Tessellate()]
            if not name or len(set(points)) < 2:
                raise ValueError('grid')
            grids.append(dict(label=name, points=points))
        except Exception:
            report['grids'] += 1
    return grids


def encode(value):
    return json.dumps(value, separators=(',', ':'), allow_nan=False, ensure_ascii=True)


def write_export(doc, view, stream, progress):
    report = dict(empty=0, failed=0, links=0, grids=0, metadata=0)
    options = DB.Options()
    options.ComputeReferences = False
    options.IncludeNonVisibleObjects = False
    options.View = view
    elements = DB.FilteredElementCollector(doc, view.Id).WhereElementIsNotElementType().ToElementIds()
    stream.Write('{"format":"CWS-4D","version":1,"source":"Revit","units":"m","upAxis":"Z","objects":[')
    count, triangles_count = 0, 0
    for n, eid in enumerate(elements):
        if n % 25 == 0:
            progress.update_progress(n, elements.Count)
            if progress.cancelled:
                return None
        try:
            e = doc.GetElement(eid)
            if isinstance(e, DB.RevitLinkInstance):
                report['links'] += 1
                continue
            if (not e or not e.Category or e.Category.CategoryType != DB.CategoryType.Model
                    or e.ViewSpecific or isinstance(e, (DB.AssemblyInstance, DB.Grid, DB.MultiSegmentGrid))):
                continue
            vertices, indices = geometry_data(e, options)
            if not indices:
                report['empty'] += 1
                continue
            record = metadata(doc, e, report)
            record.update(vertices=vertices, indices=indices)
            row = encode(record)
        except Exception:
            report['failed'] += 1
            continue
        if count:
            stream.Write(',')
        stream.Write(row)
        count += 1
        triangles_count += len(indices) // 3
        if count > 40000 or triangles_count > 2000000 or stream.BaseStream.Position > LIMIT:
            raise ValueError('Gebruik een kleinere 3D-weergave (max. 40.000 objecten, 2 miljoen driehoeken en 64 MiB).')
    if not count:
        raise ValueError('Geen leesbare modelgeometrie in deze 3D-weergave. Leesfouten: ' + str(report['failed']))
    grids = grid_data(doc, report)
    stream.Write('],"grids":' + encode(grids) + ',"report":' + encode(report) + '}')
    stream.Flush()
    if stream.BaseStream.Position > LIMIT or len(grids) > 10000 or sum(len(g['points']) for g in grids) > 300000:
        raise ValueError('Te grote export. Beperk het model tot een kleiner deel (max. 64 MiB).')
    return count, len(grids), report


def main():
    from System.IO import File, Path, StreamWriter, FileMode, FileAccess
    from System.Text import UTF8Encoding
    doc = revit.doc
    view = doc.ActiveView if doc else None
    if not isinstance(view, DB.View3D) or view.IsTemplate or doc.IsFamilyDocument:
        forms.alert('Open een RVT-project en activeer eerst een 3D-weergave.', title='CWS Planning')
        return
    path = forms.save_file(file_ext='cws4d.json', default_name='Model.cws4d.json',
                           title='CWS Planning | 3D-weergave lokaal opslaan')
    if not path:
        return
    if not path.lower().endswith('.cws4d.json'):
        path += '.cws4d.json'
    replace = File.Exists(path)
    if replace and not forms.alert('Bestaande export vervangen?', title='CWS Planning', yes=True, no=True, ok=False):
        return
    temp = Path.Combine(Path.GetDirectoryName(path), Path.GetRandomFileName())
    created = False
    try:
        handle = File.Open(temp, FileMode.CreateNew, FileAccess.Write)
        created = True
        writer = StreamWriter(handle, UTF8Encoding(False))
        try:
            with forms.ProgressBar(title='CWS Planning | 3D-export {value} / {max_value}', cancellable=True) as progress:
                result = write_export(doc, view, writer, progress)
        finally:
            writer.Dispose()
        if not result:
            return
        if replace:
            File.Replace(temp, path, None)
        else:
            File.Move(temp, path)
        count, grid_count, r = result
        forms.alert(('Lokaal opgeslagen. Open dit bestand in CWS Planning.\n{0}\n\n'
                     'Modelobjecten: {1}    Stramienlijnen: {2}\n'
                     'Zonder geometrie: {empty}    Gekoppelde modellen overgeslagen: {links}\n'
                     'Leesfouten: {failed}    Parameterproblemen: {metadata}    Stramienfouten: {grids}'
                     ).format(path, count, grid_count, **r), title='CWS Planning')
    except Exception as exc:
        forms.alert('Export niet voltooid. ' + text(exc), title='CWS Planning')
    finally:
        if created and File.Exists(temp):
            File.Delete(temp)


if __name__ == '__main__':
    main()
