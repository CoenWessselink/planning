# Detailplanning R04

Basis op 15 december 2026 is CoenWessselink/planning op df30a87.
De knop Uren opent een dagvenster in Gantt, Capaciteit, Planbord en de resourcelaag.
Wissel tussen taken, personeel, machines en materieel. De lijst gebruikt bestaande boekingen.
Nieuwe toewijzingen en nachtdiensten blijven in het planbord. Taakregels zonder tijd zijn via hun naam te bewerken.

De bestaande dagplanning verzorgt bronkoppelingen, roosters, validatie en opslag via planningAssignments.
Verslepen of aan een rand trekken maakt een voorstel. Opslaan bevestigt de tijd en optioneel de herberekening van benodigde mensuren. Bij ontbrekende bezetting volgt de berekening het bedrijfsrooster of, als dat ontbreekt, de eerste medewerker. Zonder rooster zijn geen pauzes bekend. Uurcapaciteit toont alleen bekende tijdvakken. De planning gebruikt de lokale klok van de browser.

Geen nieuwe configuratievariabelen of databasewijzigingen. Publicatie via de bestaande statische app-build na integratie. Geen wijziging in Material of WeldInspect Pro.

## Controle

Playwright met lokale D1 en fictieve bedrijven. Zie tests/release/e2e/hour-r04.spec.mjs voor tijden, conflicten, pauzes, mobiele breedte, inhoud van de afdruk en de opgeslagen Gantt-bron. Bestaande tests voor slepen, afdrukken, projectaanmaak, daguren, kolomuitlijning, periodes en capaciteitsoverzichten zijn meegenomen. Fysieke afdruk en productie zijn niet getest.
