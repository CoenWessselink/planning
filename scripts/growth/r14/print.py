"""Generate the six public A3 examples from data.json.

Use Python 3.10+ and reportlab 4.4.10. Set CWS_INTER_DIR to a directory
containing Inter_400Regular.ttf and Inter_700Bold.ttf (Inter, OFL).
Run python3 print.py from any directory. No client data or network access.
"""
import json
import os
from pathlib import Path
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A3, landscape
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parent
FONT_DIR = Path(os.getenv("CWS_INTER_DIR", "/usr/share/fonts/truetype/artifacts/inter"))
for face, file in (("regular", "Inter_400Regular.ttf"), ("bold", "Inter_700Bold.ttf")):
    pdfmetrics.registerFont(TTFont(face, str(FONT_DIR / file)))

D = json.loads((ROOT / "data.json").read_text(encoding="utf-8"))
tasks, crews, n = D["tasks"], D["crews"], D["weeks"]
assert n == 20 and len(tasks) == 30
assert all(1 <= t["first"] <= t["last"] <= n and 0 <= t["crew"] < len(crews) and
           t["hours"] > 0 for t in tasks)
weeks = range(1, n + 1)
demand = [[sum(t["hours"] for t in tasks if t["crew"] == c and t["first"] <= w <= t["last"])
           for w in weeks] for c in range(len(crews))]
work = [sum(col) for col in zip(*demand)]
capacities = [c["available"] for c in crews]
assert sum(work) == sum(t["hours"] * (t["last"] - t["first"] + 1) for t in tasks)
gaps = [(v - capacities[c], c, w + 1) for c, row in enumerate(demand)
        for w, v in enumerate(row) if v > capacities[c]]
assert gaps, "Choose an example with at least one overloaded crew."

W, H = landscape(A3)
M, R, TOP = 30, W - 30, 94
INK, BLUE, GREEN = "#112b46", "#155cc4", "#087966"
DARK, SLATE, LINE = "#213c56", "#496178", "#cedae5"
LIGHT, LIGHTER, WHITE = "#eef4fa", "#f7fafd", "#ffffff"
RED, MINT, BLUSH = "#ac2839", "#e7f6f1", "#ffe4e4"

def number(value, signed=False):
    thousands = (".", ",", ".")[lang]
    sign = "-" if value < 0 else "+" if value and signed else ""
    return sign + f"{abs(value):,}".replace(",", thousands)

def tr(nl, en, de):
    return (nl, en, de)[lang]

def rect(x, top, width, height, color, radius=0):
    page.setFillColor(HexColor(color))
    if radius:
        page.roundRect(x, H-top-height, width, height, radius, stroke=0, fill=1)
    else:
        page.rect(x, H-top-height, width, height, stroke=0, fill=1)

def ln(x1, y1, x2, y2, color=LINE, width=.48):
    page.setLineWidth(width)
    page.setStrokeColor(HexColor(color))
    page.line(x1, H-y1, x2, H-y2)

def text(x, y, value, size=10, color=INK, bold=False, align="left", limit=None):
    value = str(value)
    font = "bold" if bold else "regular"
    tw = pdfmetrics.stringWidth(value, font, size)
    if limit is not None and tw > limit:
        size *= limit/tw
        assert size >= 8.2, (value, size, limit)
        tw = limit
    left = x - {"left":0, "center":tw/2, "right":tw}[align]
    assert left >= M - .01 and left + tw <= R + .01, (left, value)
    page.setFillColor(HexColor(color))
    page.setFont(font, size)
    page.drawString(left, H-y-size*.36, value)
    return left + tw

def contrast(hex_color):
    def linear(channel):
        t = channel / 255
        return t / 12.92 if t < .04045 else ((t + .055) / 1.055) ** 2.4
    lightness = sum(linear(int(hex_color[i:i+2],16))*k for i,k in zip((1,3,5),(.2126,.7152,.0722)))
    return WHITE if lightness <= .18 else "#071725"

def header(title, plan):
    project = D["project"][lang]
    page.setTitle(f"CWS Planning | {title} | {project}")
    page.setAuthor("CWS Planning")
    page.setCreator("CWS Planning")
    x = text(M, 32, "CWS", 14.5, BLUE, True)
    x = text(x+4, 32, "Planning", 14.5, INK, True)
    ln(x+14, 24, x+14, 40, LINE, 1)
    text(x+28, 32, tr("VOORBEELDPROJECT", "SAMPLE PROJECT", "BEISPIELPROJEKT"), 9, SLATE, True)
    x = text(M, 65, title, 26, INK, True)
    ln(x+16, 54, x+16, 77, LINE, 1.3)
    text(x+33, 65, project, 21, BLUE, False, limit=R-420-x-33)
    metrics = [
        (n, tr("Projectweken", "Project weeks", "Projektwochen")),
        (len(tasks), tr("Taken", "Tasks", "Vorgänge")) if plan else
        (len(crews), tr("Ploegen", "Crews", "Teams")),
        (number(sum(work)), tr("Geplande uren", "Planned hours", "Geplante Stunden")),
    ]
    for j,(amount, label) in enumerate(metrics):
        x = R - 342 + 114*j
        ln(x-16, 33, x-16, 73, LINE, .7)
        text(x, 43, amount, 19, INK, True)
        text(x, 67, label, 10, SLATE)

def footer():
    ln(M, 790, R, 790, LINE, .8)
    text(M, 807, "www.cws-planning.com", 10, BLUE, True)
    link = "https://www.cws-planning.com/" + ("", "en/", "de/")[lang]
    page.linkURL(link, (M, H-814, M+120, H-800), relative=0)
    text(W/2, 807, tr("Fictief bouwproject  /  Alle uren zijn voorbeeldwaarden",
                      "Fictional construction project  /  All hours are illustrative",
                      "Fiktives Bauprojekt  /  Alle Stunden sind Beispielwerte"), 9, SLATE, align="center")
    text(R, 807, tr("A3 liggend", "A3 landscape", "A3 quer") + "     /     1   /   1",
         9, SLATE, True, "right")

def week_head(start):
    dx = (R-start)/n
    for j in range(n):
        x = start + j*dx
        if j//5%2 == 0:
            rect(x, TOP, dx, 29, "#203f60")
        if j%5 == 0:
            ln(x,TOP,x,TOP+29,"#5a7591")
        text(x+dx/2, TOP+14.5, j+1, 10, WHITE, True, "center")

def week_lines(start, y1, y2):
    dx = (R-start)/n
    for j in range(n):
        x = start + j*dx
        ln(x, y1, x, y2, "#b2c5d7" if j%5==0 else LINE, .67 if j%5==0 else .34)

def planning():
    header(tr("Bouwplanning", "Construction schedule", "Bauzeitenplan"), True)
    a, b, d, e, f = M+30, M+244, M+366, M+417, M+468
    dx = (R-f)/n
    rect(M, TOP, R-M, 29, INK)
    y = TOP+14.5
    text(M+15, y, tr("Nr.", "No.", "Nr."), 9, WHITE, True, "center")
    text(a+6, y, tr("Activiteit", "Task", "Vorgang"), 10, WHITE, True)
    text(b+6, y, tr("Ploeg", "Crew", "Team"), 10, WHITE, True)
    text(e-7, y, tr("U/wk", "H/wk", "Std./Wo."), 9, WHITE, True, "right")
    text(f-7, y, tr("Uren", "Hours", "Std."), 9, WHITE, True, "right")
    week_head(f)
    start, rh = TOP+29, 20
    end = start+rh*len(tasks)
    for i in range(len(tasks)):
        y = start+i*rh
        if i%2:
            rect(M, y, R-M, rh, LIGHTER)
        for j in (0,10):
            rect(f+j*dx, y, 5*dx, rh, "#f5f8fc" if i%2==0 else LIGHT)
        ln(M,y+rh,R,y+rh,LINE,.35)
    week_lines(f, start, end)
    for x in (a, b, d, e):
        ln(x, start, x, end)
    for i,t in enumerate(tasks):
        c = crews[t["crew"]]
        y = start+(i+.5)*rh
        text(M+15, y, f"{i+1:02d}", 9, SLATE, False, "center")
        text(a+6, y, t["name"][lang], 10.1, INK, limit=b-a-12)
        rect(b+7, y-3.5, 7, 7, c["color"], 1.9)
        text(b+19, y, c["name"][lang], 9.5, DARK, limit=d-b-25)
        text(e-8, y, number(t["hours"]), 9.5, SLATE, align="right")
        duration = t["last"] - t["first"] + 1
        text(f-8, y, number(t["hours"]*duration), 9.7, INK, True, "right")
        x = f+(t["first"]-1)*dx
        rect(x+1.6, y-6.7, duration*dx-3.2, 13.4, c["color"], 3.1)
        label = str(t["first"]) if duration==1 else f'{t["first"]}-{t["last"]}'
        text(x+duration*dx/2, y, label, 8.5, contrast(c["color"]), True, "center")
    rect(M, end, R-M, 26, INK)
    text(M+10, end+13, tr("Geplande uren per projectweek", "Planned hours per project week",
                           "Geplante Stunden je Projektwoche"), 10, WHITE, True)
    text(f-7, end+13, number(sum(work)), 10, WHITE, True, "right")
    for j,hours in enumerate(work):
        text(f+(j+.5)*dx, end+13, number(hours), 9.7, WHITE, True, "center", dx-3)
    text(M, 769, tr("Elke balk toont de projectweken waarin de ploeg aan de taak werkt.",
                    "Each bar shows the project weeks in which the crew works on that task.",
                    "Jeder Balken zeigt die Projektwochen, in denen das Team am Vorgang arbeitet."), 10, SLATE)
    text(R, 769, tr("Taakuren = uren per week × aantal weken", "Task hours = hours per week × number of weeks",
                    "Vorgangsstunden = Stunden pro Woche × Anzahl der Wochen"), 10, DARK, True, "right")
    footer()

def capacity():
    header(tr("Capaciteitsplanning", "Crew capacity", "Kapazitätsplanung"), False)
    a, b, f = M+135, M+233, M+300
    dx = (R-f)/n
    rect(M, TOP, R-M, 29, INK)
    y = TOP+14.5
    text(M+10, y, tr("Ploeg", "Crew", "Team"),10,WHITE,True)
    text(a+9, y, tr("Uren", "Hours", "Stunden"),10,WHITE,True)
    text(f-9, y, tr("Totaal", "Total", "Summe"),10,WHITE,True,"right")
    week_head(f)
    start, rh = TOP+29, 576 / (3*(len(crews)+1))
    end = start+576
    names = (tr("Beschikbaar","Available","Verfügbar"), tr("Benodigd","Required","Bedarf"),
             tr("Verschil","Balance","Differenz"))
    for i, row in enumerate(demand+[work]):
        all_crews = i==len(crews)
        y = start+i*3*rh
        avail = sum(capacities) if all_crews else capacities[i]
        if all_crews:
            rect(M,y,a-M,3*rh,INK)
            text(M+10,y+rh*1.5,tr("Alle ploegen","All crews","Alle Teams"),11,WHITE,True)
        else:
            c = crews[i]
            rect(M,y,a-M,3*rh,LIGHTER if i%2 else WHITE)
            rect(M+9,y+rh*1.5-4.5,9,9,c["color"],2)
            text(M+25,y+rh*1.5,c["name"][lang],10.6,INK,True,limit=a-M-31)
        for k, values in enumerate(([avail]*n,row,[avail-x for x in row])):
            yy = y+k*rh
            bg = (LIGHT if all_crews else WHITE) if k==0 else (WHITE if k==1 else LIGHTER)
            rect(a,yy,R-a,rh,bg)
            if k==2:
                for j,v in enumerate(values):
                    if v<0:
                        rect(f+j*dx,yy,dx,rh,BLUSH)
                    elif v>0 and (row[j] or all_crews):
                        rect(f+j*dx,yy,dx,rh,MINT)
            rect(b,yy,f-b,rh, LIGHT if k<2 else MINT)
            text(a+9,yy+rh/2,names[k],9.5,SLATE if k==0 else INK,k==2 or all_crews)
            for j,v in enumerate(values):
                if k==2:
                    color = RED if v<0 else GREEN if v>0 else INK
                else:
                    color = SLATE if k==0 else INK if v else "#667c90"
                text(f+(j+.5)*dx,yy+rh/2,number(v,k==2),10.2,color,
                     k==2 or all_crews or (k==1 and bool(v)),"center",dx-4)
            total = sum(values)
            text(f-9,yy+rh/2,number(total,k==2),10.2,
                 GREEN if k==2 and total>0 else INK,True,"right",f-b-12)
            if k:
                ln(a,yy,R,yy,LINE,.36)
        ln(M,y+3*rh,R,y+3*rh,"#9db4ca",.75)
    for x in (M,a,b,R):
        ln(x,start,x,end)
    week_lines(f,start,end)
    # This practical example depends on tasks 22/23 and the same weekly
    # allocation as the homepage. Fail explicitly if the schedule changes.
    assert gaps == [(40, 6, 17)] and demand[6][17] == 160
    assert [t["hours"] for t in tasks if t["crew"]==6 and t["first"]<=17<=t["last"]] == [120,120]
    assert tasks[22]["first"] == 17 and tasks[22]["last"] == 18
    rect(M,715,3,59,BLUE)
    text(M+14,724,tr("Afbouw in week 17", "Finishing in week 17", "Ausbau in Woche 17"),12,INK,True)
    text(M+14,745,tr("120 uur stucwerk + 120 uur tegelwerk = 240 uur. De ploeg komt 40 uur tekort.",
                      "120 h of plastering + 120 h of tiling = 240 h. The crew is 40 h short.",
                      "120 Std. Putzarbeiten + 120 Std. Fliesenarbeiten = 240 Std. Dem Team fehlen 40 Std."),10.1,DARK)
    text(M+14,763,tr("Verplaats 40 uur tegelwerk naar week 18. Dan vraagt elke week precies 200 uur.",
                      "Move 40 h of tiling to week 18. The crew then needs exactly 200 h in each week.",
                      "40 Std. Fliesenarbeiten in Woche 18 verschieben. Dann fallen in beiden Wochen je 200 Std. an."),10.1,DARK)
    x = M+590
    text(x,724,tr("Zo lees je het verschil", "Reading the balance", "So lesen Sie die Differenz"),12,INK,True)
    text(x,745,tr("Beschikbaar voor alle projecten min de uren voor deze zes woningen.",
                  "Available hours across all projects minus hours required for these six houses.",
                  "Verfügbare Stunden für alle Projekte abzüglich des Bedarfs für diese sechs Häuser."),10.1,DARK)
    text(x,763,tr("Een minteken wijst op een tekort. Controleer per ploeg welke uren al elders zijn ingepland.",
                  "A minus sign indicates a shortfall. Check each crew’s commitments on other projects.",
                  "Ein Minus zeigt einen Engpass. Prüfen Sie je Team die Belegung in anderen Projekten."),10.1,DARK)
    footer()

if __name__ == "__main__":
    for lang, locale in enumerate(("nl","en","de")):
        for draw in (planning,capacity):
            name = f"{draw.__name__}-{locale}.pdf"
            page = Canvas(str(ROOT/name), pagesize=(W,H), invariant=1, pageCompression=1, lang=locale)
            draw()
            page.showPage()
            page.save()
