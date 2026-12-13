"""R06 product demonstrations, generated from explicit fictitious example data."""
from html import escape
from datetime import date, timedelta

def detailed_browser(icon, label="Werkplaats uitbreiding", cls="", full=False):
    start=date(2026,11,16)
    dates=[start+timedelta(days=i) for i in range(49)]
    dayhead=''.join(f'<span class="gantt-day {"weekend" if d.weekday()>4 else ""} {"week-start" if d.weekday()==0 else ""}">{d.day}</span>' for d in dates)
    weeks=''.join(f'<span>Week {w}</span>' for w in range(47,54))
    rows=[
      ("1","Voorbereiding","30-11","04-12",14,5,"blue",64,True),
      ("1.1","Werkvoorbereiding","30-11","01-12",14,2,"blue",24,False),
      ("1.2","Engineering","01-12","04-12",15,4,"blue",40,False),
      ("2","Productie","07-12","11-12",21,5,"purple",184,True),
      ("2.1","Fabricage staal","07-12","10-12",21,4,"purple",144,False),
      ("2.2","Afwerking","11-12","11-12",25,1,"purple",40,False),
      ("3","Montage","14-12","18-12",28,5,"teal",96,True),
      ("3.1","Transport","14-12","14-12",28,1,"amber",8,False),
      ("3.2","Staal monteren","15-12","18-12",29,4,"teal",88,False),
    ]
    # Moving the 40-hour finishing task from Friday to Monday moves its
    # successors by one workday. Project and department totals stay unchanged.
    shifted={"Productie":("07-12","14-12",21,8),"Afwerking":("14-12","14-12",28,1),"Montage":("15-12","21-12",29,7),"Transport":("15-12","15-12",29,1),"Staal monteren":("16-12","21-12",30,6)}
    rendered=[]
    for number,name,begin,end,offset,duration,tone,hours,group in rows:
        change=shifted.get(name)
        shift_attrs=f' data-shift-begin="{change[0]}" data-shift-end="{change[1]}" data-shift-start="{change[2]}" data-shift-length="{change[3]}"' if change else ''
        rendered.append(f'<div class="gantt-line {"is-group" if group else ""}" data-task="{escape(name)}"{shift_attrs}><div class="gantt-task"><span class="gantt-number">{number}</span><span>{"▾ " if group else ""}{name}</span><time>{begin}</time><time>{end}</time></div><div class="gantt-track" style="--start:{offset};--length:{duration}"><button type="button" class="gantt-task-bar {tone} {"group-bar" if group else ""}" data-gantt-note="{escape(name)}: {begin} tot en met {end} (2026) · {hours} uur. {"Samenvatting van onderliggende taken." if group else "Fictieve taak in het planningsvoorbeeld."}" aria-label="{escape(name)}, {hours} uur">{("" if group else str(hours)+" u")}</button></div></div>')
    return f'''<div class="browser gantt-preview {cls}" data-gantt-preview data-scale="week">
<div class="browser-bar"><i class="dot"></i><i class="dot"></i><i class="dot"></i><span class="address">CWS Planning · fictief project</span></div>
<div class="preview-nav"><span class="preview-logo">CWS</span><span>Apps</span><span>Projecten</span><span class="active">Gantt</span><span>Capaciteit</span><span class="preview-company">VM · Voorbeeld Metaal</span></div>
<div class="preview-heading">{escape(label)}<span>344 uur · 6 taken · 3 fasen</span></div>
<div class="gantt-preview-toolbar"><span class="preview-filter">Alle afdelingen</span><span class="preview-filter">Alle resources</span><div class="scale-tabs" role="group" aria-label="Tijdschaal van de voorbeeldplanning"><button type="button" data-gantt-scale="day" aria-pressed="false">Dag</button><button type="button" data-gantt-scale="week" aria-pressed="true">Week</button><button type="button" data-gantt-scale="month" aria-pressed="false">Maand</button></div></div>
<div class="gantt-preview-scroll" tabindex="0" aria-label="Voorbeeldplanning. Scroll horizontaal om alle weken te bekijken."><div class="gantt-preview-canvas"><div class="gantt-top"><div class="gantt-task gantt-column-head"><span>Nr.</span><span>Taak / fase</span><span>Start</span><span>Eind</span></div><div class="gantt-timehead"><div class="gantt-months"><span>November 2026</span><span>December 2026</span><span>Jan.</span></div><div class="gantt-weeks">{weeks}</div><div class="gantt-days">{dayhead}</div></div></div><div class="gantt-body">{''.join(rendered)}<div class="gantt-line empty"><div class="gantt-task"><span></span><span>Lege regel</span><span></span><span></span></div><div class="gantt-track"></div></div><svg class="gantt-links" data-gantt-dependencies viewBox="0 0 980 360" preserveAspectRatio="none" aria-hidden="true"><path d="M380 90H397V162H420M520 198H534V270H560M580 270H592V306H580"/><path class="link-tip" d="M414 158L420 162L414 166M554 266L560 270L554 274M586 302L580 306L586 310"/></svg></div><div class="gantt-bottom"><div class="gantt-foot-label">2 weken vóór en na het werk</div><div class="gantt-timehead"><div class="gantt-weeks">{weeks}</div><div class="gantt-days">{dayhead}</div></div></div></div></div>
<div class="gantt-legend"><span><i class="legend-dot blue"></i>Voorbereiding</span><span><i class="legend-dot purple"></i>Productie</span><span><i class="legend-dot teal"></i>Montage</span><span><i class="legend-dot amber"></i>Transport</span><span><i class="legend-dot grey"></i>Niet-planbaar</span></div>
<div class="schedule-bottom"><span data-gantt-feedback aria-live="polite">Selecteer een taak voor datums en uren.</span><button type="button" class="preview-enlarge" data-enlarge-preview aria-label="Vergroot de planning">{icon("expand")}Vergroten</button></div></div>'''

CAPACITY_WEEK=[("Voorbereiding","blue",[88,104,96,72],[120,120,120,96]),("Productie","purple",[224,184,160,80],[200,200,200,160]),("Montage","teal",[152,168,144,72],[160,160,160,128]),("Transport","amber",[36,24,32,16],[40,40,40,32])]
def capacity_matrix(icon):
    cols=["W50 · 7–13 dec.","W51 · 14–20 dec.","W52 · 21–27 dec.","W53 · 28 dec.–3 jan."]
    body=''
    for name,tone,load,avail in CAPACITY_WEEK:
        cells=''
        for p,a in zip(load,avail):
            percentage=round(p/a*100)
            cells+=f'<td class="{"capacity-over" if p>a else ""}"><span class="matrix-percent">{percentage}%</span><span class="matrix-meter"><i style="--fill:{min(percentage,125)/1.25}%"></i></span><span class="matrix-hours">{p} / {a} uur</span></td>'
        body+=f'<tr><th scope="row"><i class="legend-dot {tone}"></i>{name}</th>{cells}</tr>'
    cards=''
    for name,tone,load,avail in CAPACITY_WEEK:
        planned,capacity=load[0],avail[0]
        percent=round(planned/capacity*100)
        signal=f"{planned-capacity} uur te veel" if planned>capacity else f"{capacity-planned} uur ruimte"
        cards+=f'<article class="matrix-mobile-card {"capacity-over" if planned>capacity else ""}" data-department="{name}"><div><h4><i class="legend-dot {tone}"></i>{name}</h4><strong>{percent}%</strong></div><p class="matrix-card-hours">{planned} / {capacity} uur</p><p class="matrix-card-label">gepland / beschikbaar</p><span class="matrix-card-signal">{signal}</span></article>'
    mobile=f'<div class="matrix-mobile-summary"><label class="matrix-period-label">Periode<select data-matrix-period aria-label="Periode van de capaciteitskaarten">'+''.join(f'<option value="{i}">{name}</option>' for i,name in enumerate(cols))+'</select></label><div class="matrix-mobile-cards" data-matrix-cards aria-live="polite">'+cards+'</div></div>'
    return f'''<div class="capacity-matrix-card" data-capacity-matrix><div class="matrix-head"><div><span class="eyebrow">Voorbeeld Metaal · fictieve gegevens</span><h3>De bezetting in één blik.</h3></div><div class="scale-tabs" role="group" aria-label="Tijdschaal van de capaciteitsmatrix"><button type="button" data-capacity-scale="day" aria-pressed="false">Dag</button><button type="button" data-capacity-scale="week" aria-pressed="true">Week</button><button type="button" data-capacity-scale="month" aria-pressed="false">Maand</button></div></div><div class="matrix-scroll" tabindex="0" aria-label="Capaciteitsmatrix, horizontaal te verschuiven"><table class="capacity-matrix"><caption class="sr-only">Geplande en beschikbare uren per afdeling</caption><thead><tr><th scope="col">Afdeling</th>{''.join('<th scope="col">'+c+'</th>' for c in cols)}</tr></thead><tbody>{body}</tbody></table></div>{mobile}<p class="matrix-note" data-matrix-note aria-live="polite">Alle projecten van het voorbeeldbedrijf · weekoverzicht. Rood markeert meer geplande dan beschikbare uren. De tabel toont beide aantallen.</p></div>'''

def tour_cards(icon, button):
    cards=[("project-plannen","Een project plannen","Maak een project, verbind taken en bekijk de samenhang op de tijdlijn.","gantt",""),("capaciteit","Capaciteit beoordelen","Vergelijk geplande uren en beschikbaarheid. Bekijk beide weken na een wijziging.","chart","purple"),("bedrijf-inrichten","Een bedrijf inrichten","Kies afdelingen, werkweek en rollen voor uw eigen organisatie.","building","teal")]
    return '<div class="tour-grid">'+''.join(f'<article class="tour-card reveal"><div class="tour-card-art {tone}"><span class="icon-box {tone}">{icon(ic)}</span><div class="tour-mini-bars"><i></i><i></i><i></i></div></div><div class="tour-card-body"><span class="module-category">Begeleid voorbeeld</span><h3>{title}</h3><p>{copy}</p>{button("Start de rondleiding","/demo/"+slug+"/","secondary","play")}</div></article>' for slug,title,copy,ic,tone in cards)+'</div>'

TOURS={
"project-plannen":{"title":"Een project plannen","subtitle":"Van eerste project naar een samenhangende planning.","icon":"gantt","steps":[("Begin bij het project","Leg de projectnaam en de uren per afdeling vast. Een nieuw project begint met In te plannen.","project"),("Maak fasen en taken","Verdeel het werk over voorbereiding, productie en montage. De eigen afdelingskleuren keren overal terug.","gantt"),("Verbind het werk","Bekijk de opvolging tussen engineering, productie en montage. Selecteer een taak in het voorbeeld voor de gegevens.","gantt"),("Beoordeel een wijziging","Verschuif de voorbeelduren. Controleer ook de volgende periode voordat u een wijziging overneemt.","shift")]},
"capaciteit":{"title":"Capaciteit beoordelen","subtitle":"Van een bezettingssignaal naar een onderbouwde planningskeuze.","icon":"chart","steps":[("Begin met de beschikbare uren","Werkweken en niet-planbare dagen bepalen de capaciteit per afdeling. Bekijk geplande en beschikbare uren samen.","matrix"),("Kies de passende tijdschaal","Schakel tussen dag, week en maand. De afdelingskleuren blijven herkenbaar en ieder getal houdt dezelfde betekenis.","matrix"),("Onderzoek het knelpunt","Productie heeft in week 50 224 uur gepland bij 200 uur beschikbaar: 24 uur meer dan er past.","capacity"),("Controleer de volgende periode","Verplaats 40 uur en beoordeel beide weken. Het totale werk blijft gelijk; het knelpunt kan verschuiven.","shift")]},
"bedrijf-inrichten":{"title":"Een bedrijf inrichten","subtitle":"Een herkenbare werkomgeving met passende instellingen en toegang.","icon":"building","steps":[("Kies de bedrijfsomgeving","Controleer de bedrijfsnaam en uw rol. Eén gebruiker kan bij meerdere bedrijven horen met verschillende rechten.","company"),("Richt afdelingen in","Beheer namen en kleuren vanuit Instellingen. Bestaande projecturen blijven behouden wanneer een afdeling wordt verwijderd.","departments"),("Stel de werkweek in","Leg werkdagen en niet-planbare dagen vast. Die beschikbaarheid is de basis voor planning en capaciteit.","calendar"),("Geef passende toegang","Kies per medewerker een rol. Alleen een beheerder kan gebruikers beheren; een afdelingsplanner werkt binnen de toegewezen afdelingen.","roles")]}
}

# Fictional cases keep the same working controls and fixtures as the basic
# tours. Give each case its own decisions, calculations and follow-up steps.
CASE_STEPS = {
    "voorbeeld-metaal": [
        ("Uren voor de werkplaats", "Voor project VM-2601 begroot de werkplaats 344 uur. Daarvan gaan 184 uur naar productie. Hoeveel uur blijven er over voor voorbereiding, transport en montage samen?"),
        ("De staalproductie", "Bekijk de taken 2.1 en 2.2 in week 50. De ploeg heeft 144 uur voor de fabricage en 40 uur voor de afwerking. De lengte van een balk geeft de doorlooptijd aan. Selecteer de taak om de werkuren te zien."),
        ("De rit naar de bouwplaats", "Volg de lijn van taak 2.2 naar 3.1. De afwerking eindigt op vrijdag 11 december en het transport staat op maandag 14 december. Hoeveel werkdagen zitten er tussen beide taken?"),
        ("Een dag vertraging", "Het weekend biedt geen ruimte om de achterstand in te halen. Schuif de afwerking naar maandag en controleer de nieuwe transportdatum. Wanneer kan de montageploeg nu beginnen?"),
    ],
    "noord-montage": [
        ("Montage in week 50", "Zoek in de rij Montage de 152 geplande uren. De ploeg heeft 160 uur beschikbaar. Zou er nog een extra klus van acht uur bij passen? Vergelijk dat met de ruimte bij Transport."),
        ("De ploeg in week 51", "Kies het weekoverzicht en vergelijk de rij Montage in beide weken. In week 51 vraagt de montage al 168 uur. Schakel naar dagen om te zien hoe het werk over de week is verdeeld."),
        ("Ruimte bij productie", "Bij productie is in week 50 voor 24 uur te veel werk ingepland. In de week erna is nog maar 16 uur vrij. Wat gebeurt er met de bezetting als de afwerking in één keer moet gebeuren?"),
        ("De levering verschuiven", "Verplaats de 40 uur afwerking. Lees de nieuwe bezetting van productie af en kijk op de tijdlijn wanneer het staal de werkplaats verlaat. Past die datum bij de inzet van de monteurs?"),
    ],
    "meerdere-bedrijven": [
        ("Welk bedrijf is actief?", "Noord Montage vraagt om een klus te verplaatsen. Kijk waar de aanduiding Actief staat. In dit voorbeeld is Voorbeeld Metaal geopend. Kies bij uw eigen planning eerst de juiste bedrijfsomgeving."),
        ("Kleur en bedrijf", "Bij Voorbeeld Metaal staat groen voor Montage. Een andere organisatie kan die kleur aan een andere afdeling geven. Lees daarom bij een overdracht ook de afdelingsnaam."),
        ("Een zaterdagdienst", "Atelier Techniek vraagt of zaterdag een werkdag is. U ziet hier de werkweek van Voorbeeld Metaal. Welke kalender moet u raadplegen voordat u die vraag kunt beantwoorden?"),
        ("Lezen of wijzigen?", "U kunt de toegestane gegevens van Atelier Techniek bekijken. Wie mag daar de werkweek aanpassen? Vergelijk de rechten van een lezer met die van de bedrijfsbeheerder."),
    ],
}

def tour_page(slug, icon, browser, capacity, shift, company, *, case=None):
    t = TOURS[slug]
    if case:
        t = {**t, "steps": [
            (title, copy, kind)
            for (title, copy), (_, _, kind) in zip(CASE_STEPS[case], t["steps"], strict=True)
        ]}
    steps=''.join(f'<button type="button" class="tour-step {"active" if i==0 else ""}" data-tour-step="{i}" aria-current="{"step" if i==0 else "false"}"><span>{i+1}</span><span>{title}</span></button>' for i,(title,copy,kind) in enumerate(t['steps']))
    visuals={
      "project":'<div class="tour-project"><div class="tour-project-head"><span class="icon-box">'+icon("folder")+'</span><div><span class="eyebrow">Voorbeeld Metaal</span><h3>Werkplaats uitbreiding</h3></div><span class="tag">In te plannen</span></div><dl><div><dt>Projectnummer</dt><dd>VM-2601</dd></div><div><dt>Voorbereiding</dt><dd>64 uur</dd></div><div><dt>Productie</dt><dd>184 uur</dd></div><div><dt>Montage en transport</dt><dd>96 uur</dd></div></dl><p>Fictief project · 344 uur totaal</p></div>',
      "gantt":browser(),"matrix":capacity_matrix(icon),"capacity":capacity(),"shift":shift(True),"company":company(),
      "departments":'<div class="tour-settings"><h3>Afdelingen en kleuren</h3>'+''.join(f'<div class="setting-row"><span><i class="legend-dot {tone}"></i>{name}</span><strong>{color}</strong></div>' for name,tone,color in [("Voorbereiding","blue","Blauw"),("Productie","purple","Paars"),("Montage","teal","Groen"),("Transport","amber","Amber")])+'<p class="small">Afdelingen aanmaken en verwijderen gebeurt uitsluitend via Instellingen.</p></div>',
      "calendar":'<div class="tour-settings"><h3>De werkweek van Voorbeeld Metaal</h3><div class="tour-calendar">'+''.join(f'<div class="{"off" if i>4 else ""}"><b>{day}</b><span>{"Niet-planbaar" if i>4 else "8 uur"}</span></div>' for i,day in enumerate(["Ma","Di","Wo","Do","Vr","Za","Zo"]))+'</div><p>Voorbeeld: maandag tot en met vrijdag. Feestdagen en bedrijfssluitingen worden aanvullend vastgelegd.</p></div>',
      "roles":'<div class="tour-settings"><h3>Toegang die bij het werk past</h3>'+''.join(f'<div class="setting-row"><span>{icon("shield")}<b>{role}</b></span><span>{desc}</span></div>' for role,desc in [("Beheerder","Bedrijf, gebruikers en planning beheren"),("Planner","Planning bekijken en aanpassen"),("Afdelingsplanner","Binnen toegewezen afdelingen werken"),("Lezer","Toegestane gegevens bekijken")])+'</div>'
    }
    panels=''.join(f'<section class="tour-panel" data-tour-panel="{i}" {"hidden" if i else ""}><div class="tour-instruction"><span class="tag">Stap {i+1} van {len(t["steps"])}</span><h2 tabindex="-1">{title}</h2><p>{copy}</p></div>{visuals[kind]}</section>' for i,(title,copy,kind) in enumerate(t['steps']))
    return f'<div class="guided-tour" data-guided-tour="{slug}"><div class="tour-progress" role="navigation" aria-label="Stappen van de rondleiding">{steps}</div><div class="tour-stage">{panels}</div><div class="tour-controls"><button type="button" class="button secondary" data-tour-prev disabled>Vorige stap</button><span data-tour-progress aria-live="polite">Stap 1 van {len(t["steps"])}</span><button type="button" class="button" data-tour-next>Volgende stap</button></div><p class="small tour-disclaimer">Interactieve ontwerpdemonstratie met fictieve gegevens. Wijzigingen in deze rondleiding veranderen geen bedrijfsplanning.</p></div>'

MODULE_DETAILS={
"dashboard":("Begin bij wat vandaag aandacht vraagt.",["Bekijk de belangrijkste planningssignalen.","Ga door naar het betrokken project of overzicht.","Houd de geselecteerde bedrijfsomgeving in beeld."],"project-plannen"),
"projecten":("Een betrouwbare projectlijst als vertrekpunt.",["Leg kenmerken, status en afdelingsuren vast.","Nieuwe projecten starten als In te plannen.","Gereed gemelde projecten staan apart van de actieve selectie."],"project-plannen"),
"gantt":("Maak tijd, volgorde en werkzaamheden zichtbaar.",["Werk met fasen, taken en afhankelijkheden.","Wissel tussen dag-, week- en maandoverzicht.","Beoordeel revisies voordat u de actuele planning wijzigt."],"project-plannen"),
"capaciteit":("Vergelijk het werk met de beschikbare mensen.",["Bekijk geplande en beschikbare uren per afdeling.","Houd rekening met werkweek en niet-planbare dagen.","Controleer na een verschuiving ook de volgende periode."],"capaciteit"),
"afdelingsplanning":("Geef iedere afdeling een bruikbaar werkoverzicht.",["Bekijk werkzaamheden in de eigen afdelingscontext.","Houd vaste kleuren en namen uit Instellingen aan.","Stem de taakverdeling af met de totale projectplanning."],"capaciteit"),
"werkvoorraad":("Maak zichtbaar welk werk nog ingepland moet worden.",["Bekijk projecten die wachten op een planningskeuze.","Gebruik de projectgegevens en afdelingsuren als basis.","Vergelijk het komende werk met de beschikbare capaciteit."],"project-plannen"),
"resources":("Breng de planningsmiddelen van het bedrijf in beeld.",["Beheer medewerkers en andere beschikbare middelen.","Koppel de inzet aan herkenbare afdelingen.","Beoordeel beschikbaarheid vanuit de bedrijfsinstellingen."],"capaciteit"),
"conflicten":("Onderzoek signalen voordat ze uitvoeringsproblemen worden.",["Bekijk knelpunten in de planningscontext.","Controleer de betrokken taken en beschikbare uren.","Beoordeel een wijziging samen met de opvolgende werkzaamheden."],"capaciteit"),
"mijn-werk":("Maak het relevante werk voor de medewerker bereikbaar.",["Bekijk de werkzaamheden vanuit het medewerkersperspectief.","Behoud de koppeling met project en afdeling.","De werkelijke toegang volgt de toegewezen rol."],"project-plannen"),
"rollen-rechten":("Laat verantwoordelijkheden terugkomen in de toegang.",["De server controleert bedrijfslidmaatschap en rol.","Afdelingsplanners blijven binnen hun toegewezen afdelingen.","Een lezer kan de toegestane gegevens bekijken."],"bedrijf-inrichten"),
"projectoverzicht":("Bekijk een project in zijn geheel.",["Combineer voortgang, opmerkingen en projectinformatie.","Houd de urenbasis gekoppeld aan de projectgegevens.","Ga vanuit het project naar de relevante planning."],"project-plannen"),
"projectplanning":("Verbind de projectlijst met het planningsoverzicht.",["Plaats projecten in de juiste periode.","Beoordeel samenhang tussen werkzaamheden.","Behoud de actuele bedrijfs- en projectcontext."],"project-plannen"),
"planbord":("Verdeel het werk in een herkenbare planning.",["Bekijk werkzaamheden in het planbord.","Gebruik dezelfde afdelingen en projectgegevens.","Stem wijzigingen af met het totale werkoverzicht."],"project-plannen"),
"transportplanning":("Breng vervoer en uitvoering bij elkaar.",["Plan transportmiddelen, locaties en ritten.","Bekijk de relatie met productie en montage.","Houd de projectcontext zichtbaar bij wijzigingen."],"project-plannen"),
"rapporten":("Maak van de planning een afgebakend overzicht.",["Kies het rapport en de relevante selectie.","Beoordeel projecten, uren en aandachtspunten.","Controleer de gekozen periode en scenario bij export."],"capaciteit"),
"import-export":("Neem gegevens gecontroleerd mee.",["Beoordeel importgegevens voordat u ze overneemt.","Exporteer de benodigde bedrijfs- en planningsinformatie.","Bewaar een passende kopie vóór herstelhandelingen."],"bedrijf-inrichten"),
"instellingen":("Laat de omgeving aansluiten op de bedrijfswerkwijze.",["Beheer afdelingen en vaste kleuren op één plek.","Leg werkweek en niet-planbare dagen vast.","Behoud historische projecturen bij afdelingswijzigingen."],"bedrijf-inrichten"),
"auditlog":("Zoek vastgelegde wijzigingen terug.",["Bekijk handeling, datum en betrokken gebruiker.","Onderzoek de bijbehorende wijzigingsdetails.","Gebruik de historie bij beheer en afstemming."],"bedrijf-inrichten"),
"self-test":("Maak technische en inhoudelijke aandachtspunten zichtbaar.",["Voer de beschikbare preflightcontroles uit.","Lees de concrete melding voordat u handelt.","Een geslaagde deelcontrole is geen garantie voor ieder werkproces."],"bedrijf-inrichten")
}
