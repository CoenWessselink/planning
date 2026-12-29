"""Adapt the existing CWS Planning Artifact Tool timeline for rental availability.

Run py rental-templates.py after generating and formatting the base templates
with downloads-source.mjs. Uses the public montage templates read-only and
keeps their styles, calendar, freeze panes, print settings and localization.
"""
from datetime import date
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().with_name("resources")
SHEET = "xl/worksheets/sheet1.xml"
NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
ET.register_namespace("x", NS)
T = "{" + NS + "}"
DAYS = "HIJKLMNOPQRS"
START = (date(2027, 1, 11) - date(1899, 12, 30)).days
LANG = {
    "nl": [
        "Verhuurplanning met retour en onderhoud", "Beschikbaarheid", "Objectcode",
        "Vervang de voorbeelden. Gebruik per object steeds dezelfde code. De retourdag telt mee. Wijzig C5 om andere dagen te bekijken.",
        "Vul in F5 een bestaande objectcode in. Een vraagteken betekent dat de invoer ontbreekt of onjuist is. Overlap telt ook buiten beeld.",
        ["Reservering", "Onderhoud", "Blokkade"], ["Objectcode", "Klant of reden", "Start", "Retour of eind", "Soort", "Controle"],
        ["Vrij", "Bezet", "Dubbel", "Overlap", "Datums", "Soort", "Buiten beeld", "Code", "Invoer", "Geen overlap"],
        ["Werkplaats", "Transport", "Keuring"],
    ],
    "en": [
        "Rental schedule with returns and maintenance", "Availability", "Asset ID",
        "Replace the examples. Use a single ID per asset. The return day is included. Change C5 to view other dates.",
        "Enter an existing asset ID in F5. A question mark means data is missing or invalid. Overlap checks include dates outside the view.",
        ["Booking", "Maintenance", "Hold"], ["Asset ID", "Client or reason", "Start", "Return or end", "Type", "Check"],
        ["Free", "Busy", "Clash", "Overlap", "Dates", "Type", "Out of view", "ID", "Input", "No overlap"],
        ["Workshop", "Transport", "Inspection"],
    ],
    "de": [
        "Mietplanung mit Rückgabe und Wartung", "Verfügbarkeit", "Geräte-ID",
        "Beispiele ersetzen. Pro Gerät dieselbe ID verwenden. Der Rückgabetag zählt mit. In C5 den ersten sichtbaren Tag wählen.",
        "Bekannte Geräte-ID in F5 eintragen. Ein Fragezeichen zeigt fehlende oder falsche Eingaben. Auch Termine außerhalb der Ansicht zählen.",
        ["Buchung", "Wartung", "Sperre"], ["Geräte-ID", "Kunde oder Grund", "Beginn", "Rückgabe oder Ende", "Art", "Prüfung"],
        ["Frei", "Belegt", "Doppelt", "Überschneidung", "Datum", "Art", "Außer Ansicht", "ID", "Eingabe", "Keine Überschneidung"],
        ["Werkstatt", "Transport", "Prüfung"],
    ],
}

def make(lang):
    title, avail, asset, note1, note2, types, headings, labels, reasons = LANG[lang]
    free, busy, double, clash, dates, typ, outside, code, error, clear = labels
    records = [
        ("HL-01", {"nl":"Hal A","en":"Hall A","de":"Halle A"}[lang], 0, 2, 0), ("HL-01", reasons[0], 2, 3, 1),
        ("HL-01", "Expo", 5, 6, 0), ("HL-01", "West", 8, 10, 0),
        ("HL-02", "Expo", 0, 4, 0), ("HL-02", reasons[1], 5, 5, 2),
        ("HL-02", "Delta", 7, 11, 0), ("AG-01", reasons[2], 0, 0, 1),
        ("AG-01", "West", 1, 8, 0),
    ]
    with ZipFile(ROOT / f"montage-{lang}.xlsx") as z:
        parts = {p:z.read(p) for p in z.namelist()}
    doc = ET.fromstring(parts[SHEET])
    assert doc.find(f".//{T}pane").get("topLeftCell") == "C10"
    rows = {int(r.get("r")): r for r in doc.find(T+"sheetData")}
    cells = {c.get("r"):c for c in doc.iter(T+"c")}
    def put(addr, v=None, formula=None, style=None):
        c = cells.get(addr)
        if c is None:
            c = ET.SubElement(rows[int(addr[1:])], T+"c", {"r":addr})
        del c[:]
        if style is not None:
            c.set("s",str(style))
        if v is None:
            c.attrib.pop("t", None)
            return
        c.set("t","n" if isinstance(v,int) else "str")
        if formula is not None:
            ET.SubElement(c,T+"f").text = formula
        if v != "":
            ET.SubElement(c,T+"v").text = str(v)
    widths = [22,23,17,23,18,26]+[10]*12
    cols=doc.find(T+"cols")
    for col,w in zip(list(cols)[1:], widths):
        col.set("width",str(w))
    # Eligibility helper only. A bad interval must not make an asset appear free.
    ET.SubElement(cols,T+"col", min="20",max="20",width="12",customWidth="1",hidden="1")
    put("B2", title)
    put("B5", {"nl":"Eerste dag","en":"First date","de":"Erster Tag"}[lang])
    put("G5", avail,style=7)
    put("C5", START)
    put("E5", asset,style=7)
    put("F5", "HL-01",style=14)
    put("B6",note1)
    put("B7",note2,style=8)
    for i, col in enumerate("BDF"):
        put(col+"8",types[i])
        put(chr(ord(col)+1)+"8",sum(r[-1]==i for r in records),
            f'COUNTIFS($B$10:$B$30,"<>",$F$10:$F$30,{col}8)')
    for col,title in zip("BCDEFG",headings):
        put(col+"9",title)
    def criteria(key):
        # Literal asset IDs, including wildcards and leading comparison signs.
        return f'"="&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE({key},"~","~~"),"*","~*"),"?","~?")'
    def count(key,extra=""):
        return f'COUNTIFS($B$10:$B$30,{criteria(key)}{extra})'
    def bad(key):
        return count(key,',$T$10:$T$30,0')
    def overlaps(key, start, end):
        return count(key, f',$T$10:$T$30,1,$D$10:$D$30,"<="&{end},$E$10:$E$30,">="&{start}')
    for j,col in enumerate(DAYS):
        header = col+"$9"
        put(col+"9", START+j, f'IF(OR(COUNT($C$5)=0,$C$5<1,N($C$5)<>INT(N($C$5))),"",$C$5+{j})')
        n=sum(a=="HL-01" and s<=j<=e for a,_,s,e,_ in records)
        result = [free,busy,double][min(n,2)]
        formula=(f'IF({header}="","",IF(OR($F$5="",{count("$F$5")}=0,{bad("$F$5")}>0),"?",'
                 f'CHOOSE(MIN(3,1+{overlaps("$F$5",header,header)}),"{free}","{busy}","{double}")))')
        put(col+"5", result,formula,11)
    for i in range(10,31):
        item=records[i-10] if i-10<len(records) else None
        values = [None]*5
        if item:
            equipment,who,start,end,status=item
            values = [equipment,who,START+start,START+end,types[status]]
        for col,val in zip("BCDEF",values):
            put(col+str(i),val)
        # 1 = occupied, 0 = incomplete. Empty records have no asset ID.
        nodate = f'OR(COUNT(D{i}:E{i})<>2,D{i}<1,E{i}<D{i},D{i}<>INT(N(D{i})),E{i}<>INT(N(E{i})))'
        validtype = f'OR(F{i}=$B$8,F{i}=$D$8,F{i}=$F$8)'
        valid = f'IF(OR(TRIM(B{i})="",{nodate},NOT({validtype})),0,1)'
        put("T"+str(i),int(bool(item)),valid,2)
        formula=(f'IF(COUNTA(B{i}:F{i})=0,"",IF(TRIM(B{i})="","{code}",IF(T{i}=0,IF({nodate},"{dates}","{typ}"),'
                 f'IF({overlaps(f"B{i}",f"D{i}",f"E{i}")}>1,"{clash}",IF({bad(f"B{i}")}>0,"{error}",'
                 f'IF($H$9="","C5",IF(OR(D{i}>$S$9,E{i}<$H$9),"{outside}","{clear}")))))))')
        v = ""
        if item:
            n=sum(a==equipment and s<=end and e>=start for a,_,s,e,_ in records)
            v = clash if n>1 else clear
        put("G"+str(i),v,formula,2)
        for j,col in enumerate(DAYS):
            v=1 if item and start<=j<=end else ""
            put(col+str(i),v,f'IF(AND($T{i}=1,{col}$9<>"",$D{i}<={col}$9,$E{i}>={col}$9),1,"")')
    # Match the source workbook's warning fill and the three legend colors.
    cf=next(fmt for fmt in doc.findall(T+"conditionalFormatting") if fmt.get("sqref")=="G10:G30")
    cf.find(".//"+T+"formula").text=f'AND($G10<>"",$G10<>"{clear}")'
    dv=doc.find(T+"dataValidations")
    daily=ET.Element(T+"conditionalFormatting",sqref="H5:S5")
    doc.insert(list(doc).index(dv),daily)
    for priority,dxf,expr in ((9,7,f'OR(H5="{double}",H5="?")'),(10,0,f'H5="{busy}"'),(11,4,f'H5="{free}"')):
        rule=ET.SubElement(daily,T+"cfRule",type="expression",dxfId=str(dxf),priority=str(priority))
        ET.SubElement(rule,T+"formula").text=expr
    dv.find(".//"+T+"formula1").text='"'+",".join(types)+'"'
    dv.find(T+"dataValidation").set("showErrorMessage","1")
    lookup=ET.SubElement(dv,T+"dataValidation",type="list",sqref="F5",allowBlank="1",showErrorMessage="1")
    ET.SubElement(lookup,T+"formula1").text="$B$10:$B$30"
    dv.set("count","2")
    # Keep holds visually distinct from free days in the availability strip.
    styles=ET.fromstring(parts["xl/styles.xml"])
    fmt=styles.find(T+"numFmts")
    if lang=="de":
        fmt[0].set("formatCode","dd.mm.yyyy")
        fmt[1].set("formatCode","dd.mm")
    elif lang=="en":
        fmt[0].set("formatCode","dd mmm yyyy")
        fmt[1].set("formatCode","dd mmm")
    # Keep the original mint for available dates.
    from copy import deepcopy
    formats=styles.find(T+"dxfs")
    formats.append(deepcopy(formats[4]))
    formats.set("count",str(len(formats)))
    daily[-1].set("dxfId",str(len(formats)-1))
    for k in (4,5):
        formats[k].find(".//"+T+"bgColor").set("rgb","FFDDD7F2")
    styles.find(T+"fills")[6].find(".//"+T+"fgColor").set("rgb","FFDDD7F2")
    parts["xl/styles.xml"]=ET.tostring(styles,encoding="utf-8",xml_declaration=True)
    parts[SHEET]=ET.tostring(doc,encoding="utf-8",xml_declaration=True)
    file=ROOT / f"verhuur-{lang}.xlsx"
    with ZipFile(file, "w") as out:
        for name,value in parts.items():
            out.writestr(ZipInfo(name),value,compress_type=ZIP_DEFLATED)
    with ZipFile(file) as z:
        assert z.testzip() is None
        sheet=ET.fromstring(z.read(SHEET))
        assert not sheet.findall(f'.//{T}c[@t="e"]')
        assert sheet.find(f'.//{T}c[@r="G10"]/{T}v').text==clash
        assert sheet.find(f'.//{T}c[@r="J5"]/{T}v').text==double
        assert sheet.find(f'.//{T}c[@r="L5"]/{T}v').text==free
        print(file.name, len(list(sheet.iter(T+"f"))), "formulas")

if __name__=="__main__":
    for language in LANG:
        make(language)
