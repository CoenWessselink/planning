# Voortgang per status in Gantt

Het bestaande Gantt-scherm toont de geregistreerde uitvoeringsstatus per project. Kies in dezelfde compacte samenvatting een fase om daarnaast alleen de eindtaken binnen die fase te tellen, inclusief onderliggende fasen.

Iedere eindtaak telt één keer. Faseregels, andere containers en mijlpalen tellen niet als uitvoerbare taak. De percentages delen het aantal taken met die status door alle meegetelde taken; zij zijn niet gewogen met uren. Niet ingestelde of onbekende statuswaarden staan expliciet als Status niet ingesteld. Datums, het verstrijken van tijd, boekingen en numerieke voortgang maken een ontbrekende geregistreerde status niet automatisch Gereed.

De zes uitvoeringsstatussen blijven dezelfde als in de bestaande Gantt-editor: Niet gestart, In uitvoering, Gereed, Aandacht, Geblokkeerd en N.v.t. Projectlevenscyclus en werkvoorraadstatus zijn afzonderlijke gegevens.

Een opgeslagen revisie gebruikt de taakinhoud van die revisie en heeft een zichtbaar revisielabel. Een voorbeeldplanning wordt expliciet als voorbeeld aangeduid en krijgt geen verzonnen geregistreerde statusverdeling. Ongeldige taakstructuur levert een melding op. De fasekeuze schrijft geen planning, rechten of voortgang terug.

Bron: planning-progress-summary.js, aangeroepen in de bestaande Gantt-render. Bewijs: planning-progress-summary.test.mjs controleert de hiërarchie, onbekende status en nulnoemer; planning-progress-summary.spec.mjs controleert werkelijke project-/fasebediening, herladen, ongewijzigde servergegevens en passende mobiele weergave in NL/EN/DE.
