"""Rebuild sample PDFs and verify/copy public Excel templates. Python 3 and ReportLab.

Run python downloads.py <dist-root> from any directory. The source workbooks sit
in ./resources beside this file. To regenerate them outside the site build, run
node downloads-source.mjs resources with @oai/artifact-tool installed, then
review all sample values, filenames, print settings and exports before release.
No generation dependencies are necessary when serving checked-in static files.
"""
import sys
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4, landscape

LANGS = ('nl','de','en')
TYPES = ('gantt','montage','events','capacity','personnel','production','verhuur')
ROWS = [
    ('Werkvoorbereiding|Arbeitsvorbereitung|Preconstruction',1,3,0),
    ('Inkoop en levertijden|Einkauf und Lieferzeiten|Procurement and lead times',2,7,0),
    ('Bouwplaats en grondwerk|Baustelle und Erdarbeiten|Site preparation',3,4,0),
    ('Fundering en begane grond|Fundament und Bodenplatte|Foundation and ground slab',5,7,1),
    ('Wanden en verdiepingsvloer|Wände und Geschossdecke|Walls and upper floor',8,10,1),
    ('Dakconstructie en dakbedekking|Dachstuhl und Dachdeckung|Roof structure and covering',10,12,1),
    ('Gevel en kozijnen|Fassade und Fenster|Facade and windows',11,13,1),
    ('Leidingen en elektra|Leitungen und Elektrik|Plumbing and wiring',13,15,2),
    ('Stucwerk en dekvloer|Putz und Estrich|Plaster and screed',16,17,2),
    ('Droogtijd en vochtmeting|Trocknung und Feuchtemessung|Drying and moisture checks',18,20,2),
    ('Schilderwerk en vloeren|Malerarbeiten und Böden|Painting and flooring',21,22,2),
    ('Montage en inregelen|Endmontage und Einstellung|Fit-out and commissioning',22,23,2),
    ('Controle en overdracht|Abnahme und Übergabe|Inspection and handover',24,24,3),
]

def housing(path, lang):
    def tr(s):
        return s.split('|')[LANGS.index(lang)]
    width,height=landscape(A4)
    doc=Canvas(str(path),pagesize=(width,height),invariant=True,pageCompression=1)
    title=tr('Bouwplanning voor een woning|Bauzeitenplan für ein Wohnhaus|House construction schedule')
    doc.setTitle(title)
    doc.setAuthor('CWS Planning')
    doc.setCreator('CWS Planning')
    navy='#102338'
    steel='#425B70'
    white='#FFFFFF'
    palette=['#4E7492','#0B67B0','#168275','#D2831E']
    def rect(x,y,w,h,ink):
        doc.setFillColor(HexColor(ink))
        doc.rect(x,height-y-h,w,h,fill=1,stroke=0)
    def text(x,y,value,sz=10,ink=navy,bold=False,center=False,limit=800):
        face='Helvetica-Bold' if bold else 'Helvetica'
        assert doc.stringWidth(value,face,sz)<limit, value
        doc.setFillColor(HexColor(ink))
        doc.setFont(face,sz)
        (doc.drawCentredString if center else doc.drawString)(x,height-y,value)
    rect(0,0,width,86,navy)
    text(32,27,'CWS PLANNING',10,'#89DCEA',True)
    text(32,63,title,24,white,True)
    text(635,34,tr('VOORBEELD|BEISPIEL|EXAMPLE'),10,'#89DCEA',True)
    text(635,60,tr('24 projectweken|24 Projektwochen|24 project weeks'),16,white,True)
    labels=tr('Voorbereiding,Ruwbouw,Afbouw,Oplevering|Vorbereitung,Rohbau,Ausbau,Übergabe|Preparation,Structure,Finishes,Handover').split(',')
    for i,label in enumerate(labels):
        x=32+148*i
        rect(x,106,11,11,palette[i])
        text(x+17,115,label,bold=True,limit=128)
    right=width-32
    axis=247
    unit=(right-axis)/24
    rect(32,132,right-32,26,'#E7EFF6')
    text(40,149,tr('Werk per projectweek|Arbeit je Projektwoche|Work by project week'),10,navy,True)
    for i in range(24):
        text(axis+(i+.5)*unit,149,str(i+1),9,navy,True,True)
    for i,(activity,first,last,category) in enumerate(ROWS):
        y=158+i*24
        if i%2==0:
            rect(32,y,right-32,24,'#F3F7FA')
        text(40,y+16,tr(activity),10,navy,limit=204)
        for wk in range(25):
            rect(axis+wk*unit,y,0.55,24,'#ADBFCE' if wk%4==0 else '#DDE8EF')
        rect(axis+(first-1)*unit+1,y+5,(last-first+1)*unit-2,14,palette[category])
    rect(32,483,right-32,1,'#C6D7E2')
    text(32,504,tr('Controle voor de werkbespreking|Prüfpunkte für die Baubesprechung|Questions for the site meeting'),11,navy,True)
    text(32,522,tr('Zijn de kozijnen op tijd voor week 11? Wie geeft de vloer vrij na de vochtmeting in week 20?|Kommen die Fenster bis Woche 11? Wer gibt den Boden nach der Feuchtemessung in Woche 20 frei?|Will windows arrive by week 11? Who approves the floor after the moisture check in week 20?'),10,steel)
    text(32,540,tr('Dit fictieve voorbeeld gaat uit van een vergund project. Stem de duur af op leveringen, weer en metingen.|Dieses Beispiel setzt eine Baugenehmigung voraus. Passen Sie die Dauer an Lieferzeiten, Wetter und Messwerte an.|This example assumes permits are in place. Adjust durations to suit deliveries, weather and site measurements.'),10,steel)
    suffix='' if lang=='nl' else lang+'/'
    site='www.cws-planning.com/'+suffix
    text(32,572,site,11,'#0B67B0',True)
    doc.linkURL('https://'+site,(32,height-576,213,height-560),relative=0)
    text(right-26,572,'1 / 1',9,steel)
    doc.showPage()
    doc.save()

def validate(path):
    with ZipFile(path) as archive:
        assert archive.testzip() is None
        for entry in archive.namelist():
            assert entry.endswith(('.xml','.rels')) and 'externalLinks' not in entry
            data=archive.read(entry)
            assert b'TargetMode="External"' not in data and b'c.wesselink' not in data.lower()
            ET.fromstring(data)
        root=ET.fromstring(archive.read('xl/worksheets/sheet1.xml'))
        assert root.findall('.//{*}f') and root.findall('.//{*}conditionalFormatting')
        assert not root.findall('.//{*}c[@t="e"]')
        assert root.find('.//{*}pane').get('topLeftCell')=='C10'
        if path.name.startswith('verhuur-'):
            assert len(root.findall('.//{*}f')) > 200
            assert root.find('.//{*}c[@r="G10"]/{*}v').text
            assert root.find('.//{*}c[@r="J5"]/{*}v').text != root.find('.//{*}c[@r="L5"]/{*}v').text
            return
        timeline=path.name.split('-')[0] in TYPES[:3]
        for cell,expected in ([('C8',6),('E8',1),('G8',2),('H10',1)] if timeline else [('L28',{'capacity':4,'personnel':0,'production':-15}[path.name.split('-')[0]])]):
            assert float(root.find('.//{*}c[@r="'+cell+'"]/{*}v').text)==expected, (path,cell)

def build(dest):
    out=dest/'downloads'
    out.mkdir(parents=True,exist_ok=True)
    for lang in LANGS:
        for kind in TYPES:
            src=Path(__file__).with_name('resources')/f'{kind}-{lang}.xlsx'
            validate(src)
            (out/src.name).write_bytes(src.read_bytes())
        housing(out/f'housing-{lang}.pdf',lang)
    print('CWS Planning: verified 21 workbooks and generated 3 housing schedules.')

if __name__=='__main__':
    build(Path(sys.argv[1]))
