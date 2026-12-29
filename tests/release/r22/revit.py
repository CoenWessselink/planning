"""Contract test. The actual pyRevit command runs against test doubles, not Autodesk Revit."""
import io
import json
import runpy
import sys
import types
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parents[3]
ns = types.SimpleNamespace
fake = types.ModuleType('pyrevit')
sys.modules['pyrevit'] = fake
fake.forms = fake.revit = None
fake.DB = db = ns()
db.Grid, db.MultiSegmentGrid, db.RevitLinkInstance, db.AssemblyInstance = [
    type(name, (), {}) for name in ('Grid', 'MultiSegmentGrid', 'Link', 'Assembly')]
db.GeometryInstance, db.Solid, db.Mesh = [type(name, (), {}) for name in ('Instance', 'Solid', 'Mesh')]
db.ElementId = ns(InvalidElementId=-1)
db.SpecTypeId = ns(Number='number')
db.StorageType = ns(Double='double', String='str', Integer='int', ElementId='id')
db.UnitTypeId = ns(Kilograms='kg', Hours='h')
db.UnitUtils = ns(IsValidUnit=lambda spec, unit: spec == unit,
                  ConvertFromInternalUnits=lambda val, unit: val / 3600 if unit == 'h' else val)
db.CategoryType = ns(Model=1)
db.Options = ns
db.BuiltInParameter = ns(ALL_MODEL_MARK=5)
db.FilteredElementCollector = lambda doc, *args: doc

# Validate the actual ZIP received through the browser download, not a local fixture.
with ZipFile(io.BytesIO(sys.stdin.buffer.read())) as archive:
    assert set(archive.namelist()) == {'LEESMIJ.txt', 'CWS.extension/CWS.tab/Planning.panel/CWS4D.pushbutton/script.py'}
    name = next(n for n in archive.namelist() if n.endswith('script.py'))
    path = root / 'scripts/revit' / name
    assert path.read_text(encoding='utf-8').encode('utf-8') == archive.read(name)
    assert (root / 'scripts/revit/LEESMIJ.txt').read_text(encoding='utf-8').encode('utf-8') == archive.read('LEESMIJ.txt')
    assert archive.testzip() is None
script = runpy.run_path(str(path))
p = lambda x, y, z: ns(X=x, Y=y, Z=z)
points = [p(0, 0, 0), p(10, 0, 0), p(10, 0, 5)]
mesh = db.Mesh()
mesh.NumTriangles = 1
mesh.get_Triangle = lambda i: ns(get_Vertex=lambda j: points[j])
solid = db.Solid()
solid.Faces = [ns(Triangulate=lambda: mesh)]
geom = db.GeometryInstance()
geom.GetInstanceGeometry = lambda: [solid]
grid = ns(Id=9, Name='old', Curve=ns(Tessellate=lambda: points))
group = ns(GetGridIds=lambda: [9], Name='B2')
number = lambda value, unit: ns(StorageType='double', HasValue=True, AsDouble=lambda: value,
                                Definition=ns(GetDataType=lambda: unit))
string = lambda value: ns(StorageType='str', HasValue=True, AsString=lambda: value)
fields = {'CWS_Uren': [number(5400, 'h')], 'Gewicht (kg)': [string('123,5 kg')],
          'Montagefase': [string('M2')], 'Merk': [string('L1')], 'Stramien': [string('B2')],
          'Bewerking': [string('Montage')], 'Montagevak': [string('Oost')]}
obj = ns(UniqueId='revit-001', Category=ns(CategoryType=1, Name='Liggende balken'),
         Name='Ligger é', ViewSpecific=False, CreatedPhaseId=2, LevelId=3, AssemblyInstanceId=-1,
         GetParameters=lambda key: fields.get(key, []), GetTypeId=lambda: -1,
         GetMaterialIds=lambda paint: [4], get_Geometry=lambda opts: [geom])
items = {1: obj, 2: ns(Name='Bestaand'), 3: ns(Name='Begane grond'), 4: ns(Name='S355'),
         5: db.RevitLinkInstance()}
doc = ns(GetElement=items.get, ToElementIds=lambda: type('IDs', (list,), {'Count': 2})([1, 5]),
         OfClass=lambda cls: [grid] if cls is db.Grid else [group])
doc.WhereElementIsNotElementType = lambda: doc
buf = io.StringIO()
stream = ns(Write=buf.write, BaseStream=ns(Position=0), Flush=buf.flush)
progress = ns(update_progress=lambda i, total: None, cancelled=False)
result = script['write_export'](doc, ns(Id=11), stream, progress)
assert result[:2] == (1, 1)
source = buf.getvalue()
data = json.loads(source)
record = data['objects'][0]
assert record['vertices'] == [0, 0, 0, 3.048, 0, 0, 3.048, 0, 1.524]
assert record['material'] == 'S355' and record['phase'] == 'M2' and record['mark'] == 'L1'
assert record['kg'] == 123.5 and record['hours'] == 1.5
assert data['grids'] == [dict(label='B2', points=[[0, 0, 0], [3.048, 0, 0], [3.048, 0, 1.524]])]
assert data['report']['links'] == 1 and not data['report']['failed']
del fields['Montagefase']
fields['CWS_Uren'] = [number(20, 'kg')]
bad = script['metadata'](doc, obj, data['report'])
assert bad['phase'] == 'Bestaand' and bad['hours'] is None and data['report']['metadata'] == 1
progress.cancelled = True
assert script['write_export'](doc, ns(Id=11), stream, progress) is None
print(source)
