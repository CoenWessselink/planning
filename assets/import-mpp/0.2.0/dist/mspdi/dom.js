// The only module that touches `DOMParser`.
//
// The reader parses XML with `globalThis.DOMParser`: browsers provide it on
// `Window`; Node.js and web workers set it from a DOM parser package. The
// constructor argument is read by `@xmldom/xmldom` and ignored by browsers:
// `onError` makes xmldom's errors and warnings fatal, as a browser's parser
// and Rust's roxmltree are, and `normalizeLineEndings` keeps XML 1.0 line
// ends (xmldom's default follows XML 1.1 and turns NEL, LS and PS into LF).
import { malformed } from "../error.js";
/** Thrown, as a plain `Error`, when XML must be parsed and no parser is set. */
export const MISSING_PARSER = "reading MS Project XML needs globalThis.DOMParser, which browsers provide; " +
    "in Node.js or a web worker, set it from a DOM parser package such as " +
    "@xmldom/xmldom: globalThis.DOMParser = DOMParser";
export const ELEMENT = 1;
const TEXT = 3;
const CDATA = 4;
/**
 * xmldom's `error` and `warning` levels are fatal (its `fatalError` throws
 * by itself), except its warning about a literal U+FFFD, which is valid XML.
 */
function onError(level, message) {
    if (level === "warning" && message.startsWith("Unicode replacement character"))
        return;
    throw new Error(message);
}
/** XML 1.0 line ends: CR LF and a lone CR become LF; NEL, LS and PS stay. */
function normalizeLineEndings(text) {
    return text.replace(/\r\n?/g, "\n");
}
/**
 * Parses `text` as XML. A missing parser throws a plain `Error`; a syntax
 * error the parser reports throws `ReadError` `malformed`, with the
 * parser's own text as the message, best effort, and no offset.
 */
export function parse(text) {
    const parser = globalThis.DOMParser;
    if (typeof parser !== "function")
        throw new Error(MISSING_PARSER);
    let document;
    try {
        document = new parser({ onError, normalizeLineEndings }).parseFromString(text, "text/xml");
    }
    catch (error) {
        throw syntaxError(error instanceof Error ? error.message : String(error));
    }
    const report = parserError(document);
    if (report !== undefined)
        throw syntaxError(report);
    return document;
}
function syntaxError(detail) {
    return malformed(`XML syntax error: ${detail.trim().replace(/\s*\n\s*/g, " ")}`);
}
// Where browsers put a syntax error: Chromium and WebKit insert an XHTML
// `parsererror` element, Firefox returns one in its own namespace.
const PARSER_ERROR_NAMESPACES = [
    "http://www.w3.org/1999/xhtml",
    "http://www.mozilla.org/newlayout/xml/parsererror.xml",
];
/** A browser's syntax error report, if the document is one. */
function parserError(document) {
    for (const namespace of PARSER_ERROR_NAMESPACES) {
        const found = document.getElementsByTagNameNS(namespace, "parsererror")[0];
        if (found) {
            // Chromium: a heading, the error in a `div`, then another heading.
            const detail = found.getElementsByTagName("div")[0] ?? found;
            return detail.textContent ?? "";
        }
    }
    return undefined;
}
/** The child elements of `node`, in document order. */
export function elements(node) {
    const result = [];
    for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === ELEMENT)
            result.push(child);
    }
    return result;
}
/** Whether `node` has a child element. */
export function hasElements(node) {
    for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === ELEMENT)
            return true;
    }
    return false;
}
/**
 * The text and CDATA children of `node` joined: a comment or processing
 * instruction splits text into several nodes, and no part is lost.
 * `undefined` when `node` has none.
 */
export function joinedText(node) {
    let text;
    for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === TEXT || child.nodeType === CDATA)
            text = (text ?? "") + child.nodeValue;
    }
    return text;
}
/** Every element of `document` in document order. */
export function allElements(document) {
    return document.getElementsByTagName("*");
}
