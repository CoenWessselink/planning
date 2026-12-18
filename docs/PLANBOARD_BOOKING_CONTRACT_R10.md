# Planbord R10 — behoefte, inzet en expliciete wijzigingen

`hours: null` betekent onbekend; `0` is een expliciet bekend nulpunt. Een concept kan onbekende behoefte behouden. Vrijgave vereist een schatting. Bij ontbrekende toegewezen tijd/uren blijven ook toegewezen uren en vrije capaciteit onbekend. Bekende subtotaalvelden blijven beschikbaar.

Een nieuwe resourceboeking gebruikt `CWS_DayPlanningModel.reservation(state, fields)` en `demandMode: "reservation"`. De expliciete uren beschrijven de inzet. De boeking voegt geen tweede taak-/projectbehoefte toe. Beide officiële capaciteitsbronnen slaan deze extra behoeftebijdrage over. Werkvoorraad behoudt de oorspronkelijke taak-/projectbehoefte. Tekorten worden per project, datum en gekoppeld werkitem/taak berekend; overbezetting op het ene werk verbergt geen tekort op het andere.

`bookingMode: "daily-hours"` of `"total-hours"` kan een bekend mensurentotaal zonder verzonnen begintijd bewaren. Zonder tijdvak wordt dit gelijk over de expliciet gekoppelde mensen verdeeld. Bekende dagcapaciteit blijft een harde grens. Exacte vrije tijdvakken worden niet uit een onbekende reservering afgeleid. `fixed-times` gebruikt de werkelijke tijdvakken en pauzes. Een machineperiode en middelenhoeveelheden blijven afzonderlijk.

## Projectverplaatsing

De gewone state-API blijft ongemerkte project-/taak-/bronwijzigingen weigeren. Alleen de expliciete POST `/api/dayplanning-command` berekent een projectverplaatsing op de server. Het verzoek bevat een stabiele UUID `operationId`, `baseVersion`, `type: "transfer"`, `assignmentIds`, `targetProjectId`, `detachTask: true` en eventueel `shift: {days, minutes}`. Een geselecteerde medewerker of middel kan apart worden verplaatst via `occurrence: {kind: "employee" | "resource", resourceId}`.

Bij een hele boeking blijft de boekings-ID gelijk. Oorspronkelijke behoefte wordt als niet toegewezen behoefte bij het bronproject behouden. Bij een deel van een ploeg/middelenpakket blijft de oorspronkelijke ID bij het restant; de verplaatste toewijzing krijgt een stabiele kind-ID voor deze bewerking. De andere mensen en middelen houden hun bestaande project, tijden en behoefte. De verplaatste inzet verliest een onverenigbare actieve taak-/werkitemkoppeling; de onveranderbare herkomst en audit verwijzen naar de bron. Begonnen, vrijgegeven, vastgezet en werkelijk geboekt werk kan hiermee niet worden omzeild.

De server controleert bron, doel en resources binnen de actuele bedrijfs-/afdelings-/projectrechten en het bedrijfspakket. Een project-only Gantt-uitnodiging geeft geen Capacity-/Planbordschrijfrecht. Bedrijfslidmaatschap en relevante rechten worden opnieuw binnen de atomaire CAS-transactie gecontroleerd. State, audit en unieke bewerkingsontvangst slagen samen. Een identieke retry levert dezelfde ontvangst zonder tweede boeking; een verouderde versie of ongeldige deelactie slaat niets op.

## Reeksen

`createSeries` gebruikt een stabiele bewerkings-ID voor deterministische boekings-/reeks-/herhalingsidentiteiten. Kopieën beginnen zonder werkelijke uren of overgenomen vrijgavebewijs. `editSeries` ondersteunt `this` en `future`, wijzigen of verwijderen, met expliciete preview van behouden regels. De toekomstige scope gebruikt de oorspronkelijke herhalingsindex; een los versleepte uitzondering verdwijnt niet omdat haar datum is gewijzigd. Eerdere historie, andere uitzonderingen en beschermd werk blijven behouden. De gewone atomaire state-opslag en rechtencontroles gelden voor de volledige batch. Reeksidentiteit en oorspronkelijke datum kunnen niet via een willekeurige clientwijziging herschreven worden.

## Archiveren

Archiveren van een gebruikte resource bewaart ongewijzigde bestaande reserveringen en hun historische/geplande inzet. De server staat de inactieve verwijzing alleen toe wanneer alle planningsvelden gelijk zijn aan de opgeslagen versie. Nieuwe of verplaatste inzet op de inactieve resource wordt geweigerd. Archiveren creëert geen account en verplaatst geen werk.

## Bewust behouden zachte overbelasting

Normaal opslaan of slepen blijft personeels-/resource-overlap en overschrijding van bekende daguren weigeren. Een bevoegde planner kan uitsluitend via de expliciete commandactie `acknowledge-overbooking` een concrete kandidaat met verplichte reden bevestigen. De server bepaalt actor en tijdstip en koppelt de bevestiging aan de actuele resource/dag/reserveringscontext. De waarschuwing blijft met actor en reden zichtbaar na herladen. Verandering van datum, tijden, resources of conflictcontext maakt de bevestiging onbruikbaar. Rechten, bronscope, gesloten dagen, afwezigheid/onderhoud, ongeldige tijdvakken en vastgezet werk blijven harde controles. Een willekeurige statewijziging kan geen bevestiging toevoegen of herschrijven.

## Ploegen als momentopname

`CWSPlanboardTeams.capture/attach` legt naam, concrete medewerker-IDs en middelenhoeveelheden vast. `teamIds` bevat actieve groepskoppelingen; `teamSnapshots` bewaart onveranderbare historie. Later hernoemen, archiveren of wijzigen van de masterploeg herschrijft bestaande inzet niet. Expliciet ontkoppelen maakt de huidige toewijzingen individueel en bewaart de historische snapshot. Een team-occurrence kan apart worden verplaatst met behoud van onafhankelijke extra toewijzingen; de API blokkeert een ambigue gedeelde toewijzing tussen twee actieve ploeggroepen.
