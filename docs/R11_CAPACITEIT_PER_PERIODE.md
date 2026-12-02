# R11 — beschikbare afdelingsuren per periode

## Gebruikerscorrectie op R10

De gebruiker heeft de gewenste bovenste capaciteitsvergelijking verduidelijkt met Productie: **640 uur beschikbare capaciteit per normale werkweek**, **777,57 uur benodigd in week 1 van 2027** en daarmee **−137,57 uur verschil**. Deze correctie vervangt de R10-definitie voor de bovenste capaciteitsmeting. De overige goedgekeurde werking en de projectbudgetkolommen blijven behouden.

Capaciteit wordt berekend uit de beschikbare uren van de gekozen afdeling: actieve medewerkers, hun werkweek en kalender, de bedrijfskalender en eventuele expliciete dagcorrecties. Benodigd komt uit de effectieve planninguren binnen precies dezelfde datumgrenzen. Projectstatus begrenst de benodigde projecturen; de beschikbare personeelsuren worden door de gekozen afdeling en kalender bepaald.

De broncontrole op een afzonderlijke kopie van versie 3797 bevestigt zestien actieve medewerkers voor Productie en 128 uur per werkdag. Een normale werkweek is dus 640 uur. De bedrijfssluiting maakt week 52 van 2026 en week 53 van 2026 volledig niet-werkbaar. Deze aantallen staan niet vast in de programmatuur: de berekening blijft de actuele bron volgen.

## Samenvatting boven de projectregels

Onder de datumkoppen staan altijd drie samenvattingsrijen:

| Rij | Inhoud van iedere dag-, week- of maandkolom | Kleur |
|---|---|---|
| Capaciteit | Beschikbare afdelingsuren binnen de kolom | Neutraal |
| Benodigd | Effectieve planninguren binnen de kolom | Neutraal |
| Verschil | Capaciteit min Benodigd | Negatief rood, positief groen, nul neutraal |

De samenvatting gebruikt dezelfde kalenderkolommen als de projectregels. Niet-werkbare kolommen blijven grijs. Nulwaarden zijn in deze berekende samenvatting zichtbaar; lege project-datumcellen blijven leeg. De samenvattingsrijen zijn berekende uitkomsten. De bestaande projectcellen blijven rechtstreeks bewerkbaar en rekenen de bovenste waarden opnieuw door.

Voor de gecontroleerde Productie-selectie levert dat op:

| Week | Capaciteit | Benodigd | Verschil |
|---|---:|---:|---:|
| W49 2026 | 640 | 621,64 | 18,36 |
| W50 2026 | 640 | 714,72 | −74,72 |
| W51 2026 | 640 | 690,76 | −50,76 |
| W52 2026 | 0 | 0 | 0 |
| W53 2026 | 0 | 0 | 0 |
| W01 2027 | 640 | 777,57 | −137,57 |
| W02 2027 | 640 | 1.110,73 | −470,73 |
| W03 2027 | 640 | 1.069,65 | −429,65 |

## Totaal gekozen periode

De losse totaalbalk vermeldt expliciet **Totaal gekozen periode** en het bijbehorende datumbereik. Hij telt alle inbegrepen datums op. Voor de acht weken van 30 november 2026 t/m 24 januari 2027 zijn dat 3.840 uur capaciteit, 4.985,06 uur benodigd en −1.145,06 uur verschil. De wekelijkse 640 uur blijft onder iedere volledige werkweek zichtbaar.

De totaalsom rondt de oorspronkelijke bronuren eenmaal af. Zij wordt niet opnieuw opgebouwd uit al afgeronde dag-, week- of maandcellen, omdat dit een verschil van 0,01 uur kan veroorzaken en schaalwisselingen dezelfde bronuren moeten behouden.

Acties op deze periodecijfers openen de bijbehorende afdelingscapaciteit of de planninguren binnen de gekozen periode. De mobiele afdelingskaarten volgen dezelfde betekenis en dezelfde datums.

## Projectkolommen, periodekeuze en afdruk

De vaste projectkolommen houden hun goedgekeurde betekenis: Beschikbaar is het projectbudget, Benodigd is de hele projectplanning en Verschil vergelijkt die twee. Het wijzigen van de bovenste samenvatting verandert deze projectgegevens niet.

De R10-keuzes voor 2/4/8/16/26 weken in dagweergave, 2/4/6/12 maanden in maandweergave en vrije Van–Tot-grenzen blijven behouden. De nieuwe capaciteitsrijen groeperen dezelfde datums bij iedere schaal, inclusief gedeeltelijke eerste en laatste perioden.

De afdruk toont bovenaan per afdeling dezelfde drie capaciteitsrijen. De eerste twee waarden zijn neutraal, het verschil heeft de bijbehorende signaalkleur. Het totaal links omvat de gekozen periode. De projectdetails eronder behouden de projectbudgetten en totalen van de volledige planning. Afdeling, status, papierformaat en exacte afdrukgrenzen blijven van toepassing.

## Techniek en verificatie

De bestaande gedeelde rekenbasis bevatte de juiste beschikbare en benodigde periodeuren al. De correctie gebruikt die waarden consequent voor de bovenste matrix, totaalbalk, mobiele samenvatting en afdruk. Het afdrukmodel bewaart periodewaarden apart van de projectbudgettotalen.

Er is geen databasemigratie en de publicatie wijzigt geen planningsgegevens. De broncontrole, gerichte regressies, daadwerkelijke Chrome-weergave en volledige releasepoort worden aan dezelfde uiteindelijke broncommit gekoppeld. De productiegegevens worden vóór en na publicatie afzonderlijk vergeleken.
