# Planning · automatische berichten bij nieuwe gebeurtenissen

Deze uitbreiding verwerkt zes soorten berichten in de bestaande private Planning-maildienst. De betaalprovider, de inlogdienst en de machtigingen van de klant veranderen hierdoor niet. De gebruiker ontvangt de inhoud in het Engels. Het klantdossier toont per bericht de soort, verzendstatus, poging en volgende geplande controle in de gekozen taal.

## Voor ingebruikname

1. Controleer op de beoogde versie met `npm test` en `npm run test:runtime` de Planning-tests. Gebruik voor de lokale browserproef `npx playwright test auth-code-91001 login-91003 platform-access service-mail-91003`. Testgegevens en gesimuleerde transporten blijven lokaal.
2. Pas bij een gezamenlijke release eerst alle Planning-migraties toe, inclusief `0035_service_mail.sql`. Deze migratie laat de extra verzending standaard uitgeschakeld. De bestaande facturen en expliciet gevraagde revisiemails behouden hun eigen regeling.
3. Controleer voor een geautoriseerde praktijkproef de private mailbinding en het publieke PNG-bestand. De controle in `scripts/review-deployment.mjs` vergelijkt de inhoud én het type van de afbeelding met de bron.
4. De databasebeheerder kan na vrijgave uitsluitend voor de gekozen Planning-database de verwerking inschakelen met `INSERT INTO cws_service_mail_switch(id) VALUES(1)`. Dit schrijft geen historische meldingen. Uitschakelen met `DELETE FROM cws_service_mail_switch WHERE id=1` annuleert alle nog niet verzonden opdrachten. Een al geclaimde of aangeboden verzending kan dan onderweg zijn. Heraanzetten maakt geen oude opdrachten opnieuw actief.

## Ontvangers en reikwijdte

| Gebeurtenis | Afbakening |
| --- | --- |
| Nieuwe proefperiode | Bij aanmelding ontvangt de geverifieerde eigenaar de einddatum in de welkomstmail. Er volgt geen tweede startbericht. Bij een later ingestelde of gewijzigde proefperiode gaat het startbericht naar de eerste actieve beheerder die al ingelogd is geweest. |
| Herinnering | Eén keer, drie dagen voor het einde, bij een proefperiode met meer dan vier resterende dagen. Een inmiddels betaalde, verlopen of gewijzigde proefperiode onderdrukt de oude melding. |
| Automatische verlenging actief of opgezegd | Alleen een nieuw vastgelegde status in de live betaalmodus. De oorspronkelijke besteller moet nog actieve bedrijfsbeheerder zijn. |
| Mislukte betaling | Alleen na geverifieerde bevestiging voor een nieuwe betaling in live modus. De melding vervalt bij een geslaagde betaling of vervangen betaalpoging. Bij automatische incasso moet het abonnement nog een achterstand hebben. |
| Gewijzigde rechten | Alleen aan een eerder ingelogd, actief lid bij een wijziging van diens bestaande rechten. Een ingetrokken of verlopen projecttoegang onderdrukt de betreffende melding. Projectgegevens blijven buiten de mail. |

De enige extra wachtrij is cws_service_mail. De database maakt de verzendopdracht in dezelfde transactie als de nieuwe gebeurtenis. De private worker behandelt maximaal vijf van deze extra meldingen per keer. Bij tijdelijke providerbeperking of ontbrekende configuratie volgen maximaal drie herkansingen na vijf, dertig en honderdtwintig minuten. Onzekere acceptatie houdt de claim vast voor controle. Het platformoverzicht geeft via `GET /api/platform-mail?companyId=…&source=service` geen adressen, betaalgegevens, documentinhoud of berichtkenmerken van de provider prijs.

Een geslaagde lokale proef met de echte Planning-code en gesimuleerde provider bevestigt de verwerking. Werkelijke ontvangst en weergave in Outlook en Gmail vereisen een afzonderlijke praktijkproef. Het aanmaken van een account, de verificatiecode, inlogcode en wachtwoordwijziging vallen onder de gekoppelde identiteitsdienst.
