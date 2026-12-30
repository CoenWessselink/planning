import {escapeHTML} from './i18n.mjs';

const gantt = '/functies/modules/gantt/';
const copy = {
  nl: {
    title: '4D-planning met Gantt en BIM',
    preview: 'Open het 3D-model in een apart venster op een tweede beeldscherm. De 4D-weergave blijft gesynchroniseerd met de Gantt terwijl u de planning controleert.',
    example: 'Koppel modelonderdelen aan taken. Controleer bijvoorbeeld of de staalconstructie al staat op de dag dat de gevelmontage begint.',
    models: 'Een model inlezen',
    input: 'Open IFC uit bijvoorbeeld Tekla of Revit, STEP (STP), een CWS-export uit Revit in JSON of een Revit-bestand (RVT). Voeg desgewenst een stuklijst in CSV toe. Bij RVT kunnen onderdelen vereenvoudigd zijn of ontbreken.',
    revision: 'De werkvolgorde controleren',
    output: 'Controleer het planningsvoorstel uit IFC voordat u taken toevoegt. Vergelijk modelversies en exporteer het revisieoverzicht als CSV. Camerastandpunten kunt u opslaan en inlezen als JSON.',
    share: 'De 4D-planning delen',
    reports: 'Exporteer onderdelen, taakkoppelingen en controles als CSV en het modelrapport als JSON. Voor een presentatie kunt u een PNG maken of, afhankelijk van uw browser, een video in WebM of MP4.',
    viewer: 'Een zelfstandige HTML-viewer bevat alle modelonderdelen, ook verborgen onderdelen. Kies zelf of u gekoppelde pdf’s en eigen controles meestuurt.',
    formats: 'Planningen importeren en exporteren',
    details: 'Controleer bij import de datums en de koppelingen tussen taken. Voor uitwisseling met een ander programma kiest u het bestandsformaat dat uw projectpartner kan openen.',
    shared: 'Import en export',
    cells: 'U kunt ook cellen uit een werkblad plakken.',
    incoming: 'Planning importeren',
    asta: 'Lees Asta Powerproject PP in als het bestand een onversleutelde SQLite-database bevat. Voor Microsoft Project ondersteunt de import MPP14.',
    image: 'Controleer de herkende taken uit een PDF of afbeelding. Voor HEIC en HEIF moet de browser het bestand kunnen openen.',
    outgoing: 'Planning exporteren',
    partner: 'Gebruik Project XML voor Asta Powerproject. Druk het Gantt-diagram af als PDF of deel een afbeelding.',
    csv: 'Met CSV kunt u ook gefilterde of geselecteerde regels en zichtbare kolommen delen. Ook lijsten uit Planbord en Capaciteit kunt u als CSV downloaden.',
    more: 'Bekijk de bestandsformaten voor import en export'
  },
  en: {
    title: '4D planning with Gantt and BIM',
    preview: 'Open the 3D model in a separate window on a second screen. The 4D view stays in sync with the Gantt chart while you check the schedule.',
    example: 'Link model elements to tasks. For example, check whether the steel frame will be in place when façade installation starts.',
    models: 'Import a model',
    input: 'Open IFC from Tekla or Revit, STEP (STP), a CWS JSON export from Revit or a Revit file (RVT). You can add a CSV parts list. The RVT view may simplify or omit some elements.',
    revision: 'Check the work sequence',
    output: 'Review the proposed schedule from IFC before adding tasks. Compare model versions and export the revision report as CSV. Save and import camera views as JSON.',
    share: 'Share the 4D schedule',
    reports: 'Export parts, task links and checks as CSV and the model report as JSON. For a presentation, save a PNG or record a WebM or MP4 video, depending on browser support.',
    viewer: 'The standalone HTML viewer includes all model elements, even hidden ones. Choose whether to include linked PDFs and your own checks.',
    formats: 'Importing and exporting schedules',
    details: 'Check dates and task dependencies after importing. To share work with a project partner, choose a file format their software can open.',
    shared: 'Import and export',
    cells: 'You can also paste cells from a spreadsheet.',
    incoming: 'Import a schedule',
    asta: 'Import Asta Powerproject PP files containing an unencrypted SQLite database. Microsoft Project import supports MPP14.',
    image: 'Check tasks recognised in a PDF or image. HEIC and HEIF require browser support.',
    outgoing: 'Export a schedule',
    partner: 'Use Project XML for Asta Powerproject. Print the Gantt chart to PDF or share an image.',
    csv: 'With CSV you can also share filtered or selected rows and visible columns. Lists from the planning board and capacity view are available as CSV too.',
    more: 'See file formats for import and export'
  },
  de: {
    title: '4D-Planung mit Gantt und BIM',
    preview: 'Öffnen Sie das 3D-Modell in einem separaten Fenster auf einem zweiten Bildschirm. Die 4D-Ansicht bleibt bei der Prüfung des Terminplans mit dem Gantt-Diagramm synchronisiert.',
    example: 'Verknüpfen Sie Bauteile mit Vorgängen. Prüfen Sie beispielsweise, ob das Stahltragwerk zu Beginn der Fassadenmontage bereits steht.',
    models: 'Modell einlesen',
    input: 'Öffnen Sie IFC aus Tekla oder Revit, STEP (STP), einen CWS-JSON-Export aus Revit oder eine Revit-Datei (RVT). Ergänzen Sie bei Bedarf eine CSV-Stückliste. Bei RVT können Bauteile vereinfacht dargestellt werden oder fehlen.',
    revision: 'Arbeitsablauf prüfen',
    output: 'Prüfen Sie den Planungsvorschlag aus IFC, bevor Sie Vorgänge hinzufügen. Vergleichen Sie Modellversionen und exportieren Sie den Revisionsbericht als CSV. Kamerapositionen lassen sich als JSON speichern und einlesen.',
    share: '4D-Planung teilen',
    reports: 'Exportieren Sie Bauteile, Vorgangsverknüpfungen und Prüfungen als CSV und den Modellbericht als JSON. Für Präsentationen können Sie ein PNG-Bild oder je nach Browser ein Video als WebM oder MP4 erstellen.',
    viewer: 'Der eigenständige HTML-Viewer enthält alle Bauteile, auch ausgeblendete. Sie entscheiden, ob Sie verknüpfte PDF-Dateien und eigene Prüfungen mitgeben.',
    formats: 'Terminpläne importieren und exportieren',
    details: 'Prüfen Sie nach dem Import die Termine und Abhängigkeiten der Vorgänge. Wählen Sie für die Weitergabe ein Format, das Ihr Projektpartner öffnen kann.',
    shared: 'Import und Export',
    cells: 'Sie können auch Zellen aus einem Tabellenblatt einfügen.',
    incoming: 'Terminplan importieren',
    asta: 'PP-Dateien aus Asta Powerproject können Sie als unverschlüsselte SQLite-Datenbank einlesen. Der Import aus Microsoft Project unterstützt MPP14.',
    image: 'Prüfen Sie die in einem PDF oder Bild erkannten Vorgänge. Für HEIC und HEIF ist Browserunterstützung erforderlich.',
    outgoing: 'Terminplan exportieren',
    partner: 'Verwenden Sie Project XML für Asta Powerproject. Drucken Sie das Gantt-Diagramm als PDF oder teilen Sie ein Bild.',
    csv: 'Mit CSV können Sie auch gefilterte oder ausgewählte Zeilen und sichtbare Spalten weitergeben. Auch Listen aus der Plantafel und der Kapazitätsplanung lassen sich als CSV herunterladen.',
    more: 'Dateiformate für Import und Export ansehen'
  }
};

const common = [
  'Microsoft Project (MPP, XML), Primavera P6 (XER, PMXML, XML), GanttProject (GAN)',
  'Excel (XLSX, XLS, XLSB, XLSM, XLTX, XLTM, XML 2003), OpenDocument (ODS, FODS)',
  'CSV, TSV, PSV, TXT, JSON, JSONL, NDJSON',
  'PDF, PNG, JPG, JPEG, WebP'
];

export function planningFormats(route, language) {
  const c = copy[language];
  if (route === '/functies/') {
    return `<section class="section" aria-labelledby="formats-overview"><div class="container"><h2 id="formats-overview"><a href="${gantt}#4d-planning">${c.title}</a></h2><p>${c.preview}</p><a href="${gantt}#import-export">${c.more}</a></div></section>`;
  }
  if (route !== gantt) return '';
  const article = (title, ...lines) => `<article class="seo-article"><h3>${escapeHTML(title)}</h3>${lines.map(line => `<p>${escapeHTML(line)}</p>`).join('')}</article>`;
  const section = (id, title, lead, articles) => `<section class="section" aria-labelledby="${id}"><div class="container"><div class="section-head"><div><h2 id="${id}">${escapeHTML(title)}</h2><p class="lead">${escapeHTML(lead)}</p></div></div><div class="detail-grid">${articles}</div></div></section>`;
  return section('4d-planning', c.title, c.preview, article(c.models, c.input) + article(c.revision, c.example, c.output) + article(c.share, c.reports, c.viewer))
    + section('import-export', c.formats, c.details, article(c.shared, ...common)
      + article(c.incoming, c.asta, c.cells, c.image) + article(c.outgoing, c.partner, c.csv));
}
