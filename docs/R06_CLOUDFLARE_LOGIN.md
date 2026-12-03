# R06 — meerdere inlogmethoden via Cloudflare Access

## Actuele controle en gebruikersverbetering — 3 december 2026

De openbare productie-API `https://cws-planning.pages.dev/api/auth-methods?next=%2Fapp%2F` retourneert HTTP 200 met **E-mailcode** en **Passkey**, en als bestemming `https://planning-cop.pages.dev/app/`. Een afzonderlijke anonieme opvraag van die beschermde app bereikt de echte Access-pagina op `https://dry-queen-2690.cloudflareaccess.com`, met **Send login code**, **Sign in with a passkey** en de registratieoptie. Google wordt op deze pagina niet aangeboden. Dit controleert de beschikbare routes; er is tijdens deze controle geen inlogmail aangevraagd of externe gebruikerslogin uitgevoerd.

De uitsluitend lezende Access-app- en providerlijsten via het bestaande deploymentcredential retourneren opnieuw lege resultaten in die accountcontext. Dit is geen bewijs dat de bestaande, zichtbaar werkende Access-app ontbreekt. Er is geen provider of policy op basis van deze lege lijsten aangemaakt of verruimd.

De inlogpagina verduidelijkt de e-mailroute met uitleg over de eenmalige code, ongewenste e-mail en het gebruik van de nieuwste code na opnieuw aanvragen. Elke ingestelde methode heeft een korte toelichting; alle methoden openen de echte Access-keuzepagina. De tekst vraagt om het e-mailadres waaraan de bestaande bedrijfstoegang is gekoppeld. De algemene inlogroute blijft bruikbaar als de openbare methodenlijst niet beschikbaar is. Ongeldige of lege metadata kan geen `/null`-inloglink meer maken; ook de fallback bij een ongeldige `next` blijft binnen `/app/`, `/beheer/` of `/uitnodiging/`.

Het bestaande Google-contract blijft voorbereid. Ook `google-apps` is als expliciet instelbare Google Workspace-presentatie ondersteund; dit activeert geen provider. Google wordt pas getoond wanneer het voor deze omgeving werkelijk is ingericht. Voor Google is volgens de op 3 december geraadpleegde [officiële Cloudflare-instructie](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google/) een Google OAuth-webclient nodig met:

- JavaScript-origin: `https://dry-queen-2690.cloudflareaccess.com`;
- redirect-URI: `https://dry-queen-2690.cloudflareaccess.com/cdn-cgi/access/callback`;
- client-ID en clientsecret, uitsluitend in de Google/Cloudflare-inrichting;
- de Google-provider toegelaten op dezelfde Access-app, naast de bestaande e-mailroute;
- een geslaagde providercontrole en een echte login waarbij identiteit, bedrijfskeuze en bestaande planning aansluiten.

Er zijn geen Google-credentials toegevoegd, geen toegangspolicies veranderd en geen Google-login als voltooid aangemerkt. De tests met Google-fixtures bewijzen de veilige websitepresentatie en identiteitsverwerking van CWS, niet een live Google OAuth-login.

## Eerdere status — 2 december 2026

**Passkeys is daadwerkelijk toegevoegd in het Cloudflare-beheerdashboard.** De bevestiging en providerlijst tonen **One-time PIN + Passkeys**. Zowel een anonieme opvraag van de echte native Access-pagina als het privévenster van de gebruiker toont de passkeyroute en e-mailcoderoute; het registratieformulier is bereikt.

De bestaande CWS-app accepteert al alle ingestelde identiteitsproviders. Deze instelling blijft **On**, Instant Authentication blijft uit en dezelfde bestaande policy bevat de twee expliciet toegelaten e-mailadressen, zonder Require-regel. Een conceptwijziging naar afzonderlijk geselecteerde providers is geannuleerd; het opnieuw uitlezen bevestigde de oorspronkelijke instelling en dezelfde policy-ID.

De gebruiker heeft verduidelijkt dat de **e-mailcode nog moet worden ingevuld**. De registratie bevindt zich daarmee bij de identiteitsverificatie; een voltooide Passkey-registratie, apparaatbevestiging of nieuwe Passkey-login is nog niet bewezen. De eerdere succesmelding is door deze verduidelijking vervangen. Daarna moeten de ingelogde identiteit en bestaande bedrijfsgegevens worden gecontroleerd. Ruwe productie-JWT's of apparaat-PIN's hoeven daarvoor niet te worden opgeslagen.

De voorbereidende PR bevat de publieke metadata en het sleutelicoon; bronreview of samenvoegen is geen publicatiebewijs. **Publiceer OTP + Passkeys pas na vrijgave van de volledige echte login en de controle van identiteit, bedrijfskeuze en bestaande planning.** Previewmetadata blijft leeg. De onderstaande historische inspectie en het activeringsplan beschrijven de eerdere blokkade en de relevante controles; zij betekenen niet dat de provider nog ontbreekt. Google en Microsoft worden niet als actief gepresenteerd.

## Historische inspectie en beheerblokkade — 1 december 2026

De **echte Cloudflare Access-loginpagina** voor `planning-cop.pages.dev` is in de browser bekeken: het Cloudflare Access-inlogscherm met applicatienaam `planning-cop.pages.dev`, e-mailveld en `Send login code`. Er is tijdens die inspectie geen code verstuurd. Hiermee is de zichtbare OTP-inlogroute vastgesteld; mailaflevering en een volledig doorlopen gebruikerslogin zijn daarmee nog niet bewezen. Passkeys, Google en Microsoft zijn niet als actieve keuzemethode waargenomen.

Na het vernieuwen van het bestaande Wrangler OAuth-deploymentcredential zijn de volgende uitsluitend lezende beheercontroles uitgevoerd, binnen de daarbij gebruikte deploymentaccount-context:

| Controle | Werkelijk resultaat | Wat dit wel en niet aantoont |
| --- | --- | --- |
| `GET /accounts/{account_id}/access/apps` | HTTP 200; resultaat `[]` | In deze opvraagcontext is geen app teruggegeven; dit bewijst niet dat de bestaande beschermde app ontbreekt |
| `GET /accounts/{account_id}/access/identity_providers` | HTTP 200; resultaat `[]` | Geen provider teruggegeven in deze context; de zichtbare OTP-login mag hieruit niet als afwezig worden aangemerkt |
| `GET /accounts/{account_id}/access/organizations` | HTTP 403; `Authentication error` | De bestaande Access-organisatie kon met dit credential/deze context niet worden vastgesteld; geen bewijs dat een nieuwe organisatie nodig is |

**Het concrete beheerblok is dat de bestaande Access-app-ID, de juiste account-/zone-scope en bruikbare beheerrechten nog niet zijn vastgesteld.** Een geslaagde lijstaanvraag bewijst geen schrijfrecht. De eerdere authenticatiefout vóór tokenvernieuwing mag evenmin als definitief bewijs van ontbrekende rechten worden gebruikt. Er is geen organisatie, app, provider of policy aangemaakt of gewijzigd om deze onzekerheid te omzeilen.

De resterende activering is daarom: eerst de bestaande app via haar dashboard-**Manage**-link identificeren, vervolgens OTP behouden en Passkeys toevoegen volgens het concrete plan hieronder. Totdat de nieuwe route werkelijk is ingericht en beproefd, blijft alleen de waargenomen e-mailcodemethode geschikt voor de websitepresentatie.

## Ingebouwd

De openbare website kan `GET /api/auth-methods?next=/beheer/` lezen. Het antwoord bevat alleen een veilige bestemming en niet-geheime presentatiemetagegevens van expliciet ingestelde methoden. De bestemming is de beschermde CWS-app; Cloudflare Access toont de daadwerkelijk toegestane identiteitskeuze en voert de authenticatie uit. CWS bewaart geen Google- of Microsoft-wachtwoorden en bouwt geen eigen OAuth-omleiding.

`CWS_APP_URL` moet de vaste HTTPS-origin van de beschermde app zijn. Toegestane vervolgpagina's zijn `/app/`, `/beheer/` en `/uitnodiging/`. Externe en ongeldige bestemmingen vallen terug op `/beheer/`. Zonder geldige app-origin retourneert de route `available: false`.

De optionele omgevingsvariabele `CWS_ACCESS_LOGIN_METHODS` is een JSON-array. Vul uitsluitend methoden in die daadwerkelijk voor de Access-app zijn ingesteld en ingeschakeld; leg een geslaagde volledige login afzonderlijk vast. De onderstaande **doelvorm voor publicatie na de volledige praktijktest** staat los van de hierboven vastgelegde providerinrichting:

```json
[
  { "type": "onetimepin", "label": "E-mailcode", "enabled": true },
  { "type": "passkeys", "label": "Passkey", "enabled": true }
]
```

Ondersteunde typen: `onetimepin`, `google`, `google-apps`, `azureAD`, `oidc`, `saml`, `passkeys`. Onbekende, uitgeschakelde en ongeldige entries worden niet getoond. Er verschijnen geen verzonnen standaardproviders. Een lege lijst blijft bruikbaar via de algemene knop naar Cloudflare Access. Provider-ID's, secrets en de ruwe configuratie worden niet teruggegeven.

Deze variabele wijzigt **geen** Access-policy of identiteitsprovider. Providerpresentatie alleen is geen bewijs van een voltooide echte login.

## Vereiste externe inrichting

| Methode | Echte inrichting | Bewijs voor vrijgave |
| --- | --- | --- |
| E-mailcode | De bestaande One-time PIN-route en toelatingsregels terugvinden en behouden | Werkelijke code ontvangen en inloggen met een toegelaten testgebruiker; niet-toegelaten identiteit krijgt geen bedrijfsdata |
| Microsoft | Entra-app met client-ID, tenant-ID en clientsecret; Cloudflare Azure AD-provider; callback van de bestaande Access-organisatie | Provider Test slaagt; echte Microsoft-login bereikt de juiste bedrijfstoegang |
| Google | Google OAuth-client-ID en clientsecret; Cloudflare Google-provider; callback van de bestaande Access-organisatie | Provider Test slaagt; echte Google-login bereikt de juiste bedrijfstoegang |
| Passkey | Bestaande Passkeys-provider hergebruiken of toevoegen aan de juiste bestaande organisatie; toelaten op de bestaande CWS-app naast OTP | Registratie, afmelden en een nieuwe login met ondersteund apparaat bewezen |

Callback voor deze omgeving: `https://dry-queen-2690.cloudflareaccess.com/cdn-cgi/access/callback`.

Voor meerdere keuzemethoden mag Instant Authentication niet één leverancier afdwingen. Behoud de bestaande expliciete toelatingsregels. Een nieuwe inlogmogelijkheid geeft geen nieuw bedrijfslidmaatschap: de eigen CWS-server controleert nog steeds het lidmaatschap, de rol, modules en bedrijfsstatus. Maak geen `Everyone / Bypass`-beleid om een ontbrekende leverancierconfiguratie te omzeilen. OTP gebruikt Cloudflare's eigen verzenddienst; dit vervangt niet de afzonderlijke uitnodigingsmaildienst van CWS.

De CWS-deploysleutel heeft niet automatisch rechten om Access-providers en policies te beheren. Ontbrekende Access- of IdP-beheerrechten blijven een externe activeringsblokkade. OAuth-secrets horen uitsluitend in de daarvoor bedoelde Cloudflare/IdP-instellingen.

## Bestaande Pages-beveiliging terugvinden

Volg in het dashboard **Workers & Pages → het bestaande project → Settings → bestaande Access policy → Manage → Access > Applications → de bestaande app → Configure**. Cloudflare documenteert deze Manage-route in [Pages Known issues](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain). Gebruik de link van de al bestaande bescherming; maak geen tweede organisatie of applicatie en schakel de bestaande bescherming niet uit en weer in.

Noteer de werkelijk getoonde account-/zone-context en app-ID. Lees daarna die specifieke app via het gedocumenteerde Access-contract en vergelijk `domain`/`destinations` met `planning-cop.pages.dev` en `aud` met de vooraf vertrouwde productieconfiguratie. De app-ID en `aud` zijn verschillende waarden. De account- en zonevariant zijn onderling exclusief: volg de waargenomen scope, probeer geen varianten met gegokte identificatoren.

| Ondersteund contract | Gebruik |
| --- | --- |
| `GET /accounts/{account_id}/pages/projects/{project_name}` | Bestaand Pages-project inspecteren |
| `GET /{accounts_or_zones}/{account_or_zone_id}/access/apps/{app_id}` | De daadwerkelijk gevonden Access-app inspecteren |
| `PUT /{accounts_or_zones}/{account_or_zone_id}/access/apps/{app_id}` | Later dezelfde bestaande Access-app aanpassen, na bevestiging van context en rechten |

De gepubliceerde [Pages GET](https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/get/)- en [Pages PATCH](https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/edit/)-schema's bevatten geen `access_app_id` of `access_enabled`. Er is geen ondersteunde `/pages/projects/{project_name}/access`-route in de onderzochte officiële publieke API-documentatie gevonden. Een eventueel extra veld in een werkelijk ontvangen response is een aanwijzing voor inspectie, geen onderbouwing voor een gegokte mutatieroute.

De standaard Pages-knop voor [previewbescherming](https://developers.cloudflare.com/pages/configuration/preview-deployments/#customize-preview-deployments-access) beveiligt previewadressen zoals `<hash>.<project>.pages.dev`; het basisadres `<project>.pages.dev` en custom domains vallen daar niet automatisch onder. Verifieer dus de productiehost voordat een gevonden previewpolicy wordt gebruikt.

## Concreet activeringsplan: bestaande OTP + Passkeys

De twee routes voor CWS-gebruikers zijn e-mailcode en Passkeys. Hiervoor zijn geen Google- of Microsoft-appsecrets nodig. De providerinrichting is op 2 december uitgevoerd; onderstaande stappen blijven het controlekader voor de afgeronde inrichting, de praktijktest en de daaropvolgende publicatie.

1. **Bestaande configuratie vastleggen.** Lees de juiste bestaande Access-app, policies en providers. Bewaar app-ID, audience, teamdomein, host/path-afbakening, sessieduur en toelatingsregels. Hergebruik de bestaande OTP-provider. Een lege lijst in de huidige deploymentcontext is geen reden om OTP opnieuw aan te maken.
2. **Rechten en impact vaststellen.** Providerbeheer vereist bijvoorbeeld `Access: Organizations, Identity Providers, and Groups Write` of een passende specifieke Identity Provider Admin/Write-permissie; applicatiebeheer vereist een passende Access App Admin/Write-permissie. Providers staan op accountniveau. Apps die alle providers accepteren kunnen een nieuw toegevoegde provider automatisch gaan aanbieden; inventariseer dat effect vóór toevoeging.
3. **Passkeys toevoegen of hergebruiken.** Ga in de juiste bestaande organisatie naar **Integrations → Identity providers → Passkeys**. Hergebruik een aanwezige provider; voeg hem anders eenmaal toe. Laat automatische browserprompts aanvankelijk uit voor een expliciete keuze. Het officiële API-contract en de bijbehorende body staan hieronder.
4. **Dezelfde CWS-app bijwerken.** Ga naar **Access controls → Applications → bestaande app → Edit → Login methods**. Behoud OTP en eventuele andere reeds benodigde methoden, voeg Passkeys toe, en behoud alle bestaande toegangspolicies. Laat Instant Authentication uit zodat beide keuzes bereikbaar blijven. Gebruik bij API-beheer de PUT van de daadwerkelijk gevonden app, met behoud van alle overige vereiste configuratievelden.
5. **Beide echte routes beproeven.** Doorloop OTP met een toegelaten testidentiteit. Registreer daarna een passkey via de bestaande identiteitsverificatie, meld af en meld opnieuw aan via de passkey. Controleer `/api/identity`, hetzelfde e-mailadres, de juiste bedrijfsselectie en toegestane rol. Verifieer tevens dat een niet-toegelaten identiteit geen beschermde bedrijfsdata krijgt. Een zichtbare knop bewijst geen werkende registratie of login.
6. **Presentatie en bewijs bijwerken.** Voeg `passkeys` pas na daadwerkelijke inrichting en deze praktijktest toe aan `CWS_ACCESS_LOGIN_METHODS`. Leg inrichting, geteste apparaten/browsers en uitgevoerde logins afzonderlijk vast. OTP blijft beschikbaar als bestaande route.

### Providercontract en app-delta

Na vaststelling van de juiste bestaande accountcontext is de gedocumenteerde providerroute:

```text
POST https://api.cloudflare.com/client/v4/accounts/{account_id}/access/identity_providers
```

Passkeys-body volgens de [officiële Passkeys-instructie](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/):

```json
{
  "name": "Passkeys",
  "type": "passkeys",
  "config": { "login_page_auto_prompt": false }
}
```

Ter herkenning is het OTP-type `onetimepin` met `config: {}`. In deze omgeving wordt de bestaande OTP-inrichting behouden; bovenstaande procedure vraagt geen nieuwe OTP-provider zolang de bestaande route niet is teruggevonden.

De app-delta is bijvoorbeeld hieronder weergegeven. **Dit is geen volledige PUT-body.** Voeg de werkelijk gevonden provider-ID's samen met eventuele andere reeds benodigde provider-ID's en behoud de bestaande appconfiguratie en policies:

```json
{
  "allowed_idps": ["<bestaande-otp-provider-uuid>", "<passkeys-provider-uuid>"],
  "auto_redirect_to_identity": false
}
```

`allowed_idps` bevat echte provider-UUID's; `onetimepin` en `passkeys` zijn provider-typen en horen niet als ID in deze lijst. De typen in `CWS_ACCESS_LOGIN_METHODS` zijn uitsluitend presentatiemetagegevens en veranderen niets aan de Cloudflare-configuratie. Het [Access-appcontract](https://developers.cloudflare.com/api/resources/zero_trust/subresources/access/subresources/applications/methods/get/) beschrijft dat een app standaard alle accountproviders accepteert en dat automatische omleiding slechts één geselecteerde provider toestaat.

### Beleid en verschil met de Cloudflare-provider

Passkeyregistratie of -authenticatie verleent op zichzelf geen toegang: de bestaande Access-policy blijft beslissen. Passkeys haalt geen groepslidmaatschappen of eigen attributen uit een andere IdP op. Controleer daarom bestaande regels die een specifieke loginmethode, externe groep of custom claim vereisen; verruim die niet stilzwijgend. Behoud de eigen CWS-controle op bedrijfslidmaatschap en rol. Zie [Passkeys](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/) en [Access-policies](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/).

De afzonderlijke provider `cloudflare` is geen synoniem van `passkeys` of `onetimepin`. Volgens [Cloudflare as identity provider](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/cloudflare/) krijgen nieuw aangemaakte Zero Trust-organisaties deze standaard met `restrict_to_account_members: true`; dit bewijst niets over deze bestaande organisatie. Handmatig toevoegen heeft een andere standaardwaarde, dus een gewenste beperking moet expliciet worden ingesteld. Cloudflare-accountlidmaatschap is niet hetzelfde als CWS-bedrijfslidmaatschap. Deze provider is geen noodzakelijke stap voor OTP + Passkeys en wordt hier niet geactiveerd of als beschikbare websitekeuze voorgesteld.

## Serververificatie

Elke beschermde API vertrouwt uitsluitend `Cf-Access-Jwt-Assertion`, gecontroleerd met RS256 en de JWK-set van het vast ingestelde `ACCESS_TEAM_DOMAIN`. `ACCESS_AUD`/`POLICY_AUD` moet vooraf vaststaan. De oude token-auto-discovery is verwijderd: een token kan zijn eigen issuer/audience niet als vertrouwen instellen.

De verificatie controleert het applicatietype `app`, issuer, audience, eindtijd, eventuele begintijd en uitgiftetijd, handtekening, email en eventuele afwijkende emailheader. Een service-token of `sub` dat op een e-mailadres lijkt verleent geen gebruikersidentiteit. Een onbekende `kid` ververst de vertrouwde JWK-set voor normale sleutelrotatie. De certificatefetch heeft een timeout en volgt geen redirects. Lokale bypass werkt alleen expliciet op loopback/localhost; niet op willekeurige `.local`-hosts.

De officiële [applicatietokenbeschrijving](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/application-token/) documenteert de door Access ondertekende applicatie-JWT en e-mailclaim. De implementatieaanname is dat Passkeys de voorafgaande authenticatiemethode verandert, terwijl CWS dezelfde vertrouwde Access-applicatie-JWT blijft controleren. Er is geen passkeyspecifiek productie-JWT geobserveerd; de echte `/api/identity`-controle in het activeringsplan bevestigt dit nog. Accepteer geen rechtstreekse WebAuthn-assertie of andere issuer/algorithm om een mislukte praktijktest te omzeilen.

## Uitgevoerde bewijslaag

`tests/release/unit/auth.test.mjs` bevat werkelijk gegenereerde RSA-sleutels en getekende tokens, plus negatieve gevallen voor claims, gewijzigde payload, verwisselde identiteit en sleutelrotatie. `auth-methods-r06.test.mjs` controleert veilige navigatie, het ontbreken van ongeconfigureerde providers, geheimenfiltering en het openbare contract zonder database/JWT.

Dit bewijst de eigen verifier en endpointlogica met gecontroleerde fixtures. Het bewijst geen uitgevoerde echte externe providerlogin, mailaflevering of actuele Access-accountconfiguratie.

## Officiële bronnen — geraadpleegd 1 december 2026

- [Identity providers](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/)
- [One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)
- [Passkeys: inrichting, registratie en applicatietoelating](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/)
- [Cloudflare als identity provider](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/cloudflare/)
- [API: identity provider toevoegen](https://developers.cloudflare.com/api/resources/zero_trust/subresources/identity_providers/methods/create/)
- [API: Access-app uitlezen](https://developers.cloudflare.com/api/resources/zero_trust/subresources/access/subresources/applications/methods/get/)
- [API: bestaande Access-app wijzigen](https://developers.cloudflare.com/api/resources/zero_trust/subresources/access/subresources/applications/methods/update/)
- [Pages: bestaande Access-policy via Manage openen](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain)
- [Pages: bereik van previewbescherming](https://developers.cloudflare.com/pages/configuration/preview-deployments/#customize-preview-deployments-access)
- [API: Pages-project uitlezen](https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/get/)
- [API: Pages-project wijzigen](https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/edit/)
- [Google](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google/)
- [Microsoft Entra ID](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/entra-id/)
- [Access-applicatietoken en claims](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/application-token/)
- [JWT-verificatie](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)
- [Access-policies](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/)
- [Applicatie-loginmethoden](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)
