# R10 — capaciteitstotalen en periodekeuze

## Totalen bovenaan

De bovenste samenvatting heet **Capaciteit**, **Benodigd** en **Verschil**. Capaciteit en Benodigd gebruiken dezelfde neutrale tekstkleur. Een negatief verschil is rood, een positief verschil groen en nul neutraal.

De eerder afgesproken bron blijft gelden: Capaciteit is de som van de ingevulde projecturen voor de gekozen afdeling(en) en projectstatus. Benodigd is de som van de effectieve ingeplande uren over de volledige planning van die selectie. Verschil is Capaciteit min Benodigd. De afzonderlijke personeelscapaciteit uit medewerkersroosters blijft via **Personeelscapaciteit** bereikbaar.

De vaste projectkolommen blijven het projectbudget en de volledige planning vergelijken. De datumkolommen tonen alleen de gekozen periode. Het wijzigen van de periode verandert daarom de getoonde datumuren, zonder projectbudgetten of uren buiten de periode te wijzigen. Afdelings- en statusfilters blijven op de optellingen van toepassing. De totalen en afdelingssamenvattingen staan boven de projectregels, ook in het afdrukvoorbeeld.

## Periode kiezen

Naast de tijdschaal staat één keuzelijst voor de getoonde duur:

| Weergave | Vaste perioden | Vrije keuze |
|---|---|---|
| Dag | 2, 4, 8, 16 of 26 weken | Van–Tot |
| Week | 6, 8, 12 of 26 weken | Van–Tot |
| Maand | 2, 4, 6 of 12 maanden | Van–Tot |

De dagweergave blijft echte dagkolommen tonen; 26 weken zijn dus 182 afzonderlijke dagen. Weeknummers staan gegroepeerd boven de dagen. Maandperioden volgen kalendermaanden, inclusief schrikkeldagen en jaarovergangen.

Kies **Vrije periode**, vul **Van** en **Tot** in en kies **Toepassen**. Beide grensdagen horen bij de selectie. Een vrije periode behoudt exact dezelfde begin- en einddatum bij het omschakelen tussen dag, week en maand. De eerste en laatste week- of maandkolom kunnen daardoor een gedeeltelijke periode bevatten.

Bij een vrije periode verschuiven **Vorige periode** en **Volgende periode** de hele gekozen duur, zonder overlap of tussenruimte. **Vandaag** laat de vrije periode op vandaag beginnen en behoudt dezelfde duur. Vaste perioden houden hun bestaande navigatiestap per dag, week, maand of jaar.

Elke weergave onthoudt haar eigen gekozen vaste duur binnen de bestaande browsersessie. Een nieuwe vaste duur verlaat de vrije periode. Lege, ongeldige of omgekeerde datumgrenzen geven een melding naast de invoer; de laatst geldige tabel blijft zichtbaar. De bestaande maximale vrije periode van 1.100 kalenderdagen blijft gelden en wordt expliciet gevalideerd.

## Rechtstreeks wijzigen en afdrukken

De directe celbewerking blijft beschikbaar op iedere dag en in iedere gegroepeerde periode. Bij een vrije periode veranderen week- en maandbewerkingen alleen de dagen die werkelijk binnen die cel vallen. Uren buiten de selectie blijven behouden. Enter en Tab bevestigen, Escape annuleert en ongeldige invoer blijft zichtbaar bij de cel.

**Huidige periode** in het afdrukvenster gebruikt dezelfde begin- en einddatum als het scherm. Ook wanneer in het afdrukvenster een andere tijdschaal wordt gekozen, blijven de grenzen gelijk. De samenvatting bovenaan het rapport gebruikt eveneens de naam Capaciteit; de projectregels blijven herkenbaar als projectbudget versus hele planning.

De bestaande keuzes voor afdeling, projectstatus, inhoud en A4 tot A0 blijven beschikbaar. Lange perioden worden over leesbare kolomdelen verdeeld; de regelhoogte wordt niet naar de papierhoogte uitgerekt. De bestaande Gantt-afdrukafspraken blijven van toepassing.

## Verificatie en opslag

Deze wijziging gebruikt het bestaande gedeelde capaciteitsmodel, de canonieke daguren en de bestaande sessievoorkeuren. Er is geen wijziging aan het gegevensschema en geen databasemigratie.

De gerichte controles omvatten de gevraagde perioden, exacte datumgrenzen, schrikkeldagen en weeknummers rond de jaarwisseling, behoud van bronuren over tijdschalen, ongeldige invoer, navigatie, afdrukgrenzen en directe celbewerking. De uiteindelijke browser-, release- en publicatieresultaten worden afzonderlijk vastgelegd bij de vrijgave van de definitieve broncommit.
