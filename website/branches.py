"""Branch-specific marketing from one explicit, reviewable content catalog."""
from html import escape
from pathlib import Path
import json

BRANCHES = json.loads((Path(__file__).parent / "branches.json").read_text(encoding="utf-8"))
GROUPS = {"maak": "Productie & montage", "bouw": "Bouw & buitenwerk", "techniek": "Techniek & advies"}
BY_SLUG = {branch["slug"]: branch for branch in BRANCHES}
if len(BY_SLUG) != len(BRANCHES):
    raise ValueError("Branch slugs must be unique")


def photo(branch, *, hero=False):
    source = branch["photo"]
    return '<img src="/assets/website/photos/' + escape(source["file"], quote=True) + '.webp" srcset="/assets/website/photos/' + escape(source["file"], quote=True) + '-800.webp 800w, /assets/website/photos/' + escape(source["file"], quote=True) + '.webp ' + str(source["width"]) + 'w" sizes="' + ('(max-width:760px) calc(100vw - 40px), 580px' if hero else '(max-width:640px) calc(100vw - 40px), (max-width:1000px) 45vw, 390px') + '" width="' + str(source["width"]) + '" height="' + str(source["height"]) + '" ' + ('fetchpriority="high"' if hero else 'loading="lazy"') + ' decoding="async" alt="' + escape(source["alt"], quote=True) + '">'


def branch_cards(icon, *, context="branches", controls=True):
    heading = '<div class="branch-tools" data-branch-tools hidden><div class="branch-search"><label for="' + context + '-search">Zoek uw branche</label><div>' + icon("search") + '<input id="' + context + '-search" type="search" placeholder="Bijvoorbeeld installatie, interieur of infra" data-sector-filter autocomplete="off"></div></div><div class="branch-groups" role="group" aria-label="Filter branches"><button type="button" data-sector-group="all" aria-pressed="true">Alle branches</button>' + ''.join('<button type="button" data-sector-group="' + key + '" aria-pressed="false">' + label + '</button>' for key, label in GROUPS.items()) + '</div><p class="branch-count" data-sector-count role="status">' + str(len(BRANCHES)) + ' branches</p></div>' if controls else ''
    cards = []
    for branch in BRANCHES:
        search = ' '.join([branch["name"], branch["copy"], *branch["keywords"], *branch["phases"]]).lower()
        cards.append('<article class="sector-card branch-card" data-sector-card="' + branch["slug"] + '" data-sector-category="' + branch["group"] + '" data-sector-search="' + escape(search, quote=True) + '"><a class="branch-card-photo" href="/voor-wie/' + branch["slug"] + '/" tabindex="-1" aria-hidden="true">' + photo(branch) + '<span>' + GROUPS[branch["group"]] + '</span></a><div class="branch-card-body"><h3><a href="/voor-wie/' + branch["slug"] + '/">' + escape(branch["name"]) + '</a></h3><p>' + escape(branch["cardCopy"]) + '</p><div class="branch-phase-tags">' + ''.join('<span data-cws-i18n="' + escape(phase, quote=True) + '">' + escape(phase) + '</span>' for phase in branch["phases"][:3]) + '</div><div class="branch-card-actions"><a class="text-link" href="/voor-wie/' + branch["slug"] + '/">Bekijk de toepassing<span class="sr-only"> voor ' + escape(branch["name"].lower()) + '</span></a><a class="branch-demo-link" href="/demo/aanvragen/?sector=' + branch["slug"] + '">Demo aanvragen<span class="sr-only"> voor ' + escape(branch["name"].lower()) + '</span></a></div></div></article>')
    return '<div class="branch-explorer" data-branch-explorer>' + heading + '<div class="sector-grid branch-grid">' + ''.join(cards) + '</div><div class="branch-empty" data-sector-empty hidden><h3>Geen passende branche gevonden.</h3><p>Probeer een andere zoekterm of bekijk alle voorbeelden. U kiest de afdelingen en taken zelf.</p><button class="button secondary" type="button" data-sector-reset>Toon alle branches</button></div><p class="branch-stock-note">Branchefoto’s zijn sfeerbeelden. De projecten in de demo’s zijn fictief.</p></div>'


def branch_overview(page_hero, icon, button, eyebrow):
    body = page_hero("Voor uw branche", "Uw werk. Uw teams.<br><span class='blue'>Een planning die past.</span>", "Van staalbouw en installatietechniek tot interieurbouw en onderhoud: breng projecten, mensen en uren samen. Kies een herkenbaar voorbeeld en probeer uw werkproces in CWS Planning.", "Voor wie")
    body += '<section class="section tight"><div class="container">' + branch_cards(icon) + '</div></section>'
    body += '<section class="section surface"><div class="container split"><div>' + eyebrow("Herkenbaar vanaf het eerste project") + '<h2>Start met uw branche.<br>Maak de planning eigen.</h2><p class="lead">Elk voorbeeld bevat drie fictieve projecten, vier afdelingen en een eigen rondleiding. Probeer een wijziging in de tijdlijn en bekijk de benodigde uren in de capaciteit.</p><div class="actions">' + button("Demo aanvragen", "/demo/aanvragen/", "", "play") + button("Bekijk video · 30 sec", "/demo/#video", "secondary") + '</div></div><div class="branch-fit"><h3>Waar CWS Planning bij past</h3><p>U werkt aan meerdere projecten. Werk gaat van de ene afdeling naar de andere. Mensen en beschikbare uren bepalen wat er tegelijk kan.</p><ul><li>Eigen afdelingen, kleuren en werkweek</li><li>Fasen, taken en afhankelijkheden op één tijdlijn</li><li>Uren en capaciteit samen bespreken</li><li>Wijzigingen per demo apart bewaren en opnieuw beginnen</li></ul></div></div></section>'
    return body


def branch_page(branch, icon, button, eyebrow, faq):
    slug = branch["slug"]
    demo_url = '/demo/aanvragen/?sector=' + slug
    body = '<section class="page-hero branch-hero"><div class="container"><div class="breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>' + escape(branch["name"]) + '</span></div><div class="split"><div>' + eyebrow("CWS Planning · " + branch["name"]) + '<h1>' + branch["headline"] + '</h1><p class="lead">' + escape(branch["copy"]) + '</p><div class="actions">' + button("Probeer deze demo", demo_url, "", "play") + button("Bekijk het werkproces", "#werkproces", "secondary") + '</div><p class="branch-hero-note">Fictieve voorbeeldprojecten · geen betaalgegevens nodig</p></div><figure class="branch-hero-image">' + photo(branch, hero=True) + '<figcaption><span>Fictief demoproject</span><strong translate="no">' + escape(branch["projects"][0]) + '</strong><small>Sfeerbeeld · stockfotografie</small></figcaption></figure></div></div></section>'
    body += '<section class="section" id="werkproces"><div class="container"><div class="section-head"><div>' + eyebrow("Van eerste stap naar oplevering") + '<h2>' + escape(branch["workflowTitle"]) + '</h2></div><p>' + escape(branch["workflowIntro"]) + '</p></div><div class="branch-workflow">'
    for index, (phase, step) in enumerate(zip(branch["phases"], branch["workflow"])):
        body += '<article class="branch-workflow-step"><span class="branch-workflow-icon">' + icon(["folder", "layers", "team", "check"][index]) + '</span><h3 data-cws-i18n="' + escape(phase, quote=True) + '">' + escape(phase) + '</h3><p>' + escape(step) + '</p></article>'
    body += '</div><p class="branch-workflow-note">Voorbeeldindeling uit de demo. U bepaalt zelf de afdelingen, taken, uren en werkweek.</p></div></section>'
    body += '<section class="section surface"><div class="container split"><div>' + eyebrow("Als de planning verandert") + '<h2>' + escape(branch["bottleneckTitle"]) + '</h2><p class="lead">' + escape(branch["bottleneck"]) + '</p></div><div class="branch-practice"><h3>Probeer dit in de demo</h3><ol>' + ''.join('<li>' + ('Open het voorbeeldproject <strong translate="no">' + escape(branch["projects"][1]) + '</strong>.' if index == 0 else escape(item)) + '</li>' for index, item in enumerate(branch["exercise"])) + '</ol><a class="text-link" href="' + demo_url + '">Start met ' + escape(branch["name"].lower()) + '</a></div></div></section>'
    body += '<section class="section"><div class="container"><div class="section-head"><div>' + eyebrow("Direct iets om mee te werken") + '<h2>Drie projecten.<br>Uw werkproces in beeld.</h2></div><p>De demo opent met deze fictieve projecten. Nieuwe voorbeelden en Opnieuw beginnen gebruiken de actuele week. Uw bewaarde wijzigingen blijven behouden wanneer u het voorbeeld opnieuw opent.</p></div><div class="branch-projects">'
    for project, detail in zip(branch["projects"], branch["projectDetails"]):
        body += '<article class="branch-project"><span class="tag">Fictief demoproject</span><h3 translate="no">' + escape(project) + '</h3><p>' + escape(detail) + '</p></article>'
    body += '</div><div class="actions">' + button("Demo voor " + branch["name"].lower(), demo_url, "", "play") + '</div></div></section>'
    body += '<section class="section surface"><div class="container"><div class="section-head"><div>' + eyebrow("De overzichten die hierbij helpen") + '<h2>Van planning naar gesprek.</h2></div><p>' + escape(branch["modulesIntro"]) + '</p></div><div class="branch-modules">'
    for module in branch["modules"]:
        body += '<a class="branch-module" href="' + module["href"] + '"><span class="icon-box">' + icon(module["icon"]) + '</span><div><h3>' + escape(module["name"]) + '</h3><p>' + escape(module["description"]) + '</p><span class="text-link">Bekijk deze functie</span></div></a>'
    body += '</div></div></section><section class="section"><div class="container branch-faq"><div>' + eyebrow("Voor u begint") + '<h2>Vragen uit uw branche.</h2></div>' + faq([(escape(item["question"]), escape(item["answer"])) for item in branch["faq"]]) + '</div></section>'
    body += '<section class="section tight"><div class="container"><div class="cta-band"><div><h2>' + escape(branch["ctaTitle"]) + '</h2><p>' + escape(branch["ctaCopy"]) + '</p></div><div class="actions">' + button("Probeer deze demo", demo_url, "white", "play") + button("Alle branches", "/voor-wie/", "ghost") + '</div></div></div></section>'
    return body


def home_branches(icon, button, eyebrow):
    featured = [BY_SLUG[key] for key in ['installateur', 'machinebouwer', 'interieurbouwer']]
    body = '<section class="section branch-home"><div class="container"><div class="section-head"><div>' + eyebrow("Meer branches. Dezelfde heldere planning.") + '<h2>Herken uw werk.<br><span class="blue">Kies uw voorbeeld.</span></h2></div><p>Bouw, techniek, productie en projectteams: elk met een eigen demo en herkenbare taken. Ontdek hoe uw werk in de planning past.</p></div><div class="branch-home-photos">'
    for branch in featured:
        body += '<a href="/voor-wie/' + branch['slug'] + '/">' + photo(branch) + '<span><strong>' + escape(branch['name']) + '</strong><small>' + escape(branch['cardCopy']) + '</small></span></a>'
    body += '</div><nav class="branch-link-list" aria-label="Branchevoorbeelden">' + ''.join('<a href="/voor-wie/' + branch['slug'] + '/">' + escape(branch['name']) + '</a>' for branch in BRANCHES) + '</nav><div class="actions">' + button("Vind uw branche", "/voor-wie/", "secondary") + '</div></div></section>'
    return body
