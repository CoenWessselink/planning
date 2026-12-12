# Inspectiestatus in het werkpakket

Open de gekoppelde inspectie vanuit de voorwaarde in de dagplanning. De terugmelding werkt in hetzelfde browserprofiel zolang het oorspronkelijke venster open blijft. Kies in WeldInspectPro voor terugkeren met de opgeslagen status. Na vijftien minuten is een nieuwe opening nodig.

Planning toont de ontvangen beoordeling met het plaatselijke tijdstip. De terugmelding is een aanwijzing voor de planner. Controleer de bron opnieuw voor de vrijgave. Deze bediening maakt geen boeking, past de voorwaarde niet aan en geeft het werkpakket nooit automatisch vrij.

De koppeling gebruikt één tijdelijk kanaal voor de gekozen las en inspectie. Een nieuwe opening, wijziging van de link of wissel van het project beëindigt de vorige poging. De ontvanger controleert ook het bedrijf en de gebruiker. De retourpagina verwijdert het fragment uit de adresbalk en bevat geen externe scripts. De pagina slaat geen projectinformatie op.

## Controle

Gebruik de lokale bronversie van WeldInspectPro a857ba3f. Laat CWS_PLANNING_CHECKOUT verwijzen naar de map van deze Planning-versie en voer in de app node tests/planning-return-91002.mjs uit. De gecontroleerde browserproef gebruikt de daadwerkelijke componenten en gesimuleerde webadressen, accounts en inspectiegegevens. De vijf beoordelingen, de vrijwillige terugkeer na opslaan, een andere revisie, onvoldoende rechten, een verkeerd identificatienummer en een bedrijfswissel komen aan bod. Voor vrijgave blijft de proef met twee echte aanmeldsessies nodig.
