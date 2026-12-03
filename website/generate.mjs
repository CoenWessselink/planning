import { readFile, mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(root, "public");
const pages = JSON.parse(await readFile(path.join(root, "pages.json"), "utf8"));
const providerFooter = await readFile(path.join(root, "partials", "provider-footer.html"), "utf8");
function origin(value) {
  if (!value) return "";
  const parsed = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) throw new Error("CWS website origin must use HTTPS.");
  if (parsed.username || parsed.password || parsed.search || parsed.hash || !["", "/"].includes(parsed.pathname)) throw new Error("CWS website origin must contain an origin only.");
  return parsed.origin;
}
const publicOrigin = origin(process.env.CWS_PUBLIC_ORIGIN || "");
const appOrigin = origin(process.env.CWS_APP_ORIGIN || process.env.CWS_APP_URL || "");
const demoOrigin = origin(process.env.CWS_DEMO_URL || "");
const indexable = process.env.CWS_PUBLIC_INDEXING === "true" && Boolean(publicOrigin);
const configuredVideoDate = String(process.env.CWS_VIDEO_UPLOAD_DATE || "").trim();
if (configuredVideoDate && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(configuredVideoDate) || !Number.isFinite(Date.parse(configuredVideoDate)))) throw new Error("CWS_VIDEO_UPLOAD_DATE must be the actual publication timestamp in ISO 8601 format.");
const config = { publicOrigin, appOrigin, demoOrigin, indexing: indexable, videoType: "design", videoDuration: 40 };
const html = value => String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
const safeJSON = value => JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
await rm(out, { recursive:true, force:true });
await mkdir(out, { recursive:true });
for (const page of pages) {
  let content = await readFile(path.join(root, "templates", page.file), "utf8");
  const canonical = publicOrigin ? publicOrigin + page.path : "";
  const meta = [
    '<meta name="robots" content="' + (indexable && !page.private ? "index,follow" : "noindex,follow") + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="nl_NL">',
    '<meta property="og:site_name" content="CWS Planning">',
    '<meta property="og:title" content="' + html(page.title) + '">',
    '<meta property="og:description" content="' + html(page.description) + '">',
    '<meta name="twitter:card" content="summary_large_image">'
  ];
  if (canonical && !page.private) {
    meta.push('<link rel="canonical" href="' + html(canonical) + '">');
    meta.push('<meta property="og:url" content="' + html(canonical) + '">');
    meta.push('<meta property="og:image" content="' + html(publicOrigin + "/assets/website/hero_3d.webp") + '">');
    meta.push('<meta property="og:image:alt" content="CWS Planning: een werkplaats met verbonden digitale planningen">');
    const graph = [{ "@type":"WebSite", "@id":publicOrigin + "/#website", name:"CWS Planning", url:publicOrigin + "/", inLanguage:"nl-NL" }];
    if (page.path !== "/") graph.push({ "@type":"BreadcrumbList", itemListElement:[{ "@type":"ListItem", position:1, name:"Home", item:publicOrigin + "/" },{ "@type":"ListItem", position:2, name:page.title.split(" | ")[0], item:canonical }] });
    if (page.path === "/demo/" && configuredVideoDate) graph.push({ "@type":"VideoObject", name:"CWS Planning ontwerpdemonstratie", description:"Ontwerpdemonstratie met fictieve voorbeeldgegevens. Bedrijfskeuze, projectplanning, taken verschuiven en de gevolgen voor de capaciteit.", thumbnailUrl:publicOrigin + "/assets/website/video-poster.jpg", contentUrl:publicOrigin + "/assets/website/product-demo.mp4", uploadDate:configuredVideoDate, duration:"PT40S", inLanguage:"nl-NL", isFamilyFriendly:true });
    meta.push('<script type="application/ld+json">' + safeJSON({ "@context":"https://schema.org", "@graph":graph }) + "</script>");
  }
  content = content.replace("<!--CWS_META-->", meta.join("\n"));
  content = content.replace("<!--CWS_CONFIG-->", '<script type="application/json" id="cws-public-config">' + safeJSON(config) + "</script>");
  content = content.replaceAll("__CWS_APP_ORIGIN__", html(appOrigin));
  if ((content.match(/<div class="footer-bottom">/g) || []).length !== 1) throw new Error("CWS footer anchor missing or duplicated: " + page.file);
  content = content.replace('<div class="footer-bottom">', providerFooter + '<div class="footer-bottom">');
  content = content.replace(/\/assets\/website\/site\.css\?v=[^"']+/g, "/assets/website/site.css?v=20261203-commercial");
  const target = path.join(out, page.file);
  await mkdir(path.dirname(target), { recursive:true });
  await writeFile(target, content, "utf8");
}
await writeFile(path.join(out, "404.html"), await readFile(path.join(out, "niet-gevonden", "index.html"), "utf8"), "utf8");
// Let crawlers see noindex on public form pages. Private application data is
// protected by authentication, never by robots.txt.
const robots = "User-agent: *\nAllow: /\nDisallow: /api/\n" + (indexable ? "Sitemap: " + publicOrigin + "/sitemap.xml\n" : "");
await writeFile(path.join(out, "robots.txt"), robots, "utf8");
const urls = publicOrigin ? pages.filter(page => !page.private).map(page => "  <url><loc>" + html(publicOrigin + page.path) + "</loc></url>").join("\n") : "";
await writeFile(path.join(out, "sitemap.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "\n</urlset>\n", "utf8");
console.log("CWS marketing build: " + pages.length + " pages; indexing " + (indexable ? "enabled" : "disabled") + "; output " + out);
