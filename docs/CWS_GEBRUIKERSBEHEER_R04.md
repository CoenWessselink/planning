# CWS Planning – Gebruikersbeheer & Rechten R04

Basis: `df30a87cb30fe79c9c8fddf3c3e37398d384b42d` (main, 15 december 2026).
Deze upgrade is een afzonderlijke ontwikkelversie; publicatie in productie moet afzonderlijk worden gecontroleerd.

## Werkwijze

- **Beheer → Gebruikers:** betaalde bedrijfsaccounts, gratis actieve projectgasten en gereserveerde plaatsen staan afzonderlijk in het overzicht. Filter op project, afdeling, status, binnen 30 dagen aflopende projectrechten of geen actuele Gantt-toegang.
- **Rechtenoverzicht:** per gebruiker worden toegewezen bedrijfs- en projectrechten, pakketmodules en afzonderlijke gedeelde planborden getoond. Dit is een leesvenster, geen overname van een andere identiteit. Bestaande bedrijfsrechten blijven aanvullend gelden.
- **Projecten toevoegen:** de bedrijfsbeheerder kiest een actief bestaand account, maximaal 15 nog niet eerder toegewezen projecten, rol, bereik en eventuele einddatum. Een tweede scherm vraagt bevestiging. De bestaande API controleert het bedrijf, de beheerder, het pakket, de ontvanger, de scope en de projecttoekenningen opnieuw. Alle nieuwe toekenningen en auditregels worden in één transactie opgeslagen. Bestaande projectrechten en geldige uitnodigingen worden niet overschreven. Er worden geen uitnodigingen of mails aangemaakt.
- **Gantt → Mensen & rechten:** standaardprofielen voor externe kijker, medewerker eigen taken, planner gekozen afdelingen en projectbeheerder. Neem via een keuzelijst rol, bereik en afdelingen over van een actief projectlid. De einddatum en revisierechten van de doelpersoon blijven apart instelbaar; beperkte scope schakelt ongeldige revisierechten uit volgens de bestaande regels.

## Beveiliging en vrijgave

Geen databasemigratie nodig. Geen wijziging in prijzen, abonnementen, bestaande lidmaatschappen, mail, betaalmethoden, authenticatie of modulevrijgave. De upgrade gebruikt de bestaande rollen en serverbeveiliging; willekeurige module-ACL's worden nog niet geïntroduceerd.

Nieuwe gerichte regressietests:
- Project-invitations integratie: 43 geslaagd (inclusief tenantisolatie, plaatsen, verlopen toegang, actuele planbordversie, atomische meervoudige toekenning en weigering bij conflict).
- Member-directory en portal-navigation browser: 13 geslaagd (inclusief profielkeuze, overnemen zonder wijziging van einddatum of revisierechten, toegangsfilters, controlevenster en expliciete bevestiging voor projecttoekenning).
- Statische build en dist-verificatie tijdens browsertest geslaagd.

## Nog niet inbegrepen

- Vrij configureerbare lees-/schrijfrechten voor iedere module (vereist uitbreiding van de serverautorisatie).
- Nieuwe centraal opgeslagen gebruikersgroepen; bestaande bedrijfs- en afdelingsselectie blijft bruikbaar.
- Automatische beëindiging op projectstatus; bestaande expliciete einddatum en waarschuwingen blijven de beheermiddelen.
- Werkelijke gebruikersimpersonatie; bewust vervangen door het leesbare rechtenoverzicht zonder toegangsovername.
- Productiepublicatie en echte live inlogcontrole.
