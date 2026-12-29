"""Build matching, versioned legal downloads and the immutable checkout registry.

Run only when the reviewed legal-content.json changes. PDF generation is deliberately
outside the deployment build: reviewed bytes and hashes are committed as release input.
"""

from pathlib import Path
from xml.sax.saxutils import escape
import hashlib
import json
import re
import sys

from reportlab import rl_config
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "website"))
from legal import document_stem, document_path, render_document

DATA = json.loads((ROOT / "website/legal-content.json").read_text(encoding="utf-8"))
OUT = ROOT / "assets/legal"
OUT.mkdir(parents=True, exist_ok=True)
rl_config.invariant = True
FONT_ROOT = Path("/usr/share/fonts/truetype/open-sans")
for name, filename in [("OpenSans", "OpenSans-Regular.ttf"), ("OpenSans-Bold", "OpenSans-Bold.ttf"), ("OpenSans-Italic", "OpenSans-Italic.ttf")]:
    pdfmetrics.registerFont(TTFont(name, str(FONT_ROOT / filename)))
pdfmetrics.registerFontFamily("OpenSans", normal="OpenSans", bold="OpenSans-Bold", italic="OpenSans-Italic", boldItalic="OpenSans-Bold")

NAVY = colors.HexColor("#102338")
BLUE = colors.HexColor("#176B9F")
INK = colors.HexColor("#1D2D3C")
MUTED = colors.HexColor("#536577")
RULE = colors.HexColor("#D7E1E9")
PALE = colors.HexColor("#F2F6F9")
STYLES = {
    "title": ParagraphStyle("legal-title", fontName="OpenSans-Bold", fontSize=24, leading=29, textColor=NAVY, spaceAfter=12),
    "brand": ParagraphStyle("legal-brand", fontName="OpenSans-Bold", fontSize=10.4, leading=15, textColor=BLUE, spaceAfter=10),
    "meta": ParagraphStyle("legal-meta", fontName="OpenSans", fontSize=9, leading=13, textColor=MUTED, spaceAfter=12),
    "h2": ParagraphStyle("legal-h2", fontName="OpenSans-Bold", fontSize=11.4, leading=16, textColor=NAVY, spaceBefore=14, spaceAfter=6, keepWithNext=True),
    "body": ParagraphStyle("legal-body", fontName="OpenSans", fontSize=10, leading=15, textColor=INK, spaceAfter=7, allowWidows=0, allowOrphans=0, splitLongWords=True),
    "item": ParagraphStyle("legal-item", fontName="OpenSans", fontSize=10, leading=15, textColor=INK, spaceAfter=5, leftIndent=11, firstLineIndent=-9, allowWidows=0, allowOrphans=0),
    "toc": ParagraphStyle("legal-toc", fontName="OpenSans", fontSize=9.4, leading=14, textColor=BLUE, spaceAfter=4),
    "th": ParagraphStyle("legal-th", fontName="OpenSans-Bold", fontSize=9.2, leading=13.2, textColor=colors.white),
    "td": ParagraphStyle("legal-td", fontName="OpenSans", fontSize=9.4, leading=13.7, textColor=INK),
}


def canonical_text(doc):
    chunks = [doc["title"], "Versie: " + doc["version"], "Datum: " + doc.get("dateLabel","3 december 2026")]
    intro = doc.get("intro", [])
    chunks.extend([intro] if isinstance(intro, str) else intro)
    for section in doc["sections"]:
        chunks.append(section["title"])
        chunks.extend(section.get("paragraphs", []))
        chunks.extend("- " + p for p in section.get("items", []))
        if section.get("table"):
            table = section["table"]
            chunks.append(" | ".join(table["headers"]))
            chunks.extend(" | ".join(row) for row in table["rows"])
    return "\n\n".join(chunks).strip() + "\n"


def anchor(section, index):
    return re.sub(r"[^a-z0-9-]", "-", str(section.get("id", "artikel-" + str(index))).lower()).strip("-")


def para(value, style="body", markup=False):
    return Paragraph(value if markup else escape(str(value)), STYLES[style])


def render_pdf(doc, filename):
    story = [para("CWS PLANNING", "brand"), para(doc["title"], "title"), para("Versie " + doc["version"] + " | " + doc.get("dateLabel","3 december 2026"), "meta")]
    intro = doc.get("intro", [])
    for p in ([intro] if isinstance(intro, str) else intro):
        story.append(para(p))
    story.append(para('<a name="__document_inhoud"/>Inhoud', "h2", True))
    contents = [para('<link href="#' + anchor(s, i) + '" color="#176B9F">' + escape(s["title"]) + '</link>', "toc", True) for i, s in enumerate(doc["sections"], 1)]
    if len(contents) > 10:
        half = (len(contents) + 1) // 2
        rows = [[contents[i], contents[i + half] if i + half < len(contents) else ""] for i in range(half)]
        toc = Table(rows, colWidths=[86 * mm, 86 * mm], hAlign="LEFT")
        toc.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 9), ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]))
        story.append(toc)
    else:
        story.extend(contents)
    story.append(Spacer(1, 5 * mm))
    for index, section in enumerate(doc["sections"], 1):
        story.append(para('<a name="' + anchor(section, index) + '"/>' + escape(section["title"]), "h2", True))
        story.extend(para(p) for p in section.get("paragraphs", []))
        story.extend(para("- " + p, "item") for p in section.get("items", []))
        if section.get("table"):
            table = section["table"]
            rows = [[para(c, "th") for c in table["headers"]]] + [[para(c, "td") for c in row] for row in table["rows"]]
            widths = [172 * mm / len(table["headers"])] * len(table["headers"])
            grid = Table(rows, colWidths=widths, repeatRows=1, hAlign="LEFT")
            grid.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("BACKGROUND", (0, 0), (-1, 0), NAVY), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [PALE, colors.white]), ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8), ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7), ("LINEBELOW", (0, 0), (-1, -1), .4, RULE)]))
            story.extend([grid, Spacer(1, 5 * mm)])
    def page_footer(canvas, document):
        canvas.saveState()
        width, height = A4
        canvas.setStrokeColor(RULE)
        canvas.line(19 * mm, 17 * mm, width - 19 * mm, 17 * mm)
        canvas.setFillColor(MUTED)
        canvas.setFont("OpenSans", 7.7)
        canvas.drawString(19 * mm, 12 * mm, "CWS Planning | " + doc["version"])
        canvas.drawRightString(width - 19 * mm, 12 * mm, "Pagina " + str(document.page))
        canvas.setFillColor(BLUE)
        canvas.drawCentredString(width / 2, 12 * mm, "Terug naar inhoud")
        canvas.linkRect("", "__document_inhoud", (width / 2 - 22 * mm, 10.5 * mm, width / 2 + 22 * mm, 15.5 * mm), relative=0, thickness=0)
        canvas.restoreState()
    pdf = SimpleDocTemplate(str(filename), pagesize=A4, rightMargin=19 * mm, leftMargin=19 * mm, topMargin=19 * mm, bottomMargin=24 * mm, title=doc["title"], author="CWS Projectmanagement & Engineering", subject=doc["version"], pageCompression=1)
    pdf.build(story, onFirstPage=page_footer, onLaterPages=page_footer)
    normalize = lambda s: re.sub(r"\s+", "", s).replace("\u00ad", "")
    with pdfplumber.open(filename) as parsed:
        extracted = normalize(" ".join(page.crop((0, 0, page.width, page.height - 20 * mm)).extract_text() or "" for page in parsed.pages))
        required = []
        for section in doc["sections"]:
            required.extend(section.get("paragraphs", []))
            required.extend(section.get("items", []))
        missing = [p for p in required if normalize(p) not in extracted]
        # A text extractor interleaves wrapped lines from adjacent table cells.
        # Check cell tokens here; each rendered table is also inspected visually.
        table_tokens = [token for section in doc["sections"] if section.get("table") for row in section["table"]["rows"] for cell in row for token in re.findall(r"\w{3,}", cell)]
        missing.extend(token for token in table_tokens if normalize(token) not in extracted)
        if missing:
            raise RuntimeError("PDF text verification failed: " + json.dumps(missing[:3], ensure_ascii=False))
        return len(parsed.pages)


def build():
    documents, summary = [], []
    for doc in DATA["documents"]:
        assert doc["id"] in {"terms", "processing", "privacy", "exit"}
        assert doc["sections"] and re.fullmatch(r"[a-z0-9-]+", doc["version"])
        stem = document_stem(doc)
        content = canonical_text(doc)
        text_path, pdf_path = OUT / (stem + ".txt"), OUT / (stem + ".pdf")
        if text_path.exists():
            if text_path.read_text(encoding="utf-8") != content:
                raise RuntimeError("New version required for " + stem)
            with pdfplumber.open(pdf_path) as existing:
                pages = len(existing.pages)
        else:
            pages = render_pdf(doc, pdf_path)
            text_path.write_text(content, encoding="utf-8")
        immutable_html = '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>' + escape(doc["title"]) + ' | CWS Planning</title><link rel="stylesheet" href="/assets/website/site.css?v=20261203-legal-seo"></head><body class="content-page"><main id="document-inhoud">' + render_document(doc) + '</main></body></html>'
        if not (OUT / (stem + ".html")).exists():
            (OUT / (stem + ".html")).write_text(immutable_html, encoding="utf-8")
        record = {"id": doc["id"], "title": doc["title"], "version": doc["version"], "url": "/assets/legal/" + stem + ".html", "pageUrl": document_path(doc), "pdfUrl": "/assets/legal/" + stem + ".pdf", "textUrl": "/assets/legal/" + stem + ".txt", "sha256": hashlib.sha256(content.encode("utf-8")).hexdigest(), "pdfSha256": hashlib.sha256(pdf_path.read_bytes()).hexdigest(), "content": content}
        documents.append(record)
        summary.append({"id": doc["id"], "pages": pages, "bytes": pdf_path.stat().st_size, "sha256": record["sha256"], "pdfSha256": record["pdfSha256"]})
    package = {"version": DATA["packageVersion"], "issuedAt": DATA["issuedAt"], "documents": documents, "businessDeclaration": "Ik handel voor mijn bedrijf of beroep en ben bevoegd om dit abonnement namens deze bedrijfsomgeving af te sluiten.", "consentText": "Ik ga akkoord met de algemene voorwaarden, de verwerkersovereenkomst en de afspraken over gegevens en overstappen. Ik heb deze documenten kunnen lezen en opslaan."}
    (ROOT / "functions/api/_legal_documents.js").write_text("// Generated from website/legal-content.json by scripts/build-legal-documents.py.\n// Reviewed document bytes are versioned; do not overwrite a published document version.\nexport const LEGAL_PACKAGE = Object.freeze(" + json.dumps(package, ensure_ascii=False, indent=2) + ");\n", encoding="utf-8")
    (ROOT / "website/legal-manifest.json").write_text(json.dumps({"version": package["version"], "issuedAt": package["issuedAt"], "documents": [{k: v for k, v in d.items() if k != "content"} for d in documents]}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "manifest.json").unlink(missing_ok=True)
    print(json.dumps({"version": package["version"], "documents": summary}, ensure_ascii=False))


if __name__ == "__main__":
    build()
