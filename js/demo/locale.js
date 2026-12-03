/* Authored demo interface only. Sample project names and visitor edits remain data. */
(() => {
  const L=window.CWSLocale;
  if(!L)throw new Error("CWS presentation language must load before the demo.");
  const catalog={
  "Demo openen | CWS Planning": {
    "en": "Open demo | CWS Planning",
    "de": "Demo öffnen | CWS Planning"
  },
  "Kies je demo | CWS Planning": {
    "en": "Choose your demo | CWS Planning",
    "de": "Demo auswählen | CWS Planning"
  },
  "Jouw eigen voorbeeldomgeving": {
    "en": "Your own sample workspace",
    "de": "Ihre eigene Beispielumgebung"
  },
  "Je demo wordt geopend": {
    "en": "Opening your demo",
    "de": "Ihre Demo wird geöffnet"
  },
  "We controleren je toegang. Daarna kies je het voorbeeld dat bij jouw bedrijf past.": {
    "en": "We are checking your access. Then choose the example that fits your business.",
    "de": "Wir prüfen Ihren Zugang. Danach wählen Sie das passende Beispiel für Ihr Unternehmen."
  },
  "Je kunt vrij plannen met fictieve gegevens. Betalingen en e-mail zijn in de demo uitgeschakeld.": {
    "en": "Plan freely with fictional data. Payments and email are disabled in the demo.",
    "de": "Planen Sie frei mit fiktiven Daten. Zahlungen und E-Mails sind in der Demo deaktiviert."
  },
  "Nieuwe demotoegang aanvragen": {
    "en": "Request new demo access",
    "de": "Neuen Demozugang anfordern"
  },
  "Interactieve demo": {
    "en": "Interactive demo",
    "de": "Interaktive Demo"
  },
  "Ervaar het met een herkenbaar project": {
    "en": "Try it with a familiar project",
    "de": "Mit einem vertrauten Projekt ausprobieren"
  },
  "Welke planning wil je proberen?": {
    "en": "Which schedule would you like to try?",
    "de": "Welche Planung möchten Sie ausprobieren?"
  },
  "Drie verschillende voorbeelden, dezelfde complete planningsapp. Verschuif taken, bekijk de bezetting en probeer de rapporten.": {
    "en": "Three different examples, the same complete planning app. Move tasks, review capacity and try the reports.",
    "de": "Drei verschiedene Beispiele, dieselbe vollständige Planungsapp. Verschieben Sie Aufgaben, prüfen Sie die Auslastung und testen Sie die Berichte."
  },
  "Je demo’s laden…": {
    "en": "Loading your demos…",
    "de": "Ihre Demos werden geladen…"
  },
  "Alle ruimte om te proberen": {
    "en": "Room to explore",
    "de": "Raum zum Ausprobieren"
  },
  "Je wijzigingen blijven in deze browser bij jouw demo bewaard, ook als je naar een ander voorbeeld wisselt. Met Opnieuw beginnen zet je alleen het gekozen voorbeeld terug. Gebruik uitsluitend voorbeeldgegevens.": {
    "en": "Your changes stay with your demo in this browser, even when you switch examples. Start again resets only the selected example. Use sample data only.",
    "de": "Ihre Änderungen bleiben in diesem Browser in Ihrer Demo gespeichert, auch wenn Sie das Beispiel wechseln. Neu beginnen setzt nur das ausgewählte Beispiel zurück. Verwenden Sie ausschließlich Beispieldaten."
  },
  "Een eigen bedrijfsomgeving begint apart. Je neemt geen fictieve projecten of demo-instellingen mee.": {
    "en": "Your own business workspace starts separately. Fictional projects and demo settings are not carried over.",
    "de": "Ihre eigene Unternehmensumgebung beginnt separat. Fiktive Projekte und Demo-Einstellungen werden nicht übernommen."
  },
  "We konden je demo niet openen": {
    "en": "We could not open your demo",
    "de": "Ihre Demo konnte nicht geöffnet werden"
  },
  "Controleer je verbinding en vraag zo nodig een nieuwe demo aan.": {
    "en": "Check your connection and request a new demo if needed.",
    "de": "Prüfen Sie Ihre Verbindung und fordern Sie bei Bedarf eine neue Demo an."
  },
  "Deze demotoegang is verlopen. Vraag hieronder een nieuwe demo aan.": {
    "en": "This demo access has expired. Request a new demo below.",
    "de": "Dieser Demozugang ist abgelaufen. Fordern Sie unten eine neue Demo an."
  },
  "Deze demolink is al gebruikt. Open je bestaande demosessie of vraag de demo opnieuw aan.": {
    "en": "This demo link has already been used. Open your existing demo session or request the demo again.",
    "de": "Dieser Demolink wurde bereits verwendet. Öffnen Sie Ihre bestehende Demositzung oder fordern Sie die Demo erneut an."
  },
  "Deze demolink is ongeldig of verlopen. Vraag de demo opnieuw aan.": {
    "en": "This demo link is invalid or has expired. Request the demo again.",
    "de": "Dieser Demolink ist ungültig oder abgelaufen. Fordern Sie die Demo erneut an."
  },
  "De demo kan tijdelijk niet worden geopend. Probeer het opnieuw.": {
    "en": "The demo cannot be opened right now. Please try again.",
    "de": "Die Demo kann vorübergehend nicht geöffnet werden. Versuchen Sie es erneut."
  },
  "Je demotoegang is verlopen. Vraag een nieuwe demo aan om verder te gaan.": {
    "en": "Your demo access has expired. Request a new demo to continue.",
    "de": "Ihr Demozugang ist abgelaufen. Fordern Sie eine neue Demo an, um fortzufahren."
  },
  "Je demotoegang is verlopen. Vraag een nieuwe demo aan.": {
    "en": "Your demo access has expired. Request a new demo.",
    "de": "Ihr Demozugang ist abgelaufen. Fordern Sie eine neue Demo an."
  },
  "Je demotoegang is verlopen.": {
    "en": "Your demo access has expired.",
    "de": "Ihr Demozugang ist abgelaufen."
  },
  "De gekozen demo is niet beschikbaar.": {
    "en": "The selected demo is not available.",
    "de": "Die ausgewählte Demo ist nicht verfügbar."
  },
  "Geen geldige demotoegang.": {
    "en": "No valid demo access.",
    "de": "Kein gültiger Demozugang."
  },
  "Kies eerst een demo.": {
    "en": "Choose a demo first.",
    "de": "Wählen Sie zuerst eine Demo."
  },
  "Demo opnieuw openen": {
    "en": "Open the demo again",
    "de": "Demo erneut öffnen"
  },
  "Deze demotoegang is gewijzigd of verlopen. Open een nieuwe demo om verder te gaan.": {
    "en": "This demo access has changed or expired. Open a new demo to continue.",
    "de": "Dieser Demozugang wurde geändert oder ist abgelaufen. Öffnen Sie eine neue Demo, um fortzufahren."
  },
  "Dit is een demo met voorbeeldgegevens. Gedeelde bedrijfsgegevens, uitnodigingen, uploads en betalingen zijn hier niet beschikbaar.": {
    "en": "This is a demo with sample data. Shared company data, invitations, uploads and payments are not available here.",
    "de": "Dies ist eine Demo mit Beispieldaten. Gemeinsame Unternehmensdaten, Einladungen, Uploads und Zahlungen sind hier nicht verfügbar."
  },
  "Deze verbinding is in de demo uitgeschakeld.": {
    "en": "This connection is disabled in the demo.",
    "de": "Diese Verbindung ist in der Demo deaktiviert."
  },
  "In een eigen bedrijfsomgeving beheer je gebruikers, documenten, abonnementen en facturen. De demo bewaart alleen de voorbeeldplanning in deze browser en verstuurt geen uitnodigingen of betalingen.": {
    "en": "Manage users, documents, subscriptions and invoices in your own business workspace. The demo only saves the sample schedule in this browser and does not send invitations or payments.",
    "de": "In Ihrer eigenen Unternehmensumgebung verwalten Sie Benutzer, Dokumente, Abonnements und Rechnungen. Die Demo speichert nur die Beispielplanung in diesem Browser und versendet keine Einladungen oder Zahlungen."
  },
  "Bedrijfsbeheer in je eigen omgeving": {
    "en": "Company management in your own workspace",
    "de": "Unternehmensverwaltung in Ihrer eigenen Umgebung"
  },
  "Verder met de demo": {
    "en": "Continue with the demo",
    "de": "Mit der Demo fortfahren"
  },
  "Eigen bedrijf starten": {
    "en": "Start your own company workspace",
    "de": "Eigene Unternehmensumgebung starten"
  },
  "Demo niet bewaard": {
    "en": "Demo not saved",
    "de": "Demo nicht gespeichert"
  },
  "Demo bewaard": {
    "en": "Demo saved",
    "de": "Demo gespeichert"
  },
  "Alleen in deze browser, bij dit voorbeeld": {
    "en": "Only in this browser, for this example",
    "de": "Nur in diesem Browser, für dieses Beispiel"
  },
  "Je browser kon deze wijziging niet bewaren. Houd dit venster open en download zo nodig een export.": {
    "en": "Your browser could not save this change. Keep this window open and download an export if needed.",
    "de": "Ihr Browser konnte diese Änderung nicht speichern. Lassen Sie dieses Fenster geöffnet und laden Sie bei Bedarf einen Export herunter."
  },
  "Bewaren lukte niet. Houd dit venster open.": {
    "en": "Saving failed. Keep this window open.",
    "de": "Speichern fehlgeschlagen. Lassen Sie dieses Fenster geöffnet."
  },
  "Alleen de demo {sector} opnieuw beginnen? Je wijzigingen in dit voorbeeld worden vervangen. De andere demo’s blijven bewaard.": {
    "en": "Start only the {sector} demo again? Your changes in this example will be replaced. The other demos will be preserved.",
    "de": "Nur die Demo {sector} neu beginnen? Ihre Änderungen in diesem Beispiel werden ersetzt. Die anderen Demos bleiben gespeichert."
  },
  "Rondleiding demo {sector}, stap {step} van {total}": {
    "en": "{sector} demo tour, step {step} of {total}",
    "de": "Demorundgang {sector}, Schritt {step} von {total}"
  },
  "{sector} · stap {step} van {total}": {
    "en": "{sector} · step {step} of {total}",
    "de": "{sector} · Schritt {step} von {total}"
  },
  "Rondleiding sluiten": {
    "en": "Close tour",
    "de": "Rundgang schließen"
  },
  "Vorige": {
    "en": "Previous",
    "de": "Zurück"
  },
  "Vrij verkennen": {
    "en": "Explore freely",
    "de": "Frei erkunden"
  },
  "Afronden": {
    "en": "Finish",
    "de": "Abschließen"
  },
  "Volgende": {
    "en": "Next",
    "de": "Weiter"
  },
  "Demobediening": {
    "en": "Demo controls",
    "de": "Demosteuerung"
  },
  "Fictieve gegevens · alleen in deze browser": {
    "en": "Fictional data · only in this browser",
    "de": "Fiktive Daten · nur in diesem Browser"
  },
  "Andere demo kiezen": {
    "en": "Choose another demo",
    "de": "Andere Demo auswählen"
  },
  "Opnieuw beginnen": {
    "en": "Start again",
    "de": "Neu beginnen"
  },
  "Rondleiding": {
    "en": "Guided tour",
    "de": "Rundgang"
  },
  "Demogegevens worden alleen in deze browser bewaard. Echt accountbeheer, uitnodigingen, documentopslag en serverherstel zijn beschikbaar in je eigen bedrijfsomgeving.": {
    "en": "Demo data is saved only in this browser. Real account management, invitations, document storage and server recovery are available in your own business workspace.",
    "de": "Demodaten werden nur in diesem Browser gespeichert. Echte Kontoverwaltung, Einladungen, Dokumentenablage und Serverwiederherstellung sind in Ihrer eigenen Unternehmensumgebung verfügbar."
  },
  "Je demotoegang is geldig tot {date}.": {
    "en": "Your demo access is valid until {date}.",
    "de": "Ihr Demozugang ist bis zum {date} gültig."
  },
  "Open demo {sector}": {
    "en": "Open {sector} demo",
    "de": "Demo {sector} öffnen"
  },
  "Je voorbeeldomgeving openen…": {
    "en": "Opening your sample workspace…",
    "de": "Ihre Beispielumgebung wird geöffnet…"
  },
  "Kiezen is niet gelukt. Probeer het opnieuw.": {
    "en": "Selection failed. Please try again.",
    "de": "Auswahl fehlgeschlagen. Versuchen Sie es erneut."
  },
  "Staalbouwer": {
    "en": "Steel fabricator",
    "de": "Stahlbauer"
  },
  "Aannemer": {
    "en": "Contractor",
    "de": "Bauunternehmen"
  },
  "Projectontwikkelaar": {
    "en": "Property developer",
    "de": "Projektentwickler"
  },
  "Van engineering naar productie en montage, met de bezetting per afdeling in beeld.": {
    "en": "From engineering to production and installation, with capacity visible for each department.",
    "de": "Von der Konstruktion bis zur Fertigung und Montage, mit Überblick über die Auslastung jeder Abteilung."
  },
  "Stem voorbereiding, uitvoering en onderaannemers af tot aan de oplevering.": {
    "en": "Coordinate preparation, construction and subcontractors through to handover.",
    "de": "Stimmen Sie Vorbereitung, Ausführung und Nachunternehmer bis zur Übergabe aufeinander ab."
  },
  "Volg ontwikkeling, vergunningen en realisatie over meerdere projecten en mijlpalen.": {
    "en": "Track development, permits and construction across projects and milestones.",
    "de": "Verfolgen Sie Entwicklung, Genehmigungen und Realisierung über mehrere Projekte und Meilensteine hinweg."
  },
  "1. Verplaats een taak in productie": {
    "en": "1. Move a production task",
    "de": "1. Eine Fertigungsaufgabe verschieben"
  },
  "Gebruik voorbeeldproject Bedrijfshal Noord, fase Productie. Sleep de taakbalk Staalconstructie produceren één werkdag naar rechts. Daarna volgen de montagetaken.": {
    "en": "Use sample project “Bedrijfshal Noord”, phase “Productie”. Drag the “Staalconstructie produceren” task bar one working day to the right. Installation tasks follow afterwards.",
    "de": "Verwenden Sie das Beispielprojekt „Bedrijfshal Noord“, Phase „Productie“. Ziehen Sie den Aufgabenbalken „Staalconstructie produceren“ einen Arbeitstag nach rechts. Danach folgen die Montageaufgaben."
  },
  "Gebruik voorbeeldproject Bedrijfshal Noord, fase Productie. Tik op Staalconstructie produceren in de takenlijst om de startdatum en duur te bekijken.": {
    "en": "Use sample project “Bedrijfshal Noord”, phase “Productie”. Tap “Staalconstructie produceren” in the task list to view its start date and duration.",
    "de": "Verwenden Sie das Beispielprojekt „Bedrijfshal Noord“, Phase „Productie“. Tippen Sie in der Aufgabenliste auf „Staalconstructie produceren“, um Startdatum und Dauer zu sehen."
  },
  "2. Bekijk wat er verandert in de bezetting": {
    "en": "2. Review the change in capacity",
    "de": "2. Die Änderung der Auslastung prüfen"
  },
  "Kies Dag bij de tijdschaal. De productie- en montage-uren worden dan per werkdag getoond, naast de beschikbare capaciteit.": {
    "en": "Choose Day as the timescale. Production and installation hours are shown per working day alongside available capacity.",
    "de": "Wählen Sie Tag als Zeitskala. Fertigungs- und Montagestunden werden dann pro Arbeitstag neben der verfügbaren Kapazität angezeigt."
  },
  "3. Bekijk de montagebezetting": {
    "en": "3. Review the installation team",
    "de": "3. Die Montagebesetzung prüfen"
  },
  "Kies Montage bij het afdelingsfilter. Je ziet de fictieve montagemedewerkers en hun werkbare uren per week. Taken toewijzen gebeurt bij Afdelingsplanning.": {
    "en": "Choose “Montage” in the department filter. You will see the fictional installation staff and their working hours per week. Assign tasks in Department planning.",
    "de": "Wählen Sie „Montage“ im Abteilungsfilter. Sie sehen die fiktiven Montagemitarbeiter und ihre Arbeitsstunden pro Woche. Aufgaben weisen Sie in der Abteilungsplanung zu."
  },
  "4. Controleer de geplande taakuren": {
    "en": "4. Check the planned task hours",
    "de": "4. Die geplanten Aufgabenstunden prüfen"
  },
  "Kies Geplande taakuren (Gantt). Je ziet per staalbouwproject dezelfde taakuren als bij Capaciteit. Het rapport opent voor alle weken; je kunt het bereik daarna aanpassen.": {
    "en": "Choose Planned task hours (Gantt). Each steel construction project shows the same task hours as Capacity. The report opens for all weeks; you can adjust the range afterwards.",
    "de": "Wählen Sie Geplante Aufgabenstunden (Gantt). Pro Stahlbauprojekt sehen Sie dieselben Aufgabenstunden wie unter Kapazität. Der Bericht öffnet sich für alle Wochen; den Zeitraum können Sie anschließend anpassen."
  },
  "1. Verplaats een taak in de ruwbouw": {
    "en": "1. Move a structural construction task",
    "de": "1. Eine Rohbauaufgabe verschieben"
  },
  "Gebruik voorbeeldproject Nieuwbouw 12 woningen, fase Uitvoering. Sleep de taakbalk Ruwbouw uitvoeren één werkdag naar rechts. De volgende fase is Onderaannemers.": {
    "en": "Use sample project “Nieuwbouw 12 woningen”, phase “Uitvoering”. Drag the “Ruwbouw uitvoeren” task bar one working day to the right. The next phase is “Onderaannemers”.",
    "de": "Verwenden Sie das Beispielprojekt „Nieuwbouw 12 woningen“, Phase „Uitvoering“. Ziehen Sie den Aufgabenbalken „Ruwbouw uitvoeren“ einen Arbeitstag nach rechts. Die nächste Phase ist „Onderaannemers“."
  },
  "Gebruik voorbeeldproject Nieuwbouw 12 woningen, fase Uitvoering. Tik op Ruwbouw uitvoeren in de takenlijst om de startdatum en duur te bekijken.": {
    "en": "Use sample project “Nieuwbouw 12 woningen”, phase “Uitvoering”. Tap “Ruwbouw uitvoeren” in the task list to view its start date and duration.",
    "de": "Verwenden Sie das Beispielprojekt „Nieuwbouw 12 woningen“, Phase „Uitvoering“. Tippen Sie in der Aufgabenliste auf „Ruwbouw uitvoeren“, um Startdatum und Dauer zu sehen."
  },
  "2. Bekijk wat er verandert in de uitvoering": {
    "en": "2. Review the changes in construction",
    "de": "2. Die Änderungen der Ausführung prüfen"
  },
  "Kies Maand bij de tijdschaal. Zo zie je de uren van Uitvoering en Onderaannemers verdeeld over de bouwperiode.": {
    "en": "Choose Month as the timescale. Hours for “Uitvoering” and “Onderaannemers” are shown across the construction period.",
    "de": "Wählen Sie Monat als Zeitskala. So sehen Sie die Stunden für „Uitvoering“ und „Onderaannemers“ über die Bauzeit verteilt."
  },
  "3. Bekijk de uitvoeringsploeg": {
    "en": "3. Review the construction team",
    "de": "3. Das Ausführungsteam prüfen"
  },
  "Kies Uitvoering bij het afdelingsfilter. Je ziet de fictieve uitvoeringsploeg en hun werkbare uren per week. Taken toewijzen gebeurt bij Afdelingsplanning.": {
    "en": "Choose “Uitvoering” in the department filter. You will see the fictional construction team and their working hours per week. Assign tasks in Department planning.",
    "de": "Wählen Sie „Uitvoering“ im Abteilungsfilter. Sie sehen das fiktive Ausführungsteam und seine Arbeitsstunden pro Woche. Aufgaben weisen Sie in der Abteilungsplanung zu."
  },
  "4. Controleer de bouwprojecten": {
    "en": "4. Check the construction projects",
    "de": "4. Die Bauprojekte prüfen"
  },
  "Kies het rapport Projecten per status. Het overzicht groepeert de bouwprojecten naar In te plannen, Ingepland en Gereed.": {
    "en": "Choose the Projects by status report. It groups construction projects into To be scheduled, Scheduled and Completed.",
    "de": "Wählen Sie den Bericht Projekte nach Status. Er gruppiert Bauprojekte nach Einzuplanen, Eingeplant und Abgeschlossen."
  },
  "1. Verplaats een taak in vergunningen": {
    "en": "1. Move a permit task",
    "de": "1. Eine Genehmigungsaufgabe verschieben"
  },
  "Gebruik voorbeeldproject Woonkwartier Parkzicht, fase Vergunningen. Sleep de taakbalk Vergunningstraject begeleiden één werkdag naar rechts. De planning loopt over meerdere maanden; Overdracht is de eindmijlpaal.": {
    "en": "Use sample project “Woonkwartier Parkzicht”, phase “Vergunningen”. Drag the “Vergunningstraject begeleiden” task bar one working day to the right. The schedule spans several months; “Overdracht” is the final milestone.",
    "de": "Verwenden Sie das Beispielprojekt „Woonkwartier Parkzicht“, Phase „Vergunningen“. Ziehen Sie den Aufgabenbalken „Vergunningstraject begeleiden“ einen Arbeitstag nach rechts. Die Planung umfasst mehrere Monate; „Overdracht“ ist der letzte Meilenstein."
  },
  "Gebruik voorbeeldproject Woonkwartier Parkzicht, fase Vergunningen. Tik op Vergunningstraject begeleiden voor de startdatum en duur. De planning loopt over meerdere maanden; Overdracht is de eindmijlpaal.": {
    "en": "Use sample project “Woonkwartier Parkzicht”, phase “Vergunningen”. Tap “Vergunningstraject begeleiden” for its start date and duration. The schedule spans several months; “Overdracht” is the final milestone.",
    "de": "Verwenden Sie das Beispielprojekt „Woonkwartier Parkzicht“, Phase „Vergunningen“. Tippen Sie auf „Vergunningstraject begeleiden“, um Startdatum und Dauer zu sehen. Die Planung umfasst mehrere Monate; „Overdracht“ ist der letzte Meilenstein."
  },
  "2. Bekijk wat er verandert per maand": {
    "en": "2. Review the changes by month",
    "de": "2. Die Änderungen pro Monat prüfen"
  },
  "Kies Maand bij de tijdschaal. De langere vergunning- en realisatietrajecten zijn zo per maand te vergelijken met de beschikbare capaciteit.": {
    "en": "Choose Month as the timescale. Compare the longer permit and construction processes with available capacity for each month.",
    "de": "Wählen Sie Monat als Zeitskala. So vergleichen Sie die längeren Genehmigungs- und Realisierungsprozesse pro Monat mit der verfügbaren Kapazität."
  },
  "3. Bekijk de realisatiecapaciteit": {
    "en": "3. Review the delivery capacity",
    "de": "3. Die Realisierungskapazität prüfen"
  },
  "Kies Realisatie bij het afdelingsfilter. Je ziet de fictieve medewerkers voor realisatie en hun werkbare uren per week. Taken toewijzen gebeurt bij Afdelingsplanning.": {
    "en": "Choose “Realisatie” in the department filter. You will see the fictional delivery staff and their working hours per week. Assign tasks in Department planning.",
    "de": "Wählen Sie „Realisatie“ im Abteilungsfilter. Sie sehen die fiktiven Mitarbeiter für die Realisierung und ihre Arbeitsstunden pro Woche. Aufgaben weisen Sie in der Abteilungsplanung zu."
  },
  "4. Overzie het hele ontwikkeltraject": {
    "en": "4. Review the full development process",
    "de": "4. Den gesamten Entwicklungsprozess überblicken"
  },
  "Kies Geplande taakuren (Gantt). Het rapport telt het hele traject mee, ook de vergunningen- en realisatie-uren buiten de huidige week. Bij Bereik kun je terug naar één week.": {
    "en": "Choose Planned task hours (Gantt). The report includes the entire process, including permit and construction hours outside the current week. Use Range to return to a single week.",
    "de": "Wählen Sie Geplante Aufgabenstunden (Gantt). Der Bericht umfasst den gesamten Prozess, einschließlich der Genehmigungs- und Realisierungsstunden außerhalb der aktuellen Woche. Unter Zeitraum können Sie zu einer einzelnen Woche zurückkehren."
  }
};
  L.register(catalog);
  const knownTranslations=new Set(Object.values(catalog).flatMap(entry=>Object.values(entry)));
  function url(value) {
    if(!L.hasPreference()&&L.get()==="nl")return String(value);
    const localized=L.url(value);if(localized!==String(value))return localized;
    try {
      const target=new URL(value,location.href),config=window.CWS_DEMO_CONFIG||{};
      const origins=new Set([location.origin]);
      for(const owned of [config.websiteUrl,config.signupUrl])if(owned)origins.add(new URL(owned,location.href).origin);
      if(!["http:","https:"].includes(target.protocol)||!origins.has(target.origin)||target.username||target.password)return String(value);
      target.searchParams.set("lang",L.get());
      return /^[a-z][a-z0-9+.-]*:|^\/\//i.test(String(value))?target.href:target.pathname+target.search+target.hash;
    } catch {return String(value);}
  }
  function text(node,source){
    if(!node)return;
    node.removeAttribute("data-cws-i18n");
    node.textContent=typeof source==="function"?source():L.t(source);
  }
  function error(value,fallback) {
    const codes={
      DEMO_GRANT_USED:"Deze demolink is al gebruikt. Open je bestaande demosessie of vraag de demo opnieuw aan.",
      DEMO_GRANT_INVALID:"Deze demolink is ongeldig of verlopen. Vraag de demo opnieuw aan.",
      DEMO_SESSION_REQUIRED:"Je demotoegang is verlopen. Vraag een nieuwe demo aan om verder te gaan.",
      DEMO_UNAVAILABLE:"De demo kan tijdelijk niet worden geopend. Probeer het opnieuw."
    };
    const source=codes[value?.code]||value?.message;
    if(Object.hasOwn(catalog,source))return L.t(source);
    if(knownTranslations.has(source))return source;
    return L.t(fallback);
  }
  window.CWSDemoLocale=Object.freeze({url,text,error});
})();
