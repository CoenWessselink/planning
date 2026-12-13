# CWS Upgrade 9/10 · Centraal toegangsbeheer

Deze aanvulling op R01 beschrijft de ontwikkelversie van 12 december 2026. Het klantdossier beheert bestaande lidmaatschappen. Het toevoegen van een product-ID maakt geen account aan. Nieuwe gebruikers blijven de uitnodigingsprocedure volgen.

## Werkwijze voor de platformbeheerder

Open **Platformbeheer → Centrale klantdossiers → Dossier**. Kies bij een gecontroleerde productomgeving **Producttoegang**. Vul het e-mailadres in. Controleer het bedrijf, het product, de rol en de voorgenomen handeling. Vul een reden in en kies **Toegang intrekken** of **Toegang herstellen**. De toegangshistorie toont het resultaat per verzoek. Het wijzigen van een lidmaatschap verandert geen contract, proefperiode, betaling of abonnement.

De beheerder mag de eigen toegang niet wijzigen. Een supportsessie geeft geen beheertoegang. Het product controleert de bevoegdheden op de server, inclusief de laatste beheerder en het aantal beschikbare plaatsen. Herstellen van een lidmaatschap heropent geen ingetrokken link. Controleer de actuele toegang via een nieuwe opvraag. Een eerder uitgevoerd verzoek houdt zijn oorspronkelijke uitkomst in de historie.

Bij een onderbroken antwoord verschijnt **Uitkomst onbekend**. Alleen de oorspronkelijke beheerder kan in dezelfde dossierversie **Verzoek hervatten** kiezen. Het product geeft de eerdere uitkomst terug of voert het oorspronkelijke verzoek alsnog uit als de gecontroleerde versie nog actueel is. Na een gewijzigde productkoppeling moet de beheerder de actuele toestand in het product en het oorspronkelijke logboek vergelijken.

**CWS Planning · Verzendstatus** toont per type maximaal twintig recente berichten. De beheerder ziet de verzendstatus, de beschikbare aantallen pogingen en de eerstvolgende geplande poging. Zie [Mailstatus](91001-platform-mail.md) voor de scheiding tussen verzending, bezorging en bevestiging en voor het afzonderlijke platformpostvak.

## API voor het centrale dossier

Gebruik de aangemelde platformidentiteit, dezelfde origin en de bestaande identiteitscontrole. De server leest de actor uit de sessie en de bedrijfs-ID uit het klantdossier. De browser levert geen servicegegevens aan.

| Verzoek | Vereiste gegevens |
| --- | --- |
| POST /api/platform-access met action inspect | id, version, product, email |
| POST /api/platform-access met action set | Dezelfde velden plus active als boolean, expectedVersion uit inspect, requestId als nieuwe UUID en reason van 1 tot 500 tekens |
| POST /api/platform-access met action resume | id, version en de originele requestId |
| GET /api/platform-access?id=… | Maximaal 50 regels historie. Geef next mee als before voor de volgende pagina. |

Productwaarden zijn planning, material en weld. De reactie bevat access met companyId, email, active, role en version. Een toegepaste wijziging bevat ook requestId. De historie gebruikt applied, rejected of unconfirmed. Hergebruik van een UUID met andere invoer wordt geweigerd. Lokale Planning-wijzigingen en hun logboekregel vormen één transactie. Bij een externe wijziging legt Planning de opdracht vast voor verzending en bewaart de uitkomst apart. De productdatabase bewaakt de gelijktijdige wijzigingen en herhalingen.

| Product | Native route | Benodigde aanvulling op de bestaande R01-omgeving |
| --- | --- | --- |
| Planning | Lokale D1-transactie | 0033_platform_access.sql en 0034_platform_mail_indexes.sql |
| Material | POST /api/platform/customer-access | 0012_platform_access.sql |
| WeldInspectPro | POST /api/v1/platform/customer-access | Alembic 0057_platform_access |

Voor de externe producten gebruikt Planning CWS_PLATFORM_MATERIAL_ORIGIN en CWS_PLATFORM_WELD_ORIGIN, plus de bestaande productspecifieke leessleutels. Configureer afzonderlijke willekeurige schrijfsleutels via CWS_PLATFORM_MATERIAL_ACCESS_TOKEN en CWS_PLATFORM_WELD_ACCESS_TOKEN. Koppel elk uitsluitend aan CWS_PLATFORM_ACCESS_TOKEN op het bedoelde product. Gebruik unieke waarden met ten minste 32 tekens zonder spaties of komma's. Neem geen sleutels op in broncode, testbewijs of browserconfiguratie. Er is geen terugval op de leessleutel.

## Inlogcode

Planning en Material gebruiken de gezamenlijke identiteitsdienst in workers/customer-identity van de Material-repository. De normale beveiligde aanmelding bewaart de ondertekende retourroute. In Planning mag de losse codeknop pas na controle van de identiteitsdienst met CWS_SIGN_IN_CODE_ENABLED=true worden aangezet. Zonder die instelling blijft de bestaande aanmelding actief. Expliciete retourdoelen, bestellingen en uitnodigingen blijven via de beveiligde terugkeer lopen. WeldInspectPro gebruikt zijn eigen API voor aanvragen en verifiëren en blijft de eigen bedrijfstoegang controleren.

## Herhaalbare controles

Voer npm test en npm run test:runtime uit met Node 24. Voor de browserproef dienen de tests platform-access.spec.mjs, platform-product-status.spec.mjs en auth-code-91001.spec.mjs. Stel voor de gecombineerde Material-proef CWS_MATERIAL_CHECKOUT in op de vertrouwde lokale bronmap van Material en voer vanuit Planning het volgende uit.

```sh
node --test tests/release/cross-product/material-access.mjs
```

Deze proef gebruikt twee afzonderlijke SQLite-databases, de beide producthandlers en een gesimuleerde verbindingsonderbreking na het opslaan. Voor WeldInspectPro staan de tests in tests/test_platform_access_postgres.py en tests/test_login_code_postgres.py. Gebruik uitsluitend een geïsoleerde PostgreSQL-testdatabase.

## Invoering en herstel

Leg de geteste bronversies en een herstelpunt van elke betrokken database vast. Werk de databases en de productdiensten bij voor de beheerinterface. Controleer met testaccounts dat de gekoppelde productomgeving klopt en dat een ingetrokken gebruiker in een tweede organisatie de eigen toegang behoudt. Controleer afzonderlijk de inlogdienst, terugkeer na aanmelding en mailontvangst. Bij een storing kan beheer de schrijfkoppeling uitschakelen, de codeknop uitzetten en de eerdere applicatieversie herstellen. Houd de logboeken en ingestelde blokkades beschikbaar. Draai intrekkingen niet automatisch terug. Een databaseherstel vereist afstemming van wijzigingen sinds de back-up.

## Dossiers vergelijken en factuuroverzicht

Selecteer in Centrale klantdossiers twee tot vijf bestaande dossiers en kies **Dossiers vergelijken**. De keuze blijft behouden tijdens zoeken en bladeren. Vergelijk op dossier-ID en product-ID. Deze weergave maakt geen permanente koppeling aan. Ze wijzigt geen rechten en kent geen toegang toe op grond van naam of e-mailadres. Open het afzonderlijke dossier voor beheerhandelingen en de bestaande Planning-schermen voor gebruikers, abonnement en betaalbeheer.

Het dossier vraagt met `include=productStatus&invoices=1` per gekoppeld product maximaal twintig recente facturen op. Een vergelijking gebruikt ook `overview=1` en ontvangt geen wijzigingshistorie of interne motivatie. Alleen de platformbeheerder mag deze gegevens inzien. Een supportsessie geeft geen toegang. De productdienst mag op `include=invoices` de optionele lijst `invoices` teruggeven. Per regel worden uitsluitend nummer, uitgiftedatum, documentstatus, totaal in eurocenten, valuta en indien bekend de test- of liveomgeving overgenomen. Een uitgegeven document bewijst geen betaling. Wanneer een product geen geldige lijst levert, staat er dat factuurgegevens ontbreken. Een lege lijst betekent dat er geen facturen zijn opgehaald.

Voor Planning opent de beheerder **Verzendstatus** en kan per soort eerdere berichten opvragen. De eerste pagina bevat maximaal twintig berichten per soort. De onderliggende bedrijfs- en afzendercontroles blijven van toepassing. Er worden geen adressen of uitnodigingscodes in deze verzendhistorie getoond.
