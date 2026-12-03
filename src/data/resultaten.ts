// Gemeten resultaten van websites die Aanloop AI heeft gebouwd — de bron voor
// /resultaten/, /werk/<site>/ en de bewijs-blokken op de homepage en de bundelpagina.
//
// Regels (guard: test/resultaten.test.js):
//  - Elk cijfer draagt methode + periode + gemeten_op. Geen cijfer zonder bron.
//  - "contactactie" = een klik op bellen, WhatsApp, e-mail, route of een verzonden
//    formulier, gemeten door de eigen cookieloze beacon (src/lib/visibility-core.js).
//    Dat is géén lead; leads tellen we apart (Brevo-afleverstatistiek).
//  - De peildatum is de laatste gemeten dag van het 28-dagenvenster. Verversen =
//    dit bestand bijwerken met de output van de summary-API (win=28), niet schatten.
//  - Eigen bedrijven heten eigen bedrijven.
//  - Sites die we bouwden maar niet met de beacon meten, dragen `geenMeting` (reden).
//    Die staan op /werk/, maar niet in de live meettabel of /api/resultaten.
//    Pasfoto Rotterdam Zuid is per 2026-10-05 uit beheer; op verzoek van de eigenaar
//    (2026-11-01) staat de site weer in het portfolio, zonder cijfers.

// 2026-10-16: beacon-cijfers ververst uit de live /api/resultaten (28 dagen t/m
// 16 oktober). Brevo-leads, KIB-serverstatistiek en benchmark dragen hun eigen datum.
export const RESULTATEN_PEILDATUM = '2026-10-16';

export type Methode = 'beacon' | 'brevo' | 'site-analytics' | 'ai-radar' | 'benchmark' | 'bron';

export interface Cijfer {
  id: string;
  label: string;
  waarde: string;
  toelichting: string;
  methode: Methode;
  periode: string;
  gemeten_op: string; // ISO-datum
}

export interface SiteResultaat {
  key:
    | 'keukeninbeeld' | 'alfa' | 'fth' | 'tripandtick' | 'aanloop' | 'zoekeen' | 'grynnstudio'
    | 'allesinrenovatie' | '4menterprise' | '4mstories' | 'pasfoto' | 'zorgadviesbureau';
  naam: string;
  host: string;
  url: string;
  eigenaar: 'eigen' | 'klant';
  eigenaarLabel: string;
  sector: string;
  /** ISO-datum waarop de /werk/<key>/-pagina voor het eerst is gepubliceerd (eerste commit van de entry in git). Voedt Article.datePublished. */
  gepubliceerd: string;
  live: string; // jaar, ISO-datum of korte status ("livegang gepland") van de huidige site
  samenvatting: string;
  /** Meta-description van /werk/<key>/ — 110–155 tekens (CI check-meta; guard test/resultaten.test.js). */
  metaDescription: string;
  gebouwd: string[];
  ai: string[];
  cijfers: Cijfer[];
  /** Beacon-meting gestart op; alleen gevuld als er nog geen 28-dagenvenster vol is. */
  metingSinds?: string;
  /** Gebouwd, maar niet in de beacon-meting: korte reden. Exclusief met metingSinds. */
  geenMeting?: string;
  screenshot?: string; // pad onder /public
}

const beacon28 = (id: string, label: string, waarde: string, toelichting: string): Cijfer => ({
  id, label, waarde, toelichting, methode: 'beacon', periode: `28 dagen t/m ${RESULTATEN_PEILDATUM}`, gemeten_op: RESULTATEN_PEILDATUM,
});

export const RESULTATEN: SiteResultaat[] = [
  {
    key: 'keukeninbeeld',
    gepubliceerd: '2026-10-16',
    naam: 'Keuken in Beeld',
    host: 'keukeninbeeld.nl',
    url: 'https://keukeninbeeld.nl',
    eigenaar: 'eigen',
    eigenaarLabel: 'Eigen platform (zusterproject van Aanloop AI)',
    sector: 'Keukenplatform voor consumenten',
    live: '2026',
    samenvatting: 'Onafhankelijk keukenplatform met AI-visualisatie, offertecheck en een open keukenprijs-index. Grotendeels gegenereerd uit data: merken, stijlen en regio\'s krijgen elk een eigen pagina.',
    metaDescription: 'Keuken in Beeld: keukenplatform met AI-visualisatie, offertecheck en prijsindex, gebouwd door Aanloop AI. 102 AI-bezoeken en 3,9% lead-ratio in 30 dagen.',
    gebouwd: [
      'Statische site op Cloudflare Pages met Functions en D1',
      'Datagedreven generator: 25 merkpagina\'s, stijlen, kleuren, 57 regio\'s — circa 270 pagina\'s',
      'Keukenprijs-index als open dataset (CC BY 4.0, JSON + embed)',
      'Offertecheck op een taalmodel met strikt JSON-schema, zonder eigen prijsoordeel',
      'Wizard-intake, terugbelverzoek en chatopener "Kim" (stelt zich voor als AI)',
    ],
    ai: [
      'AI-visualisatie van de eigen keuken als instap zonder verplichting',
      'llms.txt, answer-first blokken en datasets die AI-assistenten letterlijk kunnen citeren',
      'Wekelijkse AI-radar: 20 vragen aan Gemini en ChatGPT, bijgestuurd op wat wél geciteerd wordt',
    ],
    cijfers: [
      { id: 'kib-ai-bezoek', label: 'bezoeken via AI-assistenten', waarde: '102', toelichting: 'ChatGPT 95, Perplexity 4, Gemini 2, Copilot 1 — in 30 dagen, uit de eigen serverstatistiek van het platform.', methode: 'site-analytics', periode: '30 dagen t/m 2026-10-09', gemeten_op: '2026-10-09' },
      { id: 'kib-ai-lead', label: 'lead-ratio van AI-bezoek', waarde: '3,9%', toelichting: 'Tegenover 0,8% uit Google-zoekverkeer in dezelfde periode: 4,9× hoger. Lead = ingevulde aanvraag (visualisatie, offertecheck of terugbelverzoek).', methode: 'site-analytics', periode: '30 dagen t/m 2026-10-09', gemeten_op: '2026-10-09' },
      { id: 'kib-paginas', label: 'pagina\'s per ChatGPT-bezoek', waarde: '4,2', toelichting: 'Bezoekers die via ChatGPT binnenkomen, lezen gemiddeld meer dan vier pagina\'s.', methode: 'site-analytics', periode: '30 dagen t/m 2026-10-09', gemeten_op: '2026-10-09' },
      { id: 'kib-radar', label: 'radar-vragen waarin Gemini de site citeert', waarde: '5 van 20', toelichting: 'Wekelijkse meting met vaste vragen over keukenmerken, prijzen en garantie (Gemini, grounded).', methode: 'ai-radar', periode: 'meting van 2026-10-08', gemeten_op: '2026-10-08' },
      beacon28('kib-formulieren', 'verzonden formulieren', '70', 'Visualisatie-, offertecheck- en terugbelformulieren, geteld door de beacon op 974 sessies; 81 sessies kwamen via AI-assistenten.'),
    ],
    screenshot: '/werk/keukeninbeeld.jpg',
  },
  {
    key: 'fth',
    gepubliceerd: '2026-10-16',
    naam: 'FleetTrack Holland',
    host: 'fleettrackholland.nl',
    url: 'https://fleettrackholland.nl',
    eigenaar: 'eigen',
    eigenaarLabel: 'Eigen bedrijf uit dezelfde groep',
    sector: 'GPS-voertuigtracking (B2B SaaS)',
    live: '2025',
    samenvatting: 'Commercieel actieve SaaS: OBD-trackers en accu-trackers met ritregistratie. Website, offerteflow, contractportaal met e-handtekening en een AI-verkoopagent op de site.',
    metaDescription: 'FleetTrack Holland: GPS-tracking SaaS met AI-verkoopagent, gebouwd door Aanloop AI. 14 leads in 30 dagen; AI-bezoek neemt vaker contact op dan Google.',
    gebouwd: [
      'React-site op Cloudflare Pages met prerendering en 301-beheer',
      'Offerte- en aanmeldflow met D1-opslag en Brevo-mailafhandeling',
      'Contract- en e-handtekeningportaal',
      'Aanbod bewust versmald tot OBD en accu (29 oude URL\'s netjes doorgestuurd)',
    ],
    ai: [
      'AI-verkoopagent "Lars" beantwoordt bezoekersvragen en stuurt leads direct door',
      'Woordenboek-, FAQ- en vergelijkingspagina\'s met FAQ-schema voor AI-antwoorden',
      'llms-full.txt en AI-crawler-toegang via headers',
    ],
    cijfers: [
      beacon28('fth-sessies', 'bezoeken (sessies)', '342', 'Cookieloze beacon, bots uitgefilterd; 15 verzonden formulieren.'),
      beacon28('fth-ai-conv', 'AI-bezoek dat een contactactie doet', '37,5%', '3 van de 8 sessies via AI-assistenten klikten op bellen, WhatsApp, mail of een formulier. Google-zoekverkeer: 8,3% (13 van 157). Klein aantal, dus richting telt, niet de decimaal.'),
      { id: 'fth-leads', label: 'echte leads in 30 dagen', waarde: '14', toelichting: 'Afgeleverde lead-notificaties naar de inbox van het bedrijf (Brevo-afleverstatistiek), ongeveer één per twee dagen.', methode: 'brevo', periode: '30 dagen t/m 2026-10-08', gemeten_op: '2026-10-08' },
    ],
    screenshot: '/werk/fth.jpg',
  },
  {
    key: 'alfa',
    gepubliceerd: '2026-10-16',
    naam: 'Alfa Reclame',
    host: 'alfareclame.nl',
    url: 'https://alfareclame.nl',
    eigenaar: 'eigen',
    eigenaarLabel: 'Eigen bedrijf uit dezelfde groep (sinds 2012)',
    sector: 'Reclame, belettering en lichtreclame — Rotterdam',
    live: '2026',
    samenvatting: 'Herbouwde site van een reclamebureau: elke dienst een eigen pagina, één rijk offerteformulier op elke pagina, een prijsindicator en een kennisbank die uit meetdata wordt bijgestuurd.',
    metaDescription: 'Alfa Reclame: site van een Rotterdams reclamebureau met formulier op elke pagina, gebouwd door Aanloop AI. 5 leads en 259 sessies in 28 dagen.',
    gebouwd: [
      'Next.js op Cloudflare Workers, Lighthouse-geoptimaliseerd',
      'Eén lead-formulier met foto-upload op elke pagina, formulier ook in de header',
      'Prijsindicator en dienstpagina\'s per product en per stad',
      'Wekelijkse inhoudsmotor met blocklist tegen kannibalisatie van eigen pagina\'s',
    ],
    ai: [
      'AI-widget op de site beantwoordt vragen en haalt aanvragen op',
      'Feiten-datasets en FAQ-schema zodat AI-assistenten de dienstpagina\'s kunnen citeren',
      'Meetlus: GSC + beacon → maandelijkse bijsturing van de content',
    ],
    cijfers: [
      beacon28('alfa-sessies', 'bezoeken (sessies)', '259', 'Cookieloze beacon, bots uitgefilterd; 7 verzonden formulieren.'),
      beacon28('alfa-ai-aandeel', 'bezoek via AI-assistenten', '21 sessies', '8% van alle sessies kwam via ChatGPT, Perplexity, Gemini of Copilot. Contactactie-ratio AI 9,5% tegenover Google 10% — hier gelijkwaardig.'),
      { id: 'alfa-leads', label: 'echte leads in 30 dagen', waarde: '5', toelichting: 'Afgeleverde lead-notificaties naar de inbox van het bedrijf (Brevo-afleverstatistiek). Lokale dienstverlener; het volume is klein en wordt wekelijks bewaakt.', methode: 'brevo', periode: '30 dagen t/m 2026-10-08', gemeten_op: '2026-10-08' },
    ],
    screenshot: '/werk/alfa.jpg',
  },
  {
    key: 'tripandtick',
    gepubliceerd: '2026-10-16',
    naam: 'Trip and Tick',
    host: 'tripandtick.com',
    url: 'https://tripandtick.com',
    eigenaar: 'klant',
    eigenaarLabel: 'Klant (reisorganisatie)',
    sector: 'Reizen en excursies, internationaal',
    live: '2026',
    samenvatting: 'Meertalige reissite (zeven geïndexeerde talen) met WhatsApp-boeking, cookieloze gedragsmeting en een admin-paneel voor prijzen en analyses.',
    metaDescription: 'Trip and Tick: meertalige reissite met WhatsApp-boeking, gebouwd door Aanloop AI. 20% van het bezoek komt via AI-assistenten en neemt vaker contact op.',
    gebouwd: [
      'Next.js op Cloudflare Workers, zeventien talen waarvan zeven geïndexeerd',
      'WhatsApp-boekingsknop met verkoopattributie en Telegram-notificatie',
      'Cookieloze events + /admin/analyse voor de eigenaar',
      'FAQPage-schema op 22 pagina\'s, "vanaf"-prijzen in alle talen (guard-test)',
    ],
    ai: [
      'AI-gegenereerde productvideo\'s en beeld',
      'Chatbot met herinnering en WhatsApp-overdracht',
      'GEO-radar (8 vragen) als vaste meting',
    ],
    cijfers: [
      beacon28('tt-sessies', 'bezoeken (sessies)', '165', 'Cookieloze beacon, bots uitgefilterd.'),
      beacon28('tt-ai-aandeel', 'bezoek via AI-assistenten', '33 sessies', '20% van alle sessies kwam via een AI-assistent — het hoogste aandeel in ons portfolio, meer dan via Google (14 sessies).'),
      beacon28('tt-ai-conv', 'AI-bezoek dat een contactactie doet', '15,2%', '5 van de 33; tegenover 7,1% uit Google-zoekverkeer: ruim twee keer zo vaak een WhatsApp-, mail- of boekingsklik.'),
    ],
    screenshot: '/werk/tripandtick.jpg',
  },
  {
    key: 'aanloop',
    gepubliceerd: '2026-10-16',
    naam: 'Aanloop AI',
    host: 'aanloopai.nl',
    url: 'https://aanloopai.nl',
    eigenaar: 'eigen',
    eigenaarLabel: 'Onze eigen site',
    sector: 'AI-bureau voor het MKB',
    live: '2026',
    samenvatting: 'Deze site: Astro op Cloudflare Workers, klantenportaal, Mollie-checkout, GEO-cluster met markdown-twins en machineleesbare feiten (facts.json, claims.json, pricing.json).',
    metaDescription: 'Aanloop AI: onze eigen site met GEO-cluster, klantenportaal en machineleesbare feiten. Plaats 34 van 193 in de GEO Agency Index, techniek 90,0 van 100.',
    gebouwd: [
      'Astro + Cloudflare Workers, D1, portaal met magic-link login',
      'GEO-cluster: 28 pagina\'s per regio en sector, elk met een .md-twin',
      'Open onderzoek en datasets met bronvermelding per datapunt',
      'Centrale meting van zes sites in één paneel',
    ],
    ai: [
      'Emma, de AI-receptionist, live te bellen vanaf de homepage',
      'llms.txt + llms-full.txt, facts/claims/pricing als JSON',
      'Maandelijkse externe meting via de GEO Agency Index',
    ],
    cijfers: [
      { id: 'aanloop-geo-index', label: 'plaats in de GEO Agency Index Nederland', waarde: '34 van 193', toelichting: 'Onafhankelijke benchmark van Gold Lemon, editie december 2026 (CC BY 4.0). Techniek 90,0 van 100, transparantie van het aanbod 87,5 van 100; AI noemde ons in 44 van de 1.300 antwoorden.', methode: 'benchmark', periode: 'editie december 2026 (meting 26 tot en met 28 november)', gemeten_op: '2026-12-01' },
      beacon28('aanloop-ai-conv', 'AI-bezoek dat een contactactie doet', '37,5%', '3 van de 8 sessies via AI-assistenten; Google-zoekverkeer 8,3% (5 van 60) op 475 sessies. Klein aantal — richting, geen decimaal.'),
    ],
    screenshot: '/werk/aanloop.jpg',
  },
  {
    key: 'zoekeen',
    gepubliceerd: '2026-10-16',
    naam: 'Zoekeen.nl',
    host: 'zoekeen.nl',
    url: 'https://zoekeen.nl',
    eigenaar: 'eigen',
    eigenaarLabel: 'Eigen platform',
    sector: 'Zoekplatform voor keukenzaken per stad',
    live: '2026-09-24',
    samenvatting: 'Vindt keukenzaken per stad en koppelt zoekers aan de keukenprijs-index. Zoekfunctie en herontwerp live sinds 14 oktober 2026; de meting loopt sinds 9 oktober.',
    metaDescription: 'Zoekeen.nl: zoekplatform voor keukenzaken per stad met kort antwoord en prijsindex-koppeling, gebouwd door Aanloop AI. Meting gestart op 9 oktober 2026.',
    gebouwd: [
      'Astro op Cloudflare Pages, stadspagina\'s met FAQ-schema',
      'Zoekfunctie en herontwerp (conversiefunnel wordt gemeten vanaf 28 oktober)',
      'IndexNow-ping na elke deploy, robots met 14 AI-crawlergroepen',
    ],
    ai: [
      'Kort antwoord per stad met bronlink naar de keukenprijs-index',
      'llms.txt en Content-Signal headers voor AI-crawlers',
    ],
    cijfers: [],
    metingSinds: '2026-10-09',
    screenshot: '/werk/zoekeen.jpg',
  },
  {
    key: 'grynnstudio',
    gepubliceerd: '2026-10-16',
    naam: 'Grynn Studio',
    host: 'grynnstudio.nl',
    url: 'https://grynnstudio.nl',
    eigenaar: 'klant',
    eigenaarLabel: 'Klant (keukenstudio, Wateringen)',
    sector: 'Keukens en interieur',
    live: '2026-10-14',
    samenvatting: 'Nieuwe site voor een keukenstudio: lichte stijl, vier categorieën en vijf materialen, projectenpagina en een lead-engine. Live sinds 14 oktober 2026; de meting start zodra de eerste 28 dagen vol zijn.',
    metaDescription: 'Grynn Studio: site voor een keukenstudio in Wateringen met lead-engine en GEO-basis, gebouwd door Aanloop AI. Live sinds 14 oktober 2026, meting loopt.',
    gebouwd: [
      'Statische site met categorie-, materiaal- en projectpagina\'s',
      'Lead-engine met wekelijkse Telegram-samenvatting voor de eigenaar',
      'Keukenbladen-vergelijkingstabel en FAQ-schema',
    ],
    ai: [
      'GEO-basis vanaf dag 1: llms.txt, FAQ, feitencontrole in de build',
      'Meting van AI-verkeer en formulieren via dezelfde beacon als de andere sites',
    ],
    cijfers: [],
    metingSinds: '2026-10-15',
    screenshot: '/werk/grynnstudio.jpg',
  },
  {
    key: 'allesinrenovatie',
    gepubliceerd: '2026-11-01',
    naam: 'Alles in Renovatie',
    host: 'allesinrenovatie.nl',
    url: 'https://allesinrenovatie.nl',
    eigenaar: 'eigen',
    eigenaarLabel: 'Eigen bedrijf uit dezelfde groep',
    sector: 'Renovatie en verbouwing — Rotterdam en omgeving',
    live: 'livegang gepland',
    samenvatting: 'Nieuwe site voor een renovatiebedrijf op dezelfde motor als Keuken in Beeld: dienst-, kosten- en stadspagina\'s uit data, een aanvraagwizard en een eigen beheerpaneel. De site staat klaar; op het domein draait nog de vorige site tot de overstap.',
    metaDescription: 'Alles in Renovatie: renovatiesite met aanvraagwizard, kosten- en stadspagina\'s uit data, gebouwd door Aanloop AI op de motor van Keuken in Beeld.',
    gebouwd: [
      'Statische site op Cloudflare Pages met Functions en D1, gegenereerd uit paginadata',
      'Dienst-, kosten- en stadspagina\'s (Rotterdam, Schiedam, Vlaardingen, Capelle, Barendrecht, Spijkenisse)',
      'Aanvraagwizard met huurder-check, spamfilter en eigen beheerpaneel',
      '301-plan voor de oude WordPress-URL\'s, zodat bestaande vindbaarheid meegaat',
    ],
    ai: [
      'llms.txt, FAQ-schema en answer-first pagina\'s voor AI-assistenten',
      'Robots en Content-Signal headers die AI-crawlers expliciet toelaten',
      'Content wordt bijgestuurd door onze AI-contentmotor, met drift-controle in de build',
    ],
    cijfers: [],
    geenMeting: 'De nieuwe site is nog niet live; de meting start bij de overstap van het domein.',
    screenshot: '/werk/allesinrenovatie.jpg',
  },
  {
    key: '4menterprise',
    gepubliceerd: '2026-11-01',
    naam: '4M Enterprise',
    host: '4menterprise.nl',
    url: 'https://4menterprise.nl',
    eigenaar: 'eigen',
    eigenaarLabel: 'Moederbedrijf van de groep',
    sector: 'Ondernemersgroep — Rotterdam',
    live: '2026-10-14',
    samenvatting: 'Holdingsite van de Rotterdamse ondernemersgroep achter Alfa Reclame, Aanloop AI, FleetTrack Holland, Keuken in Beeld, Alles in Renovatie, Zoekeen en Trip and Tick: zes divisies, één aanspreekpunt.',
    metaDescription: '4M Enterprise: holdingsite van een Rotterdamse ondernemersgroep met zes divisies en zeven bedrijven, gebouwd door Aanloop AI met feitencheck in de build.',
    gebouwd: [
      'Next.js static export met Tailwind op Cloudflare Pages',
      'Eén bron voor alle groepsbedrijven; de build faalt als een bedrijf van de homepage of footer verdwijnt',
      'Organisatieschema met subOrganization per groepsbedrijf',
    ],
    ai: [
      'llms.txt met de structuur van de groep voor AI-assistenten',
      'Feiten per bedrijf gecontroleerd tegen de eigen live site, geen losse cijfers',
    ],
    cijfers: [],
    geenMeting: 'Holdingsite zonder aanvraagfunnel; contact loopt via de sites van de groepsbedrijven.',
    screenshot: '/werk/4menterprise.jpg',
  },
  {
    key: '4mstories',
    gepubliceerd: '2026-12-03',
    naam: '4M Stories',
    host: '4mstories.com',
    url: 'https://www.4mstories.com/',
    eigenaar: 'eigen',
    eigenaarLabel: 'Eigen platform uit dezelfde groep',
    sector: 'Catalogus van AI-dramaseries (internationaal)',
    live: '2026-11-27',
    samenvatting: 'Gratis catalogus van korte AI-dramaseries en AI-films in zeven talen. Ruim 5.000 titels van makers die zelf aangeven dat hun werk met AI is gemaakt; elke video speelt in de officiële speler van de maker, met naamsvermelding en link naar het kanaal.',
    metaDescription: '4M Stories: gratis catalogus van AI-dramaseries in zeven talen, gebouwd door Aanloop AI. Ruim 5.000 titels, elk met eigen pagina, hreflang en sitemap.',
    gebouwd: [
      'Server-side gerenderde site als Worker op Cloudflare Pages, zonder database voor de catalogus',
      'Zeven taalversies (EN, ES, PT, FR, DE, ID, TR) met wederzijdse hreflang, x-default en een canonical per pagina',
      'Leesbare adressen per titel; elk oud adres stuurt met één 301 door via een vaste, alleen-aanvullen omleidingstabel',
      'Overzichtspagina\'s per genre en thema, en sitemaps per taal met de best bekeken titels eerst',
      'Afspeelbaarheid gecontroleerd via de officiële YouTube Data API: wat niet meer afspeelbaar is, gaat uit de catalogus',
    ],
    ai: [
      'Titels vertaald naar zes talen met een taalmodel, opgeslagen in een vaste cache zodat een vertaling niet verschuift',
      'Meta-descriptions uitsluitend uit catalogusfeiten (maker, speelduur, genre, thema): geen verzonnen plotsamenvattingen',
      'Opname alleen als de maker zelf verklaart dat het werk met AI is gemaakt',
    ],
    cijfers: [],
    geenMeting: 'Catalogus zonder aanvraagfunnel: er is geen formulier of contactactie om te tellen. Bereik volgt uit Search Console, niet uit de beacon.',
  },
  {
    key: 'pasfoto',
    gepubliceerd: '2026-11-01',
    naam: 'Pasfoto Rotterdam Zuid',
    host: 'pasfotorotterdamzuid.nl',
    url: 'https://www.pasfotorotterdamzuid.nl',
    eigenaar: 'klant',
    eigenaarLabel: 'Klant (fotostudio, Rotterdam-Zuid)',
    sector: 'Pasfoto\'s en fotoservice',
    live: '2026',
    samenvatting: 'Site met online afspraken, foto-upload en betaling voor een fotostudio: biometrische pasfoto\'s voor paspoort, rijbewijs en ID. Gebouwd door Aanloop AI en tot oktober 2026 door ons beheerd.',
    metaDescription: 'Pasfoto Rotterdam Zuid: site met online afspraken, foto-upload en betaling voor een fotostudio, gebouwd door Aanloop AI voor biometrische pasfoto\'s.',
    gebouwd: [
      'Next.js op Vercel met database, online afspraken en tijdslot-capaciteit',
      'Betaling via myPOS met handtekeningcontrole op de betaalnotificatie',
      'Foto-upload met automatische oriëntatiecorrectie en productcatalogus',
      'Snelheidsronde: layout-verschuiving van 0,41 naar 0,01 en productpagina\'s van seconden naar milliseconden',
    ],
    ai: [
      'Automatische achtergrondverwijdering bij geüploade foto\'s',
    ],
    cijfers: [],
    geenMeting: 'Beheer is per oktober 2026 overgedragen; we publiceren voor deze site geen meetcijfers.',
    screenshot: '/werk/pasfoto.jpg',
  },
  {
    key: 'zorgadviesbureau',
    gepubliceerd: '2026-11-01',
    naam: 'Zorg Advies Bureau',
    host: 'zorgadviesbureau.com',
    url: 'https://zorgadviesbureau.com',
    eigenaar: 'klant',
    eigenaarLabel: 'Klant (thuiszorgaanbieder, Rotterdam)',
    sector: 'Thuiszorg en begeleiding',
    live: '2026',
    samenvatting: 'Site voor een Rotterdamse thuiszorgaanbieder: persoonlijke verzorging, wijkverpleging, dagbesteding en huishoudelijke hulp, met uitleg over PGB, VPT en MPT en de verplichte regelingen openbaar op de site.',
    metaDescription: 'Zorg Advies Bureau: site voor een Rotterdamse thuiszorgaanbieder met zorgvormen, werkgebied en Wkkgz-regelingen, gebouwd door Aanloop AI.',
    gebouwd: [
      'Snelle statische site: diensten, zorgvormen, werkgebied, over ons en contact',
      'Uitleg over PGB, VPT en MPT in begrijpelijke taal',
      'Klachtenregeling (Wkkgz), privacybeleid en kwaliteitskeurmerk zichtbaar op de site',
    ],
    ai: [
      'Site en teksten opgesteld met AI-ondersteuning, op basis van de eigen documenten van de zorgaanbieder',
    ],
    cijfers: [],
    geenMeting: 'Klantsite zonder onze beacon; we publiceren hier geen meetcijfers.',
    screenshot: '/werk/zorgadviesbureau.jpg',
  },
];

// Portfolio-brede kernpunten voor homepage en bundelpagina. Elk punt wijst naar
// de cijfers hierboven (ids) zodat de guard-test de herkomst kan controleren.
export interface Kernpunt { id: string; waarde: string; label: string; toelichting: string; bron: string[] }

export const KERNPUNTEN: Kernpunt[] = [
  {
    id: 'kern-ai-beter',
    waarde: '4 van de 5',
    label: 'gemeten sites waar AI-bezoek vaker contact opneemt dan Google-bezoek',
    toelichting: 'FleetTrack Holland, Trip and Tick, Aanloop AI en Keuken in Beeld; bij Alfa Reclame gelijkwaardig.',
    bron: ['fth-ai-conv', 'tt-ai-conv', 'aanloop-ai-conv', 'kib-ai-lead', 'alfa-ai-aandeel'],
  },
  {
    id: 'kern-kib-lead',
    waarde: '4,9×',
    label: 'hogere lead-ratio uit AI-bezoek dan uit Google op keukeninbeeld.nl',
    toelichting: '3,9% tegenover 0,8%, 30 dagen.',
    bron: ['kib-ai-lead'],
  },
  {
    id: 'kern-leads',
    waarde: '19',
    label: 'echte leads in 30 dagen op twee eigen bedrijfssites',
    toelichting: 'FleetTrack Holland 14, Alfa Reclame 5 — geteld in de afleverstatistiek, niet geschat.',
    bron: ['fth-leads', 'alfa-leads'],
  },
  {
    id: 'kern-techniek',
    waarde: '90,0',
    label: 'van 100 op techniek in de GEO Agency Index (193 bureaus)',
    toelichting: 'Transparantie van het aanbod: 87,5 van 100. Editie december 2026.',
    bron: ['aanloop-geo-index'],
  },
];

export const alleCijfers = (): Cijfer[] => RESULTATEN.flatMap((s) => s.cijfers);
/** Sites in de beacon-meting (live tabel, /api/resultaten). */
export const gemetenSites = (): SiteResultaat[] => RESULTATEN.filter((s) => !s.geenMeting);
export const siteByKey = (key: string): SiteResultaat | undefined => RESULTATEN.find((s) => s.key === key);
