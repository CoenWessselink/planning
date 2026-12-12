# 91002 • Werkbranch R07

Deze werkbranch vertrekt vanaf 77b77d18. De [gezamenlijke testbranch](https://github.com/CoenWessselink/planning/tree/upgrade-910-integration-r01) combineert de API's van 91001, de functies van 91002 en de gebruikersinterface van 91003. Test de combinatie voor acceptatie.

In deze werkversie staan de persoonlijke kaartinstellingen, de gecontroleerde weekkopie, personeelsaanvragen met beoordelingshistorie, paginering en bediening van zichtbare cellen, revisievergelijking, rollen en keuzegroepen, terugmelding uit WeldInspectPro en de wijzigingen aan Gantt en capaciteit. Personeelsaanvragen gebruiken de nieuwe migratie 0036_staff_requests.sql. De gezamenlijke versie bevat ook de backend voor broncontrole en de koppeling voor afgeschermde publicaties. De gezamenlijke versie gebruikt de daarin opgenomen retourpagina en de bijbehorende opmaak van 91003.

De proef met een volledig jaar, de 53 sectorsjablonen en de meetproeven tot 1.000 taken staan bij de bestaande tests onder tests/release. De volledige acceptatie wordt op de combinatie uitgevoerd. Geen productie-uitrol of klantmutaties.
