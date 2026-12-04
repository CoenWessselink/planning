"""Compile explicit language bindings for authored marketing HTML.

This runs only while generating static website templates. Runtime customer data
is never scanned. Bind direct text nodes by their DOM child index, preserving
nested links, icons and emphasis exactly as authored. Legal document translations use the same explicit bindings. The original
Dutch source and downloads remain authoritative.
"""
from dataclasses import dataclass, field
from html import escape, unescape
from html.parser import HTMLParser
import json
import re

VOID = frozenset({"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"})
SKIP = frozenset({"script", "style", "svg", "math", "code", "pre", "textarea", "noscript"})
LETTERS = re.compile(r"[A-Za-zÀ-ž]")


@dataclass
class Text:
    raw: str


@dataclass
class Raw:
    raw: str


@dataclass
class Element:
    tag: str
    start: str
    attrs: dict
    end: str = ""
    children: list = field(default_factory=list)
    skipped: bool = False
    attributes_skipped: bool = False
    brand: bool = False


class AuthoredHTML(HTMLParser):
    def __init__(self, legal=False):
        super().__init__(convert_charrefs=False)
        self.root = Element("", "", {})
        self.stack = [self.root]
        self.legal = legal

    def handle_starttag(self, tag, attributes):
        self._start(tag, attributes, False)

    def handle_startendtag(self, tag, attributes):
        self._start(tag, attributes, True)

    def _start(self, tag, attributes, closed):
        parent = self.stack[-1]
        attrs = dict(attributes)
        classes = (attrs.get("class") or "").split()
        protected = parent.skipped or attrs.get("translate") == "no" or (self.legal and tag == "main")
        element = Element(tag, self.get_starttag_text(), attrs,
                          skipped=protected or tag in SKIP,
                          attributes_skipped=protected or (tag in SKIP and tag != "textarea"),
                          brand=parent.brand or "brand" in classes)
        parent.children.append(element)
        if tag not in VOID and not closed:
            self.stack.append(element)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        # All generated templates use explicit closing tags. Fail rather than
        # attach bindings to the wrong DOM index when source markup is broken.
        if len(self.stack) <= 1 or self.stack[-1].tag != tag:
            raise ValueError("Unbalanced authored HTML at </" + tag + ">")
        self.stack[-1].end = "</" + tag + ">"
        self.stack.pop()

    def _text(self, raw):
        children = self.stack[-1].children
        # Character references and text callbacks form one browser text node.
        if children and isinstance(children[-1], Text):
            children[-1].raw += raw
        else:
            children.append(Text(raw))

    def handle_data(self, data):
        self._text(data)

    def handle_entityref(self, name):
        self._text("&" + name + ";")

    def handle_charref(self, name):
        self._text("&#" + name + ";")

    def handle_comment(self, data):
        self.stack[-1].children.append(Raw("<!--" + data + "-->"))

    def handle_decl(self, decl):
        self.stack[-1].children.append(Raw("<!" + decl + ">"))

    def handle_pi(self, data):
        self.stack[-1].children.append(Raw("<?" + data + ">"))


def _render(node):
    if isinstance(node, (Text, Raw)):
        return node.raw
    start = node.start
    bindings = {}
    if not node.skipped and not node.brand and not any(key in node.attrs for key in ["data-cws-i18n", "data-cws-i18n-node"]):
        for index, child in enumerate(node.children):
            if isinstance(child, Text):
                source = unescape(child.raw)
                if LETTERS.search(source):
                    bindings[str(index)] = source
    extras = []
    if bindings:
        extras.append('data-cws-i18n-node="' + escape(json.dumps(bindings, ensure_ascii=False, separators=(",", ":")), quote=True) + '"')
    # Textarea values belong to the visitor; their authored hints and labels
    # are interface copy and still need explicit translation bindings.
    if not node.attributes_skipped:
        for attribute in ["title", "placeholder", "aria-label", "alt"]:
            value = node.attrs.get(attribute)
            if value and LETTERS.search(value) and "data-cws-i18n-" + attribute not in node.attrs:
                extras.append('data-cws-i18n-' + attribute + '="' + escape(value, quote=True) + '"')
    if extras and start:
        end = "/>" if start.endswith("/>") else ">"
        start = start[:-len(end)] + " " + " ".join(extras) + end
    return start + "".join(_render(child) for child in node.children) + node.end


def bind_authored_html(source, *, legal=False):
    parser = AuthoredHTML(legal=legal)
    parser.feed(source)
    parser.close()
    if len(parser.stack) != 1:
        raise ValueError("Unclosed authored HTML element: " + parser.stack[-1].tag)
    return _render(parser.root)
