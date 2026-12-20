// One fictional starter project for each of the 24 authored practice examples.
// Project names, tasks, departments and hours originate from website/practice-examples.json.
// Durations assume one 8-hour example employee per department, sequential tasks.
export const TRIAL_SECTORS = Object.freeze({
  "staalbouwer": {
    "name": {
      "nl": "Staalbouw",
      "de": "Stahlbau",
      "en": "Steel fabrication"
    },
    "locales": {
      "nl": {
        "project": "Staalconstructie voor een bedrijfshal",
        "departments": [
          "Engineering",
          "Werkplaats",
          "Montage"
        ],
        "tasks": [
          "Tekeningen en vrijgave",
          "Fabricage en werkpakketten",
          "Afwerking en transportvoorbereiding",
          "Montage en controle"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Steel frame for a commercial building",
        "departments": [
          "Engineering",
          "Workshop",
          "Installation"
        ],
        "tasks": [
          "Drawings and release",
          "Fabrication and work packages",
          "Finishing and transport preparation",
          "Installation and check"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Stahlkonstruktion einer Gewerbehalle",
        "departments": [
          "Engineering",
          "Werkstatt",
          "Montage"
        ],
        "tasks": [
          "Zeichnungen und Freigabe",
          "Fertigung und Arbeitspakete",
          "Oberflächenbehandlung und Transportvorbereitung",
          "Montage und Kontrolle"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      72,
      24,
      48
    ],
    "durations": [
      2,
      9,
      3,
      6
    ]
  },
  "aannemer": {
    "name": {
      "nl": "Aannemers en nieuwbouw",
      "de": "Bauunternehmen und Neubau",
      "en": "Contractors and new construction"
    },
    "locales": {
      "nl": {
        "project": "Uitbouw van een bedrijfsruimte",
        "departments": [
          "Voorbereiding",
          "Bouwploeg",
          "Uitvoering"
        ],
        "tasks": [
          "Werkvoorbereiding en uitzetten",
          "Ruwbouw voorbereiden en uitvoeren",
          "Aansluitingen en afbouw",
          "Controle en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Extension to a commercial building",
        "departments": [
          "Preparation",
          "Site crew",
          "Site management"
        ],
        "tasks": [
          "Preparation and setting out",
          "Prepare and execute structural works",
          "Connections and fit-out",
          "Inspection and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Anbau eines Betriebsgebäudes",
        "departments": [
          "Vorbereitung",
          "Baukolonne",
          "Bauleitung"
        ],
        "tasks": [
          "Arbeitsvorbereitung und Absteckung",
          "Rohbau vorbereiten und ausführen",
          "Anschlüsse und Ausbau",
          "Kontrolle und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      64,
      40,
      16
    ],
    "durations": [
      2,
      8,
      5,
      2
    ]
  },
  "installateur": {
    "name": {
      "nl": "Installatiebedrijven",
      "de": "Installationsbetriebe",
      "en": "Installation contractors"
    },
    "locales": {
      "nl": {
        "project": "Installatie van een werkplaats",
        "departments": [
          "Voorbereiding",
          "Monteurs"
        ],
        "tasks": [
          "Werkopname en materiaalafstemming",
          "Leidingen en kabelwegen",
          "Afmontage",
          "Testen en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Workshop services installation",
        "departments": [
          "Preparation",
          "Installers"
        ],
        "tasks": [
          "Survey and materials coordination",
          "Pipework and cable routes",
          "Final installation",
          "Testing and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Installation einer Werkstatt",
        "departments": [
          "Vorbereitung",
          "Monteure"
        ],
        "tasks": [
          "Aufmaß und Materialabstimmung",
          "Leitungen und Kabeltrassen",
          "Endmontage",
          "Prüfung und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      1
    ],
    "hours": [
      16,
      56,
      32,
      16
    ],
    "durations": [
      2,
      7,
      4,
      2
    ]
  },
  "projectontwikkelaar": {
    "name": {
      "nl": "Projectontwikkeling",
      "de": "Projektentwicklung",
      "en": "Property development"
    },
    "locales": {
      "nl": {
        "project": "Voorbereiding van een kleinschalig bouwproject",
        "departments": [
          "Projectteam"
        ],
        "tasks": [
          "Uitgangspunten en beslislijst",
          "Ontwerpafstemming",
          "Voorbereiding uitvoering",
          "Overdracht en open punten"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Preparation of a small development",
        "departments": [
          "Project team"
        ],
        "tasks": [
          "Requirements and decision list",
          "Design coordination",
          "Execution preparation",
          "Handover and outstanding items"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Vorbereitung eines kleinen Bauprojekts",
        "departments": [
          "Projektteam"
        ],
        "tasks": [
          "Vorgaben und Entscheidungsliste",
          "Entwurfsabstimmung",
          "Ausführungsvorbereitung",
          "Übergabe und offene Punkte"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      0,
      0,
      0
    ],
    "hours": [
      24,
      40,
      24,
      16
    ],
    "durations": [
      3,
      5,
      3,
      2
    ]
  },
  "machinebouwer": {
    "name": {
      "nl": "Machinebouw",
      "de": "Maschinenbau",
      "en": "Machine building"
    },
    "locales": {
      "nl": {
        "project": "Assemblage van een productiemodule",
        "departments": [
          "Engineering",
          "Assemblage",
          "Testteam",
          "Projectteam"
        ],
        "tasks": [
          "Engineeringvrijgave",
          "Assemblage voorbereiden en uitvoeren",
          "Testopstelling en controles",
          "Afname en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Assembly of a production module",
        "departments": [
          "Engineering",
          "Assembly",
          "Test team",
          "Project team"
        ],
        "tasks": [
          "Engineering release",
          "Prepare and execute assembly",
          "Test setup and checks",
          "Acceptance and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Montage eines Fertigungsmoduls",
        "departments": [
          "Engineering",
          "Montage",
          "Prüfteam",
          "Projektteam"
        ],
        "tasks": [
          "Engineering-Freigabe",
          "Montage vorbereiten und ausführen",
          "Prüfaufbau und Kontrollen",
          "Abnahme und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      2,
      3
    ],
    "hours": [
      24,
      72,
      32,
      16
    ],
    "durations": [
      3,
      9,
      4,
      2
    ]
  },
  "interieurbouwer": {
    "name": {
      "nl": "Interieurbouw",
      "de": "Innenausbau",
      "en": "Interior fit-out"
    },
    "locales": {
      "nl": {
        "project": "Werkplaats en montage van een balie",
        "departments": [
          "Voorbereiding",
          "Werkplaats",
          "Montage"
        ],
        "tasks": [
          "Inmeten en tekeningen akkoord",
          "Werkplaatsproductie",
          "Afwerking en gereedmelding",
          "Plaatsing en oplevering"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Fabrication and installation of a reception desk",
        "departments": [
          "Preparation",
          "Workshop",
          "Installation"
        ],
        "tasks": [
          "Survey and drawing approval",
          "Workshop production",
          "Finishing and readiness check",
          "Installation and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Werkstatt und Montage eines Empfangstresens",
        "departments": [
          "Vorbereitung",
          "Werkstatt",
          "Montage"
        ],
        "tasks": [
          "Aufmaß und Zeichnungsfreigabe",
          "Werkstattfertigung",
          "Oberfläche und Fertigmeldung",
          "Einbau und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      48,
      24,
      24
    ],
    "durations": [
      2,
      6,
      3,
      3
    ]
  },
  "prefab": {
    "name": {
      "nl": "Prefab",
      "de": "Vorfertigung",
      "en": "Prefabrication"
    },
    "locales": {
      "nl": {
        "project": "Voorbereiding en plaatsing van prefab elementen",
        "departments": [
          "Voorbereiding",
          "Productie",
          "Montage"
        ],
        "tasks": [
          "Elementindeling en vrijgave",
          "Productie en gereedmelding",
          "Opslag en transportafstemming",
          "Plaatsing en aansluitcontrole"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Preparation and erection of prefabricated elements",
        "departments": [
          "Preparation",
          "Production",
          "Installation"
        ],
        "tasks": [
          "Element layout and release",
          "Production and readiness",
          "Storage and transport coordination",
          "Erection and connection checks"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Vorbereitung und Montage vorgefertigter Elemente",
        "departments": [
          "Vorbereitung",
          "Fertigung",
          "Montage"
        ],
        "tasks": [
          "Elementaufteilung und Freigabe",
          "Fertigung und Fertigmeldung",
          "Lager- und Transportabstimmung",
          "Montage und Anschlusskontrolle"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      0,
      2
    ],
    "hours": [
      24,
      64,
      16,
      40
    ],
    "durations": [
      3,
      8,
      2,
      5
    ]
  },
  "dak-gevel": {
    "name": {
      "nl": "Dak- en gevelbouw",
      "de": "Dach- und Fassadenbau",
      "en": "Roof and facade construction"
    },
    "locales": {
      "nl": {
        "project": "Dak- en geveldelen van een uitbouw",
        "departments": [
          "Voorbereiding",
          "Montage",
          "Uitvoering"
        ],
        "tasks": [
          "Werkvakken en aansluitdetails",
          "Dak- en gevelmontage",
          "Aansluitingen en afwerking",
          "Controle en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Roof and facade elements of an extension",
        "departments": [
          "Preparation",
          "Installation",
          "Site management"
        ],
        "tasks": [
          "Work sections and interface details",
          "Roof and facade installation",
          "Interfaces and finishing",
          "Check and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Dach- und Fassadenteile eines Anbaus",
        "departments": [
          "Vorbereitung",
          "Montage",
          "Bauleitung"
        ],
        "tasks": [
          "Bauabschnitte und Anschlussdetails",
          "Dach- und Fassadenmontage",
          "Anschlüsse und Abschlussarbeiten",
          "Kontrolle und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      64,
      24,
      8
    ],
    "durations": [
      2,
      8,
      3,
      1
    ]
  },
  "infra": {
    "name": {
      "nl": "Infra en GWW",
      "de": "Tiefbau und Infrastruktur",
      "en": "Civil engineering"
    },
    "locales": {
      "nl": {
        "project": "Werkvakken voor een terreinontsluiting",
        "departments": [
          "Voorbereiding",
          "Grondploeg",
          "Uitvoering"
        ],
        "tasks": [
          "Werkvakvoorbereiding",
          "Onderbouw en aanleg",
          "Aansluitingen en afwerken",
          "Controle en vrijgave"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Work sections for site access infrastructure",
        "departments": [
          "Preparation",
          "Groundworks crew",
          "Site management"
        ],
        "tasks": [
          "Work section preparation",
          "Formation and construction",
          "Connections and finishing",
          "Check and release"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Bauabschnitte einer Geländeerschließung",
        "departments": [
          "Vorbereitung",
          "Tiefbaukolonne",
          "Bauleitung"
        ],
        "tasks": [
          "Bauabschnittsvorbereitung",
          "Unterbau und Herstellung",
          "Anschlüsse und Abschlussarbeiten",
          "Kontrolle und Freigabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      72,
      32,
      16
    ],
    "durations": [
      2,
      9,
      4,
      2
    ]
  },
  "engineering": {
    "name": {
      "nl": "Engineering",
      "de": "Engineering",
      "en": "Engineering"
    },
    "locales": {
      "nl": {
        "project": "Uitwerking van twee projectpakketten",
        "departments": [
          "Engineering",
          "Projectteam"
        ],
        "tasks": [
          "Uitgangspunten vastleggen",
          "Ontwerp en interne controle",
          "Afstemming opdrachtgever",
          "Vrijgave en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Development of two project packages",
        "departments": [
          "Engineering",
          "Project team"
        ],
        "tasks": [
          "Define inputs",
          "Design and internal checking",
          "Client coordination",
          "Release and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Ausarbeitung zweier Projektpakete",
        "departments": [
          "Engineering",
          "Projektteam"
        ],
        "tasks": [
          "Vorgaben festlegen",
          "Entwurf und interne Prüfung",
          "Abstimmung Auftraggeber",
          "Freigabe und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      0,
      1,
      0
    ],
    "hours": [
      24,
      48,
      16,
      8
    ],
    "durations": [
      3,
      6,
      2,
      1
    ]
  },
  "onderhoud": {
    "name": {
      "nl": "Onderhoud",
      "de": "Instandhaltung",
      "en": "Maintenance"
    },
    "locales": {
      "nl": {
        "project": "Gepland onderhoud aan een bedrijfsruimte",
        "departments": [
          "Voorbereiding",
          "Onderhoudsteam",
          "Uitvoering"
        ],
        "tasks": [
          "Werkopname en voorbereiding",
          "Onderhoudswerk uitvoeren",
          "Controle en herstelpunten",
          "Terugkoppeling en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Planned maintenance of a workplace",
        "departments": [
          "Preparation",
          "Maintenance team",
          "Site management"
        ],
        "tasks": [
          "Survey and preparation",
          "Perform maintenance",
          "Checks and remedial work",
          "Feedback and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Geplante Instandhaltung eines Betriebsbereichs",
        "departments": [
          "Vorbereitung",
          "Instandhaltungsteam",
          "Bauleitung"
        ],
        "tasks": [
          "Aufnahme und Vorbereitung",
          "Instandhaltung ausführen",
          "Kontrolle und Nacharbeit",
          "Rückmeldung und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      40,
      16,
      8
    ],
    "durations": [
      2,
      5,
      2,
      1
    ]
  },
  "productie-montage": {
    "name": {
      "nl": "Productie en montage",
      "de": "Fertigung und Montage",
      "en": "Production and installation"
    },
    "locales": {
      "nl": {
        "project": "Werkplaats en montage van een bordes",
        "departments": [
          "Voorbereiding",
          "Werkplaats",
          "Montage"
        ],
        "tasks": [
          "Voorbereiding en werkpakketten",
          "Productie",
          "Gereedmaken voor uitvoering",
          "Montage"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Fabrication and installation of a platform",
        "departments": [
          "Preparation",
          "Workshop",
          "Installation"
        ],
        "tasks": [
          "Preparation and work packages",
          "Production",
          "Prepare for execution",
          "Installation"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Werkstatt und Montage einer Plattform",
        "departments": [
          "Vorbereitung",
          "Werkstatt",
          "Montage"
        ],
        "tasks": [
          "Vorbereitung und Arbeitspakete",
          "Fertigung",
          "Bereitstellung zur Ausführung",
          "Montage"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      48,
      16,
      32
    ],
    "durations": [
      2,
      6,
      2,
      4
    ]
  },
  "renovatie": {
    "name": {
      "nl": "Renovatie en verbouw",
      "de": "Sanierung und Umbau",
      "en": "Renovation and remodelling"
    },
    "locales": {
      "nl": {
        "project": "Renovatie van een kantoorverdieping",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Werkopname",
          "Voorbereiding en renovatiewerk",
          "Aansluitingen en afbouw",
          "Oplevering"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Renovation of an office floor",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Survey",
          "Preparation and renovation",
          "Connections and fit-out",
          "Handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Sanierung einer Büroetage",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Bestandsaufnahme",
          "Vorbereitung und Sanierungsarbeiten",
          "Anschlüsse und Ausbau",
          "Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      48,
      24,
      16
    ],
    "durations": [
      2,
      6,
      3,
      2
    ]
  },
  "timmer-houtbouw": {
    "name": {
      "nl": "Timmerwerk en houtbouw",
      "de": "Zimmerei und Holzbau",
      "en": "Carpentry and timber construction"
    },
    "locales": {
      "nl": {
        "project": "Houten wand- en dakelementen",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Inmeten en tekenwerk",
          "Zagen en samenstellen",
          "Afwerken en gereedmaken",
          "Plaatsing"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Timber wall and roof elements",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Survey and drawings",
          "Cutting and assembly",
          "Finishing and readiness",
          "Installation"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Holzwand- und Dachelemente",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Aufmaß und Zeichnungen",
          "Zuschnitt und Zusammenbau",
          "Nachbearbeitung und Bereitstellung",
          "Einbau"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      48,
      24,
      32
    ],
    "durations": [
      2,
      6,
      3,
      4
    ]
  },
  "betonbouw": {
    "name": {
      "nl": "Betonbouw",
      "de": "Betonbau",
      "en": "Concrete construction"
    },
    "locales": {
      "nl": {
        "project": "Bekisting en uitvoering van een betonvloer",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Werkvoorbereiding",
          "Bekisting en voorbereidend werk",
          "Uitvoering en afwerking",
          "Controle en vrijgave"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Formwork and execution of a concrete slab",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Preparation",
          "Formwork and preparation",
          "Execution and finishing",
          "Check and release"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Schalung und Ausführung einer Betonplatte",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Arbeitsvorbereitung",
          "Schalung und vorbereitende Arbeiten",
          "Ausführung und Nachbearbeitung",
          "Kontrolle und Freigabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      24,
      64,
      40,
      16
    ],
    "durations": [
      3,
      8,
      5,
      2
    ]
  },
  "metselwerk": {
    "name": {
      "nl": "Metselwerk",
      "de": "Mauerwerk",
      "en": "Masonry"
    },
    "locales": {
      "nl": {
        "project": "Metselwerk van een aanbouw",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Werkvakken en maatvoering",
          "Metselwerk uitvoeren",
          "Aansluitingen en afwerking",
          "Controle"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Masonry for an extension",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Sections and setting out",
          "Execute masonry",
          "Interfaces and finishing",
          "Check"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Mauerwerk eines Anbaus",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Bauabschnitte und Maße",
          "Mauerwerk ausführen",
          "Anschlüsse und Nacharbeit",
          "Kontrolle"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      64,
      24,
      8
    ],
    "durations": [
      2,
      8,
      3,
      1
    ]
  },
  "afbouw": {
    "name": {
      "nl": "Afbouw, stuc- en tegelwerk",
      "de": "Ausbau, Trockenbau und Fliesen",
      "en": "Fit-out, plastering and tiling"
    },
    "locales": {
      "nl": {
        "project": "Afbouw van drie gebruiksruimten",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Werkopname en vrijgave",
          "Wanden en voorbereidende afbouw",
          "Stuc- of tegelafwerking",
          "Controle en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Fit-out of three rooms",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Survey and release",
          "Partitions and preparatory fit-out",
          "Plaster or tile finishes",
          "Check and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Ausbau von drei Nutzräumen",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Aufnahme und Freigabe",
          "Wände und vorbereitender Ausbau",
          "Putz- oder Fliesenarbeiten",
          "Kontrolle und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      48,
      32,
      16
    ],
    "durations": [
      2,
      6,
      4,
      2
    ]
  },
  "schilderwerk": {
    "name": {
      "nl": "Schilder- en afwerkingswerk",
      "de": "Maler- und Beschichtungsarbeiten",
      "en": "Painting and finishing"
    },
    "locales": {
      "nl": {
        "project": "Afwerking van een gerenoveerde werkruimte",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Opname en ondergrondcontrole",
          "Voorbereiden en afplakken",
          "Schilderwerk en herstelpunten",
          "Controle en opleveren"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Finishes for a renovated work area",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Survey and substrate checks",
          "Preparation and masking",
          "Painting and remedial work",
          "Check and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Beschichtung eines sanierten Arbeitsbereichs",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Aufnahme und Untergrundprüfung",
          "Vorbereiten und Abdecken",
          "Beschichtung und Nacharbeit",
          "Kontrolle und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      40,
      32,
      8
    ],
    "durations": [
      2,
      5,
      4,
      1
    ]
  },
  "grondwerk": {
    "name": {
      "nl": "Grondwerk",
      "de": "Erdarbeiten",
      "en": "Groundworks"
    },
    "locales": {
      "nl": {
        "project": "Grondwerk voor een klein bouwterrein",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Werkvoorbereiding en uitzetten",
          "Grondwerk en inrichting",
          "Aansluitingen en aanvullen",
          "Controle en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Groundworks for a small building site",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Preparation and setting out",
          "Earthworks and setup",
          "Connections and backfill",
          "Check and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Erdarbeiten für ein kleines Baufeld",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Vorbereitung und Absteckung",
          "Erdarbeiten und Einrichtung",
          "Anschlüsse und Verfüllung",
          "Kontrolle und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      64,
      24,
      8
    ],
    "durations": [
      2,
      8,
      3,
      1
    ]
  },
  "sloopwerk": {
    "name": {
      "nl": "Selectieve sloop",
      "de": "Selektiver Rückbau",
      "en": "Selective demolition"
    },
    "locales": {
      "nl": {
        "project": "Selectief vrijmaken van een verbouwzone",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Opname en randvoorwaarden",
          "Werkzones en uitvoering",
          "Afvoer en gereedmelding",
          "Controle en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Selective strip-out of a renovation zone",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Survey and constraints",
          "Work zones and execution",
          "Removal and readiness",
          "Check and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Selektiver Rückbau einer Umbauzone",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Aufnahme und Randbedingungen",
          "Arbeitszonen und Ausführung",
          "Abtransport und Fertigmeldung",
          "Kontrolle und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      24,
      48,
      24,
      16
    ],
    "durations": [
      3,
      6,
      3,
      2
    ]
  },
  "restauratie": {
    "name": {
      "nl": "Restauratie",
      "de": "Restaurierung",
      "en": "Restoration"
    },
    "locales": {
      "nl": {
        "project": "Herstelwerk aan een bestaand gebouw",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Opname en vastleggen uitgangspunten",
          "Voorbereiden en proefvlak",
          "Herstelwerk",
          "Controle en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Repair work to an existing building",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Survey and inputs",
          "Preparation and trial area",
          "Repair work",
          "Check and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Instandsetzung eines Bestandsgebäudes",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Aufnahme und Vorgaben",
          "Vorbereitung und Musterfläche",
          "Instandsetzung",
          "Kontrolle und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      24,
      32,
      40,
      16
    ],
    "durations": [
      3,
      4,
      5,
      2
    ]
  },
  "isolatie": {
    "name": {
      "nl": "Isolatie en verduurzaming",
      "de": "Dämmung und energetische Sanierung",
      "en": "Insulation and retrofit"
    },
    "locales": {
      "nl": {
        "project": "Isolatiewerk in twee bouwdelen",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Opname en detailafstemming",
          "Voorbereiding en isolatiewerk",
          "Aansluitingen en afwerken",
          "Controle en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Insulation work in two building sections",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Survey and detail coordination",
          "Preparation and insulation",
          "Interfaces and finishing",
          "Check and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Dämmarbeiten in zwei Gebäudeteilen",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Aufnahme und Detailabstimmung",
          "Vorbereitung und Dämmarbeiten",
          "Anschlüsse und Nacharbeit",
          "Kontrolle und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      48,
      24,
      8
    ],
    "durations": [
      2,
      6,
      3,
      1
    ]
  },
  "kozijnen": {
    "name": {
      "nl": "Kozijnen en beglazing",
      "de": "Fenster und Verglasung",
      "en": "Windows and glazing"
    },
    "locales": {
      "nl": {
        "project": "Kozijnmontage in een bedrijfsruimte",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Inmeten en vrijgave",
          "Voorbereiding en montage",
          "Beglazing en aansluitingen",
          "Controle en afstellen"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Window installation in a commercial space",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Survey and release",
          "Preparation and installation",
          "Glazing and interfaces",
          "Check and adjustment"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Fenstermontage in einem Betriebsraum",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Aufmaß und Freigabe",
          "Vorbereitung und Montage",
          "Verglasung und Anschlüsse",
          "Kontrolle und Einstellung"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      40,
      24,
      8
    ],
    "durations": [
      2,
      5,
      3,
      1
    ]
  },
  "bestrating-terrein": {
    "name": {
      "nl": "Bestrating en terreininrichting",
      "de": "Pflaster- und Außenanlagen",
      "en": "Paving and external works"
    },
    "locales": {
      "nl": {
        "project": "Bestrating en afronding van een binnenterrein",
        "departments": [
          "Voorbereiding",
          "Uitvoeringsteam",
          "Projectteam"
        ],
        "tasks": [
          "Uitzetten en werkvakafspraak",
          "Onderbouw en voorbereiden",
          "Bestrating en afwerken",
          "Controle en overdracht"
        ],
        "milestone": "Voorbeeld gereed"
      },
      "en": {
        "project": "Paving and completion of a courtyard",
        "departments": [
          "Preparation",
          "Site team",
          "Project team"
        ],
        "tasks": [
          "Setting out and work section agreement",
          "Formation and preparation",
          "Paving and finishing",
          "Check and handover"
        ],
        "milestone": "Example complete"
      },
      "de": {
        "project": "Pflasterung und Fertigstellung eines Innenhofs",
        "departments": [
          "Vorbereitung",
          "Ausführungsteam",
          "Projektteam"
        ],
        "tasks": [
          "Absteckung und Abschnittsabstimmung",
          "Unterbau und Vorbereitung",
          "Pflasterung und Nacharbeit",
          "Kontrolle und Übergabe"
        ],
        "milestone": "Beispiel abgeschlossen"
      }
    },
    "departmentIndexes": [
      0,
      1,
      1,
      2
    ],
    "hours": [
      16,
      56,
      32,
      8
    ],
    "durations": [
      2,
      7,
      4,
      1
    ]
  }
});
export const trialSector = value => typeof value === "string" && Object.hasOwn(TRIAL_SECTORS,value) ? value : null;
