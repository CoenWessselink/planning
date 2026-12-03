"""Maintainable, factual search copy shared by source.py and its templates."""
from html import escape
from pathlib import Path
import json
import re

SEO_CONTENT = json.loads((Path(__file__).parent / "seo-content.json").read_text(encoding="utf-8"))


def apply_seo_page(path, title, description, body):
    entry = SEO_CONTENT.get(path, {})
    title = entry.get("title", title)
    description = entry.get("description", description)
    if "h1" in entry:
        body, count = re.subn(r"<h1(?:\s[^>]*)?>.*?</h1>", "<h1>" + entry["h1"] + "</h1>", body, count=1, flags=re.S)
        if count != 1:
            raise ValueError("Exactly one main heading is required for " + path)
    sections = []
    for section in entry.get("sections", []):
        paragraphs = "".join("<p>" + escape(paragraph) + "</p>" for paragraph in section.get("paragraphs", []))
        items = section.get("items", [])
        if items:
            paragraphs += '<ul class="seo-checklist">' + "".join("<li>" + escape(item) + "</li>" for item in items) + "</ul>"
        links = section.get("links", [])
        if links:
            paragraphs += '<ul class="seo-related-links">' + "".join('<li><a href="' + escape(href, quote=True) + '">' + escape(label) + "</a></li>" for href, label in links) + "</ul>"
        sections.append('<article class="seo-article"><h2>' + escape(section["heading"]) + "</h2>" + paragraphs + "</article>")
    if sections:
        content = '<section class="section seo-section"><div class="container seo-content-grid">' + "".join(sections) + "</div></section>"
        # Place contextual guidance before the final call to action, where one
        # exists. It is rendered in HTML and remains usable without JavaScript.
        marker = '<section class="section tight"><div class="container"><div class="cta-band'
        position = body.rfind(marker)
        body = body[:position] + content + body[position:] if position >= 0 else body + content
    return title, description, body


def breadcrumb_label(path, title):
    return SEO_CONTENT.get(path, {}).get("label", title.split(" | ")[0].removesuffix(" uitgelegd"))
