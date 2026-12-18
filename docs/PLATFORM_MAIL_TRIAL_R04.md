# Platformcorrespondentie en proefverlenging R04

Platformbeheer kan in de mailstatus de oorspronkelijk vastgelegde ontvanger, gekoppeld project/bord, betrokken gebruiker en interne registratieregel herkennen. Dit geldt voor welkomst-, gebruikers-/borduitnodigingen, werkpakket-, service-, factuur-, Gantt-/planbordrevisie- en operatorberichten. Kopie-only borduitnodigingen worden geen fictieve mails. De gegevens blijven uitsluitend voor het geauthenticeerde platformaccount beschikbaar; klanten en supportsessies krijgen geen toegang.

De bestaande compacte API-statusweergave behoudt haar minimale gegevens. Alleen `details=correspondence` voegt deze begrensde context toe. Tokens, provider-/delivery-ID's, claims, transportantwoorden en berichtinhoud blijven uitgesloten. Ontvangers komen uit de oorspronkelijke verzendregistratie of factuursnapshot, niet uit een inmiddels gewijzigd bedrijfscontactadres.

Een historisch From-adres is niet in de oudere verzendtabellen opgeslagen. Het scherm toont dat expliciet als onbekend. Een eventueel zichtbaar huidig `CWS_MAIL_FROM` is alleen de huidige instelling, geen bewijs van de afzender van een eerder bericht. De betrokken brongebruiker is evenmin automatisch het transport-From-adres. Aanbieding, gemelde bezorging en handmatige ontvangstbevestiging blijven afzonderlijke gegevens; geen inboxgarantie.

Een bestaande proefperiode verlengen of opnieuw activeren vereist een reden. De wijziging en auditreden worden in één D1-transactie opgeslagen; mislukte audit slaat ook de verlenging niet op. Een verwachte oude proefstatus voorkomt het bewaren van een verouderd beheervenster en een tweede transactiecontrole vangt gelijktijdige wijzigingen op. Betaalde toegang, facturen en betalingsstatus worden niet door een proefverlenging gewijzigd. Een andere pakketwijziging behoudt de exacte bestaande proefdatums inclusief seconden en milliseconden.

De platformbeheerder kan een expliciet bedrijfsdossier openen zonder eerst een planningsbedrijf te kiezen. Dit is geen toegangstoekenning aan een klant: beide APIs controleren de platformbevoegdheid onafhankelijk.

Gerichte verificatie:23 API/integratietests geslaagd (bestaande en nieuwe mail/trialgevallen), twee echte Chromium-portalgevallen geslaagd: geadresseerde in bedrijfsdossier en proefverlenging met reden/precisie/audit. De definitieve complete releasecontrole volgt op de geïntegreerde bevroren bron.
