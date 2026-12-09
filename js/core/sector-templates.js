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
  function instantiate(entry,id){
    let prev="";
    const phases=entry.phases.map(([name,...tasks],i)=>({id:id+"-ph"+(i+1),name,colorKey:"c"+(i+1),
      tasks:tasks.map((name,j)=>{
        const taskId=id+"-t"+(i+1)+"-"+(j+1);
        const task={id:taskId,name,days:1,hours:0,dept:"",predecessorExplicit:true,pred:prev?prev+"FS":""};
        prev=taskId;return task;
      })}));
    return {id,name:entry.name,sector:entry.sector,catalogId:entry.id,phases};
  }
  globalThis.CWSSectorTemplates=Object.freeze({entries,instantiate});
})();
