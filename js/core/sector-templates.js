/* Reference templates are copied into the existing company template editor on demand. */
(() => {
  const sectors = [
    ["Staalbouw","Inmeten en uitgangspunten vastleggen","Werkplaatstekeningen vrijgeven","Montage controleren",[
      ["Complete staalconstructie","Onderdelen produceren en conserveren","Hoofddraagconstructie monteren"],
      ["Bedrijfshal","Spanten samenstellen","Spanten en windverband monteren"],
      ["Stalen trap","Trapbomen en treden maken","Trap en leuningen plaatsen"],
      ["Bordes","Bordesliggers en roosters voorbereiden","Bordes inclusief randbeveiliging monteren"],
      ["Renovatie staalconstructie","Aansluitingen op bestaand staal maken","Versterkingen gefaseerd aanbrengen"]]],
    ["Installatietechniek","Installatie opnemen","Werktekeningen afstemmen","Installatie testen en overdragen",[
      ["PV-installatie","Draagprofielen en panelen plaatsen","Omvormers aansluiten"],
      ["Elektrotechnische installatie","Kabelwegen en verdelers monteren","Groepen aansluiten"],
      ["Warmtepompinstallatie","Bron en afgiftesysteem aansluiten","Regeling instellen"],
      ["Ventilatie-installatie","Kanalen en luchtbehandeling plaatsen","Luchtdebieten inregelen"],
      ["Sanitaire installatie","Waterleidingen en afvoeren aanleggen","Sanitair aansluiten"]]],
    ["Bouw","Bouwplaats en maatvoering voorbereiden","Werkvolgorde afstemmen","Opleverpunten controleren",[
      ["Nieuwbouw woningbouw","Grondwerk en fundering uitvoeren","Casco bouwen en woning afwerken"],
      ["Utiliteitsbouw","Fundering en hoofddraagconstructie realiseren","Gebouwschil en binnenbouw uitvoeren"],
      ["Woningrenovatie","Bestaande afwerking selectief verwijderen","Nieuwe onderdelen en afwerking aanbrengen"],
      ["Aanbouw","Fundering en aansluiting op bestaand maken","Aanbouw wind- en waterdicht maken"],
      ["Verduurzaming gebouw","Isolatiemaatregelen uitvoeren","Gevelaansluitingen afwerken"]]],
    ["Productie","Productspecificaties vastleggen","Materialen en capaciteit voorbereiden","Eindcontrole uitvoeren",[
      ["Machinebouw","Machineonderdelen vervaardigen","Machine assembleren en proefdraaien"],
      ["Seriefabricage","Proefserie beoordelen","Productieserie draaien"],
      ["Assemblage","Onderdelensets samenstellen","Modules assembleren"],
      ["Plaatbewerking","Nesten en snijprogramma voorbereiden","Snijden, zetten en nabewerken"],
      ["Prototypebouw","Prototypeonderdelen vervaardigen","Prototype opbouwen en beproeven"]]],
    ["Civiel","Werkgebied en tracé opnemen","Uitvoeringsplan afstemmen","As-builtgegevens opleveren",[
      ["Wegenbouw","Onderbouw en fundering aanleggen","Wegdek en markering aanbrengen"],
      ["Riolering","Sleuf en bedding voorbereiden","Leidingen leggen en inspecteren"],
      ["Brugrenovatie","Tijdelijke voorzieningen aanbrengen","Brugonderdelen vervangen"],
      ["Terreininrichting","Grondwerk en afwatering realiseren","Verharding en inrichting plaatsen"]]],
    ["Onderhoud","Installatiehistorie controleren","Werkvergunning en toegang afstemmen","Werkbon en bevindingen afsluiten",[
      ["Preventief onderhoud","Inspectiepunten nalopen","Serviceonderdelen vervangen"],
      ["Storingsherstel","Storing lokaliseren","Herstelling uitvoeren en beproeven"],
      ["Revisiestop","Installatie demonteren en beoordelen","Gereviseerde delen monteren"],
      ["Inspectieronde","Meetpunten controleren","Afwijkingen registreren en opvolging plannen"]]],
    ["Logistiek","Lading en afleverafspraken vastleggen","Voertuig en personeel plannen","Aflevering bevestigen",[
      ["Transportplanning","Rit en laadvolgorde voorbereiden","Laden, vervoeren en lossen"],
      ["Magazijnverplaatsing","Locaties en voorraad inventariseren","Voorraad verplaatsen en natellen"],
      ["Distributieronde","Zendingen per route bundelen","Distributieronde uitvoeren"],
      ["Bouwplaatslogistiek","Tijdsloten en losplaatsen plannen","Leveringen ontvangen en verdelen"]]],
    ["Engineering","Uitgangspunten vastleggen","Ontwerp afstemmen","Ontwerp controleren en vrijgeven",[
      ["Detailengineering","Aansluitdetails uitwerken","Detailtekeningen samenstellen"],
      ["Constructief ontwerp","Belastingen en combinaties bepalen","Constructie dimensioneren"],
      ["BIM-coördinatie","Aspectmodellen samenvoegen","Knelpunten oplossen en modellen bijwerken"],
      ["Werkvoorbereiding","Materiaal- en bewerkingslijsten opstellen","Werkpakketten voor uitvoering samenstellen"]]],
    ["Afbouw","Ruimten inmeten","Materialen en details afstemmen","Afwerking schouwen",[
      ["Interieurbouw","Interieurelementen produceren","Elementen plaatsen en stellen"],
      ["Scheidingswanden","Profielen en isolatie aanbrengen","Wanden sluiten en afwerken"],
      ["Plafondmontage","Ophangpunten en raster monteren","Plafondvelden invullen"],
      ["Vloerafwerking","Ondervloer voorbereiden","Vloerbedekking aanbrengen"]]],
    ["Energie","Aansluitvoorwaarden inventariseren","Technisch ontwerp vrijgeven","Inbedrijfstelling vastleggen",[
      ["Zonnepark","Onderconstructie en panelen monteren","Bekabeling en omvormers aansluiten"],
      ["Laadinfrastructuur","Voedingen en laadpunten installeren","Laadbeheer configureren"],
      ["Batterijopslag","Opslagsysteem plaatsen","Vermogensregeling testen"],
      ["Warmtenet","Leidingtracé aanleggen","Aansluitingen en regelstations beproeven"]]],
    ["Dienstverlening","Opdracht en resultaat afbakenen","Aanpak afstemmen","Resultaat met opdrachtgever bespreken",[
      ["Adviesproject","Gegevens analyseren","Adviesrapport uitwerken"],
      ["Training","Programma en lesmateriaal verzorgen","Training uitvoeren"],
      ["Implementatiebegeleiding","Proces en werkinstructies inrichten","Gebruikers begeleiden"],
      ["Auditproject","Bewijs verzamelen en interviews houden","Bevindingen rapporteren"]]],
    ["Algemeen","Doel en randvoorwaarden vastleggen","Werkpakket voorbereiden","Resultaat accepteren",[
      ["Basisproject","Uitvoering starten","Werkpakket afronden"],
      ["Fasering op hoofdlijnen","Deelresultaten per fase opleveren","Overgangen beoordelen"],
      ["Evenement","Locatie en leveranciers vastleggen","Evenement uitvoeren en afbouwen"],
      ["Verhuisproject","Inventaris labelen en inpakken","Verplaatsen en werkplekken inrichten"],
      ["Pilotproject","Proefopstelling realiseren","Resultaten evalueren"]]]
  ];
  const entries = sectors.flatMap(([sector,intake,design,delivery,variants])=>
    variants.map(([name,first,second])=>({sector,name,id:"catalog-"+name.toLowerCase().replace(/[^a-z0-9]+/g,"-"),
      phases:[["Voorbereiding",intake,design],["Uitvoering",first,second],["Oplevering",delivery]]})));
  const detailed = [
  {
    "sector": "Staalbouw",
    "name": "Staalbouw – engineering tot montage",
    "id": "catalog-detail-1",
    "phases": [
      [
        "Opname en uitgangspunten",
        "Contract en constructiestukken beoordelen",
        "Inmeten en peilmaten controleren",
        "Uitgangspunten en raakvlakken vastleggen"
      ],
      [
        "Engineering",
        "Hoofdconstructie modelleren",
        "Verbindingen en details afstemmen",
        "Berekeningen en model vrijgeven"
      ],
      [
        "Werkvoorbereiding",
        "Werkplaatstekeningen maken en controleren",
        "Stuklijsten en NC-bestanden vrijgeven",
        "Staal, bouten en ankers bestellen"
      ],
      [
        "Productie",
        "Zagen, boren en snijden",
        "Samenstellen en lassen",
        "Maatvoering en lascontrole uitvoeren"
      ],
      [
        "Conservering en transport",
        "Oppervlaktebehandeling uitvoeren",
        "Conservering controleren",
        "Transport en montagevolgorde voorbereiden"
      ],
      [
        "Montage en oplevering",
        "Ankers en beton controleren",
        "Staalconstructie en windverband monteren",
        "Eindcontrole en certificatenboek opleveren"
      ]
    ]
  },
  {
    "sector": "Staalbouw",
    "name": "Staalbouw – werkplaatsproductie",
    "id": "catalog-detail-2",
    "phases": [
      [
        "Vrijgave",
        "Tekeningen en revisies controleren",
        "Materiaal en certificaten controleren"
      ],
      [
        "Voorbewerken",
        "Zaag- en snijlijsten voorbereiden",
        "Profielen zagen en boren",
        "Platen snijden en kanten"
      ],
      [
        "Samenstellen",
        "Lasvolgorde en mallen voorbereiden",
        "Onderdelen hechten en maatvoeren"
      ],
      [
        "Lassen en controleren",
        "Lassen volgens werkpakket",
        "Las- en maatcontrole registreren",
        "Onderdelen merken en vrijgeven"
      ]
    ]
  },
  {
    "sector": "Staalbouw",
    "name": "Staalbouw – montage bedrijfshal",
    "id": "catalog-detail-3",
    "phases": [
      [
        "Voorbereiding",
        "Montageplan en hijsplan afstemmen",
        "Poeren en ankers inmeten",
        "Kraan en hoogwerkers plannen"
      ],
      [
        "Hoofdconstructie",
        "Kolommen plaatsen en schoren",
        "Spanten en liggers monteren",
        "Windverbanden en drukkokers monteren"
      ],
      [
        "Secundair staal",
        "Gordingen en randliggers monteren",
        "Gevelregels en voorzieningen monteren"
      ],
      [
        "Oplevering",
        "Constructie stellen en bouten controleren",
        "Montagepunten afwerken",
        "Eindcontrole vastleggen"
      ]
    ]
  },
  {
    "sector": "Staalbouw",
    "name": "Staalbouw – stalen trap en leuning",
    "id": "catalog-detail-4",
    "phases": [
      [
        "Opname",
        "Verdiepingshoogte en sparingen inmeten",
        "Looplijn en aansluitingen afstemmen"
      ],
      [
        "Engineering",
        "Trapbomen en bordessen detailleren",
        "Leuningen en bevestigingen uitwerken",
        "Tekeningen ter goedkeuring aanbieden"
      ],
      [
        "Productie",
        "Trapbomen, treden en leuningen maken",
        "Proefpassen en controleren",
        "Conserveren en verpakken"
      ],
      [
        "Montage",
        "Bevestigingspunten controleren",
        "Trap, bordes en leuningen plaatsen",
        "Maatvoering en afwerking opleveren"
      ]
    ]
  },
  {
    "sector": "Staalbouw",
    "name": "Staalbouw – verzinken en coaten",
    "id": "catalog-detail-5",
    "phases": [
      [
        "Voorbereiding",
        "Conserveringseisen vastleggen",
        "Ontluchting en afwatering controleren",
        "Transport naar verzinker plannen"
      ],
      [
        "Verzinken",
        "Voorbehandelen en verzinken",
        "Zinklaag en maatvoering controleren"
      ],
      [
        "Coaten",
        "Voorbehandeling voor duplex uitvoeren",
        "Coating aanbrengen en controleren"
      ],
      [
        "Vrijgave",
        "Beschadigingen bijwerken",
        "Certificaten verzamelen",
        "Verpakken en retourtransport plannen"
      ]
    ]
  },
  {
    "sector": "Staalbouw",
    "name": "Staalbouw – ankerplan en funderingscontrole",
    "id": "catalog-detail-6",
    "phases": [
      [
        "Uitgangspunten",
        "Stramienen en peilen vastleggen",
        "Beton- en ankergegevens afstemmen"
      ],
      [
        "Engineering",
        "Voetplaten en ankers detailleren",
        "Ankerplan en ankerlijst controleren",
        "Ankerplan vrijgeven"
      ],
      [
        "Uitvoering",
        "Ankers en mallen leveren",
        "Beton en ankerposities inmeten"
      ],
      [
        "Vrijgave montage",
        "Afwijkingen en stelruimte beoordelen",
        "Montagevrijgave vastleggen"
      ]
    ]
  },
  {
    "sector": "Staalbouw",
    "name": "Staalbouw – renovatie en versterking",
    "id": "catalog-detail-7",
    "phases": [
      [
        "Opname",
        "Bestaande constructie opnemen",
        "Afwijkingen en bereikbaarheid vastleggen"
      ],
      [
        "Planvorming",
        "Tijdelijke ondersteuning berekenen",
        "Fasering en uitvoeringsplan afstemmen"
      ],
      [
        "Voorbereiding",
        "Versterkingen detailleren",
        "Onderdelen produceren en controleren"
      ],
      [
        "Uitvoering",
        "Ondersteuning plaatsen",
        "Bestaande onderdelen aanpassen",
        "Versterkingen monteren"
      ],
      [
        "Oplevering",
        "Aansluitingen en lassen controleren",
        "Ondersteuning vrijgeven en verwijderen",
        "As-builtmodel opleveren"
      ]
    ]
  },
  {
    "sector": "Staalbouw",
    "name": "Staalbouw – certificaten en kwaliteitsdossier",
    "id": "catalog-detail-8",
    "phases": [
      [
        "Dossieropzet",
        "Contractuele eisen verzamelen",
        "Documentenregister opstellen"
      ],
      [
        "Materiaal",
        "Materiaalcertificaten koppelen",
        "Bout- en ankercertificaten verzamelen"
      ],
      [
        "Productie",
        "Lasdocumenten en controles verzamelen",
        "Maat- en conserveringscontroles registreren"
      ],
      [
        "Oplevering",
        "Dossier controleren op volledigheid",
        "Certificatenboek samenstellen en overdragen"
      ]
    ]
  },
  {
    "sector": "Bouw",
    "name": "Bouw – complete nieuwbouw woning",
    "id": "catalog-detail-9",
    "phases": [
      [
        "Voorbereiding",
        "Ontwerp en vergunning afstemmen",
        "Werkbegroting en inkoop voorbereiden"
      ],
      [
        "Fundering",
        "Bouwplaats en maatvoering uitzetten",
        "Grondwerk en fundering uitvoeren"
      ],
      [
        "Casco",
        "Vloeren en dragende wanden plaatsen",
        "Dakconstructie monteren"
      ],
      [
        "Wind- en waterdicht",
        "Gevels en kozijnen plaatsen",
        "Dakbedekking en aansluitingen afwerken"
      ],
      [
        "Installaties en afbouw",
        "Ruwbouwinstallaties aanleggen",
        "Wanden, plafonds en vloeren afwerken",
        "Installaties afmonteren en testen"
      ],
      [
        "Oplevering",
        "Vooroplevering uitvoeren",
        "Restpunten herstellen",
        "Woning en dossier overdragen"
      ]
    ]
  },
  {
    "sector": "Bouw",
    "name": "Bouw – dak en gevel renovatie",
    "id": "catalog-detail-10",
    "phases": [
      [
        "Opname",
        "Dak en gevel opnemen",
        "Asbest- en materiaalonderzoek afstemmen"
      ],
      [
        "Voorbereiding",
        "Details en isolatie afstemmen",
        "Materialen en steiger bestellen"
      ],
      [
        "Uitvoering",
        "Bestaande bekleding gefaseerd verwijderen",
        "Isolatie en nieuwe bekleding plaatsen",
        "Zetwerk en hemelwaterafvoer monteren"
      ],
      [
        "Oplevering",
        "Waterdichtheid en aansluitingen controleren",
        "Garantie- en onderhoudsgegevens opleveren"
      ]
    ]
  },
  {
    "sector": "Bouw",
    "name": "Bouw – fundering en betonwerk",
    "id": "catalog-detail-11",
    "phases": [
      [
        "Voorbereiding",
        "Grondonderzoek en funderingsadvies beoordelen",
        "Bekisting en wapening voorbereiden"
      ],
      [
        "Grondwerk",
        "Maatvoering uitzetten",
        "Ontgraven en ondergrond controleren"
      ],
      [
        "Betonwerk",
        "Bekisting, wapening en ankers plaatsen",
        "Wapening en instortvoorzieningen controleren",
        "Beton storten en nabehandelen"
      ],
      [
        "Vrijgave",
        "Ontkisten en maatvoering controleren",
        "Betonsterkte en montagevrijgave vastleggen"
      ]
    ]
  },
  {
    "sector": "Bouw",
    "name": "Bouw – verbouwing praktijkruimte",
    "id": "catalog-detail-12",
    "phases": [
      [
        "Voorbereiding",
        "Ruimten en bestaande installaties opnemen",
        "Indeling en afwerking afstemmen"
      ],
      [
        "Ruwbouw",
        "Selectief slopen en afvoeren",
        "Wanden en plafonds opbouwen",
        "Installaties aanpassen"
      ],
      [
        "Afwerking",
        "Wanden en plafonds schilderen",
        "Vloer egaliseren en leggen",
        "Plinten en verlichting monteren"
      ],
      [
        "Oplevering",
        "Installaties testen",
        "Schoonmaken en restpunten oplossen",
        "Ruimte overdragen"
      ]
    ]
  },
  {
    "sector": "Onderhoud",
    "name": "Onderhoud – jaarlijkse machine-inspectie",
    "id": "catalog-detail-13",
    "phases": [
      [
        "Voorbereiding",
        "Onderhoudshistorie beoordelen",
        "Inspectieplanning en stilstand afstemmen"
      ],
      [
        "Inspectie",
        "Mechanische delen inspecteren",
        "Elektrische beveiligingen controleren",
        "Meetwaarden en afwijkingen vastleggen"
      ],
      [
        "Herstel",
        "Onderdelen vervangen en afstellen",
        "Proefdraaien en veiligheid controleren"
      ],
      [
        "Afsluiting",
        "Onderhoudsrapport opleveren",
        "Vervolgacties inplannen"
      ]
    ]
  },
  {
    "sector": "Onderhoud",
    "name": "Onderhoud – geplande productiestop",
    "id": "catalog-detail-14",
    "phases": [
      [
        "Voorbereiding",
        "Stopomvang en kritieke onderdelen bepalen",
        "Personeel en reservedelen reserveren",
        "Werkvergunningen afstemmen"
      ],
      [
        "Veiligstellen",
        "Installatie uitschakelen en veiligstellen",
        "Werkgebied vrijgeven"
      ],
      [
        "Uitvoering",
        "Onderdelen demonteren en beoordelen",
        "Reparatie en vervanging uitvoeren",
        "Installatie monteren"
      ],
      [
        "Herstart",
        "Veiligheidscontrole uitvoeren",
        "Testen en in bedrijf stellen",
        "Stop evalueren en dossier bijwerken"
      ]
    ]
  },
  {
    "sector": "Onderhoud",
    "name": "Onderhoud – gebouwinspectie en herstel",
    "id": "catalog-detail-15",
    "phases": [
      [
        "Opname",
        "Gebouw en onderhoudshistorie opnemen",
        "Inspectiepunten en toegang plannen"
      ],
      [
        "Inspectie",
        "Dak, gevel en constructie beoordelen",
        "Afwijkingen en prioriteiten vastleggen"
      ],
      [
        "Herstel",
        "Herstelwerk voorbereiden",
        "Gebreken herstellen en controleren"
      ],
      [
        "Afsluiting",
        "Inspectierapport overdragen",
        "Meerjarenonderhoud bijwerken"
      ]
    ]
  },
  {
    "sector": "Onderhoud",
    "name": "Onderhoud – servicebezoek",
    "id": "catalog-detail-16",
    "phases": [
      [
        "Melding",
        "Servicevraag en storing vastleggen",
        "Bezoek en benodigde onderdelen plannen"
      ],
      [
        "Uitvoering",
        "Diagnose en metingen uitvoeren",
        "Herstel en afstelling uitvoeren"
      ],
      [
        "Controle",
        "Werking en veiligheid testen",
        "Gebruiker informeren"
      ],
      [
        "Afsluiting",
        "Werkbon en materiaalverbruik registreren",
        "Vervolgafspraak vastleggen"
      ]
    ]
  },
  {
    "sector": "Engineering",
    "name": "Engineering – Tekla model en productiedata",
    "id": "catalog-detail-17",
    "phases": [
      [
        "Start",
        "Bronmodellen en tekeningen verzamelen",
        "Stramienen, peilen en fasering vastleggen"
      ],
      [
        "Modelleren",
        "Profielen en hoofdconstructie modelleren",
        "Verbindingen en details uitwerken",
        "Modelcontrole en clashcontrole uitvoeren"
      ],
      [
        "Goedkeuring",
        "Overzichten en ankerplan ter controle aanbieden",
        "Opmerkingen en revisies verwerken"
      ],
      [
        "Productie",
        "Werkplaatstekeningen nummeren en controleren",
        "NC, DXF en stuklijsten exporteren",
        "IFC en productiegegevens vrijgeven"
      ]
    ]
  },
  {
    "sector": "Engineering",
    "name": "Engineering – revisie en wijzigingsbeheer",
    "id": "catalog-detail-18",
    "phases": [
      [
        "Registratie",
        "Nieuwe revisie en wijzigingsverzoek registreren",
        "Model- en tekeningverschillen beoordelen"
      ],
      [
        "Beoordeling",
        "Gevolgen voor materiaal en planning vastleggen",
        "Meer- en minderwerk afstemmen"
      ],
      [
        "Verwerking",
        "Model en tekeningen aanpassen",
        "Wijzigingen controleren en vrijgeven"
      ],
      [
        "Communicatie",
        "Vastgelegde revisie delen",
        "Ontvangst en acties opvolgen",
        "Oude werkpakketten intrekken"
      ]
    ]
  },
  {
    "sector": "Engineering",
    "name": "Engineering – constructieberekeningen",
    "id": "catalog-detail-19",
    "phases": [
      [
        "Uitgangspunten",
        "Belastingen en randvoorwaarden vastleggen",
        "Constructieschema en materialen bepalen"
      ],
      [
        "Berekenen",
        "Hoofddraagconstructie berekenen",
        "Verbindingen en stabiliteit controleren",
        "Fundatiebelastingen afstemmen"
      ],
      [
        "Controle",
        "Interne controle uitvoeren",
        "Opmerkingen verwerken"
      ],
      [
        "Oplevering",
        "Berekeningsrapport vrijgeven",
        "Rapport en model overdragen"
      ]
    ]
  },
  {
    "sector": "Engineering",
    "name": "Engineering – BIM-coördinatie bouwproject",
    "id": "catalog-detail-20",
    "phases": [
      [
        "Start",
        "Modelafspraken en coördinaten controleren",
        "Aspectmodellen verzamelen"
      ],
      [
        "Coördinatie",
        "Modellen samenvoegen",
        "Clashes en raakvlakken registreren",
        "Acties verdelen en bespreken"
      ],
      [
        "Verwerking",
        "Modelwijzigingen ontvangen en controleren",
        "Open knelpunten opnieuw beoordelen"
      ],
      [
        "Vrijgave",
        "Gecoördineerd model vrijgeven",
        "As-builtgegevens verzamelen en overdragen"
      ]
    ]
  }
];
  entries.push(...detailed);
  function instantiate(entry,id){
    let prev="";
    const phases=entry.phases.map(([name,...tasks],i)=>({id:id+"-ph"+(i+1),name,colorKey:"c"+(i+1),
      tasks:tasks.map((name,j)=>{
        const taskId=id+"-t"+(i+1)+"-"+(j+1);
        const task={id:taskId,name,days:1,hours:0,dept:"",predecessorExplicit:true,pred:prev?prev+"FS":""};
        prev=taskId;return task;
      })}));
    for(const [i,defaults] of (entry.defaults||[]).entries())for(const task of phases[i]?.tasks||[]){
      Object.assign(task,defaults,{department:defaults.dept,afdeling:defaults.dept});
    }
    return {id,name:entry.name,sector:entry.sector,catalogId:entry.id,phases};
  }
  globalThis.CWSSectorTemplates=Object.freeze({entries,instantiate});
})();
