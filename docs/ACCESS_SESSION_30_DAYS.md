# CWS Planning 30 dagen ingelogd houden

**Configuratievoorstel van 30 december 2026.** De productie-instellingen zijn voor dit voorstel niet uitgelezen of gewijzigd. Een build activeert deze instelling niet.

## Doel en afbakening

Een gewone gebruiker van CWS Planning krijgt na aanmelding een applicatiesessie van 30 × 24 uur. Uitloggen, intrekking van toegang en aanvullende beveiligingscontroles blijven mogelijk.

Cloudflare Access levert de ondertekende applicatie-identiteit in `Cf-Access-Jwt-Assertion`. De server controleert onder meer de handtekening, uitgever, doelgroep en vervaltijd in [`_auth.js`](../functions/api/_auth.js). De cookie `cws_company` onthoudt alleen de bedrijfskeuze gedurende 2.592.000 seconden. De supportcookie heeft een eigen looptijd van 1.800 seconden. Beide staan in [`_tenancy.js`](../functions/api/_tenancy.js) en blijven ongewijzigd.

## Instelling voor de beheerder

1. Controleer in Cloudflare Zero Trust onder **Access controls → Applications** welke applicatie de bedoelde apphost beschermt. Vergelijk de audience met `ACCESS_AUD` van dezelfde omgeving in [`wrangler.toml`](../wrangler.toml). Leg de huidige duur, gekoppelde policies en eventuele uitzonderingen vast. Begin met de afzonderlijke testomgeving.
2. Kies bij een applicatie die uitsluitend de bedoelde gebruikers bedient **Edit → Overview → Session Duration**. Stel de duur in op 30 dagen, gelijk aan `session_duration` van `720h`. Controleer de daadwerkelijk opgeslagen waarde. Als het dashboard alleen een maand toont, verifieer de precieze duur voordat je de uitkomst als 30 dagen rapporteert.
3. Controleer **Access controls → Policies**. Een expliciete policyduur heeft voorrang. Als de applicatie ook andere doelgroepen omvat, beperk de wijziging tot de daarvoor bestaande, unieke gebruikerspolicy. Laat kortere termijnen voor beheer, gasten en support intact. Wijzig geen gedeelde policies die elders doorwerken, toegangsregels, inlogmethoden of MFA.
4. Controleer of aanmelding via de Cloudflare One Client actief is. In dat geval heeft de clientsessie voorrang en is alleen de appinstelling onvoldoende. Laat organisatiebrede instellingen ongemoeid.

De duur geldt per uitgegeven applicatietoken. Bij een nog geldige globale sessie kan Access na afloop automatisch een nieuw token uitgeven. Een gegarandeerde nieuwe inlogvraag exact op dag 30 vereist daarom een afzonderlijke beoordeling van de globale sessie, de client en de identiteitsprovider.

## Controle en herstel

- Meld een testgebruiker opnieuw aan. Controleer lokaal of het verschil tussen `exp` en `iat` van het nieuw uitgegeven applicatietoken 2.592.000 seconden bedraagt. Bewaar geen token, cookies of persoonsgegevens in het testverslag.
- Herstart de browser met hetzelfde profiel. Controleer de juiste bedrijfsomgeving, uitloggen, ingetrokken toegang en accounts met een kortere termijn. Verifieer herauthenticatie apart met een korte duur in de testomgeving.
- Pas de gevalideerde instelling alleen bij de beoogde productieapp of haar specifieke policy toe. Herhaal de controles met een nieuwe sessie. Herstel bij afwijkingen de vastgelegde oorspronkelijke waarde. Beoordeel of al uitgegeven langere sessies afzonderlijk moeten worden ingetrokken.

De officiële documentatie beschrijft de [voorrang en duur van sessies](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/) en de [Access-cookies per domein](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/).

## Beleidsbestand bij de build

Bij een eigen Cloudflare-policy voor reguliere gebruikers kan de beheerder de actuele app- en policy-export buiten de repository opslaan. Controleer eerst of de geselecteerde gebruikersgroep uitsluitend de beoogde medewerkers bevat. Maak met de volgende opdracht een afzonderlijk bestand voor de testomgeving.

```sh
node scripts/planning-access-session.mjs preview POLICY_ID app.json policy.json planning-720h.json
```

Het hulpprogramma controleert de applicatie en de koppeling met één policy, bewaart de toegangsregels en schrijft de sessieduur van 720 uur in een nieuw, lokaal bestand. Het verstuurt geen gegevens en verandert geen actieve instellingen. Controleer de regels tegen de oorspronkelijke export voordat de policy wordt bijgewerkt. Gebruik voor productie uitsluitend een verse productie-export met de parameter `production`. Bewaar de export afgeschermd voor herstel.
