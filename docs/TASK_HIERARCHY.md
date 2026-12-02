# Taakindeling en fases

## Bediening

Elke taak en fase heeft dezelfde compacte actieknoppen, in deze volgorde:

| Knop | Bewerking |
|---|---|
| ← | Eén niveau uitspringen, direct na het volledige blok van de oude fase |
| → | Inspringen onder de voorgaande taak op hetzelfde niveau |
| ↑ / ↓ | Eén positie omhoog of omlaag binnen dezelfde bovenliggende fase |
| Kopiëren | De taak of volledige fase kopiëren met nieuwe taak-ID's |
| Verwijderen | De taak of volledige fase verwijderen na een bevestiging met het aantal regels |

De knoppen zijn beschikbaar in de tabel en mobiele planning, ook wanneer een browser eerder een kolomkeuze zonder Acties heeft opgeslagen. Het takenmenu, rechtermuisknopmenu en selectiebalk gebruiken dezelfde bewerkingen. Meerdere geselecteerde taken behouden hun onderlinge volgorde. Een geselecteerde fase omvat alle onderliggende taken, ook ingeklapt. Vergrendelde taken/fases, revisies en alleen-lezenrollen zijn beschermd.

Inspringen gebruikt de voorgaande taak op hetzelfde niveau. Omhoog/omlaag en slepen wijzigen de regelvolgorde binnen de huidige fase. De taakdatums veranderen daarbij niet. Voor een andere fase kan een taak eerst uitspringen en daarna op de nieuwe plaats inspringen.

## Automatische fases en oorspronkelijke werktaak

Een taak die kinderen krijgt, wordt een fase. Bevat die taak al ingepland werk, uren, dagcorrecties, voortgang, een mijlpaal, afhankelijkheden of andere werkgegevens, dan krijgt zij een nieuwe samenvattende faseregel. De oorspronkelijke werktaak behoudt haar ID, schedule, urenbron, gegevens en verwijzingen, als zichtbare subtaak met de toevoeging `– eigen werk`. Een lege groeperingsregel kan rechtstreeks fase worden.

Automatisch gemaakte fases verdwijnen of worden weer gewone taken wanneer er geen subtaken overblijven. Wanneer alleen het automatisch bewaarde eigen werk overblijft, wordt dat werk teruggezet op het niveau van de fase. Actuele gegevens blijven leidend: een oude snapshot wordt niet over latere wijzigingen heen gezet. Handmatig aangemaakte fases worden niet spontaan opgeheven.

De fasebalk loopt van de vroegste taakstart tot het laatste taakeinde. De doorlooptijd telt de werkbare dagen binnen dat tijdvak. Fase-uren zijn de som van alle uitvoerende taken in het blok, ieder eenmaal; geneste fasetotalen worden niet opnieuw opgeteld.

## Uren, relaties en geschiedenis

- Structuurwijzigingen behouden de exacte opgeslagen datums en duur van uitvoerende taken, inclusief bestaande dagcorrecties en niet-werkbare grensdatums. Normale datumbewerkingen blijven de kalenderregels gebruiken.
- Projectbudgetten en onafhankelijke handmatige planningsregels worden niet door een structuurwijziging aangepast.
- Bij kopiëren worden interne voorganger-ID's naar de gekopieerde taken omgezet. Externe relaties blijven verwijzen naar hun oorspronkelijke taak. Een operatie die een circulaire relatie veroorzaakt wordt atomair geweigerd.
- Gekoppelde verplaatste daguren krijgen bij kopiëren de nieuwe werktaak-ID. Bij verwijderen worden alleen de aan de verwijderde taken gekoppelde bronvervangingen geannuleerd. Vergrendelde gekoppelde daguren blokkeren verwijderen.
- Ongedaan maken en opnieuw uitvoeren herstellen de projectplanning en de gekoppelde daguren voor taken die door de bewerking zijn toegevoegd of verwijderd. Onafhankelijke planningswijzigingen blijven behouden.
- Opslag en revisies behouden de volledige structuur. Gantt, Capaciteit en afdrukken gebruiken de bestaande gemeenschappelijke taak- en uurbronnen.

## Technische inpassing en controle

`js/core/gantt-hierarchy.js` bevat zuivere `inspect`- en `apply`-operaties, met een boom uit taak-ID, bovenliggende taak en het bestaande inspringniveau. De engine wijzigt haar invoermodel niet. De UI slaat een geslaagde bewerking via de bestaande CWS-transactie op; `_cwsHierarchy` bewaart uitsluitend de gegevens die nodig zijn voor omkeerbare fasevorming. Er is geen databaseschemamigratie nodig en openen van een planning voert geen automatische conversie of opslag uit.

Bij oudere planningen kunnen kinderen van een fase verspreid in de opgeslagen rijvolgorde staan. De expliciet opgeslagen bovenliggende taak blijft dan leidend. De leesweergave groepeert kinderen onder die fase en behoudt de onderlinge volgorde van taken met dezelfde ouder. Datums, uren en revisies blijven ongewijzigd; alleen een expliciete bewerking slaat de consistente blokvolgorde op. Een ontbrekende ouder of een circulaire ouderrelatie wordt niet geraden of stilzwijgend gerepareerd.

Gerichte regressies staan in:

- `tests/release/unit/gantt-hierarchy.test.mjs`: blokken, grenzen, conversie, afhankelijkheden en ongewijzigde invoer.
- `tests/release/unit/gantt-hierarchy-store.test.mjs`: echte store, capaciteit, dagcorrecties, gekoppelde verplaatsingen en projectgebonden undo/redo.
- `tests/release/e2e/gantt-hierarchy.spec.mjs`: browserbediening, opslag/herladen, afdruk, desktop en mobiel.

De releaseprocedure vereist daarnaast de bestaande volledige `npm run verify` op de definitieve commit en overeenkomstige bronvingerafdruk. Productiepublicatie en livecontrole moeten afzonderlijk blijken uit de deployment- en browserresultaten.
