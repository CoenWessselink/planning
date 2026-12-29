"""Render legal pages from the same content used for the downloadable documents."""

from html import escape
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / "legal-content.json"


def load_documents():
    if not CONTENT.exists():
        return []
    data = json.loads(CONTENT.read_text(encoding="utf-8"))
    return data.get("documents", [])


def document_path(doc):
    return "/" + doc["slug"].strip("/") + "/"


def document_stem(doc):
    return "CWS_Planning_" + doc["slug"].replace("-", "_") + "_" + doc["version"]


def text(value):
    value = escape(str(value), quote=True)
    def link(match):
        address = match.group(0).rstrip(".,)")
        suffix = match.group(0)[len(address):]
        return '<a href="' + address + '">' + address + '</a>' + suffix
    return re.sub(r"https://[^\s<>]+", link, value)


def render_document(doc):
    stem = document_stem(doc)
    path = document_path(doc)
    sections = []
    contents = []
    for index, section in enumerate(doc.get("sections", []), 1):
        anchor = re.sub(r"[^a-z0-9-]", "-", str(section.get("id", "artikel-" + str(index))).lower()).strip("-")
        contents.append('<li><a href="#' + anchor + '">' + text(section["title"]) + '</a></li>')
        block = '<section id="' + anchor + '"><h2>' + text(section["title"]) + '</h2>'
        block += ''.join('<p>' + text(p) + '</p>' for p in section.get("paragraphs", []))
        if section.get("items"):
            block += '<ul>' + ''.join('<li>' + text(item) + '</li>' for item in section["items"]) + '</ul>'
        if section.get("table"):
            table = section["table"]
            block += '<div class="legal-table-scroll" role="region" aria-label="' + escape(section["title"], quote=True) + '" tabindex="0"><table><thead><tr>'
            block += ''.join('<th scope="col">' + text(c) + '</th>' for c in table.get("headers", []))
            block += '</tr></thead><tbody>' + ''.join('<tr>' + ''.join('<td>' + text(c) + '</td>' for c in row) + '</tr>' for row in table.get("rows", [])) + '</tbody></table></div>'
        block += '</section>'
        sections.append(block)
    intro = doc.get("intro", [])
    if isinstance(intro, str):
        intro = [intro]
    document_links = ''.join('<a' + (' aria-current="page"' if document_path(d) == path else '') + ' href="' + document_path(d) + '">' + text(d["title"]) + '</a>' for d in load_documents())
    archive = '<p class="small"><a href="/assets/website/CWS_Planning_zakelijke_abonnementsafspraken_cws-b2b-2026-12-03.pdf">Eerdere abonnementsafspraken van 3 december 2026 (archief)</a></p>' if doc["id"] == "terms" else ''
    return '<section class="page-hero"><div class="container"><div class="breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>' + text(doc["title"]) + '</span></div><div class="eyebrow">Afspraken en gegevens</div><h1>' + text(doc["title"]) + '</h1><p class="lead">' + text(doc["description"]) + '</p><p class="small">Versie ' + text(doc["version"]) + ' · ' + doc.get('dateLabel','3 december 2026') + '</p></div></section><section class="section"><div class="container article-grid"><article class="prose legal-document">' + ''.join('<p>' + text(p) + '</p>' for p in intro) + '<div class="actions"><a class="button secondary" href="/assets/legal/' + stem + '.pdf" download>Download als PDF</a><a class="text-link" href="/assets/legal/' + stem + '.txt" download>Download als tekst</a></div><details class="legal-contents"><summary>Inhoud van dit document</summary><ol>' + ''.join(contents) + '</ol></details>' + ''.join(sections) + archive + '</article><aside class="article-aside"><h2>Alle afspraken</h2>' + document_links + '<h3>Een vraag stellen</h3><p>CWS Projectmanagement &amp; Engineering<br>Veldovenweg 17<br>7621 GR Borne</p><a href="mailto:info@cws-planning.nl">info@cws-planning.nl</a><a href="tel:+31639443938">+31 6 39443938</a><a href="/contact/">Contactformulier</a></aside></div></section>'


def apply_legal_page(path, title, description, body):
    document = next((d for d in load_documents() if document_path(d) == path), None)
    if document:
        return document["title"] + " | CWS Planning", document["description"], render_document(document)
    return title, description, body


def extra_legal_pages():
    return [{"path": document_path(d), "title": d["title"] + " | CWS Planning", "description": d["description"], "body": render_document(d), "private": True} for d in load_documents() if d["slug"] not in {"voorwaarden", "privacy"}]
