// Cijfers uit de GEO Agency Index Nederland (Gold Lemon), editie december 2026,
// methode 1.3.6. Bron: https://geo-index.nl/editie/2026-12/ en het rapport
// /downloads/2026-12-rapport.pdf, licentie CC BY 4.0. De index staat sinds
// deze editie op geo-index.nl; goldlemon.nl/geo-benchmark/ verwijst erheen door.
// Elke maand (publicatie op de 1e) bijwerken; de guard-test controleert dat
// de top-10 en onze eigen rij compleet zijn en dat de bron vermeld wordt.

export interface BenchmarkRij {
  plaats: number;
  bureau: string;
  genoemdPct: number; // aandeel van de 1.300 antwoorden
  index: number;
  techniek: number;
  aanbod: number;
}

export const GEO_BENCHMARK = {
  naam: 'GEO Agency Index Nederland',
  uitgever: 'Gold Lemon',
  editie: 'december 2026',
  methode: '1.3.6',
  meetdatum: '26 tot en met 28 november 2026',
  publicatie: '1 december 2026',
  volgende: '1 januari 2027',
  bronUrl: 'https://geo-index.nl/',
  rapportUrl: 'https://geo-index.nl/downloads/2026-12-rapport.pdf',
  licentie: 'CC BY 4.0',
  vragen: 87,
  engines: 7,
  antwoorden: 1300,
  register: 1931,
  geplaatst: 193,
  weging: { vermeldingen: 50, techniek: 25, aanbod: 25 },
  aanloop: { plaats: 34, genoemdPct: 3.4, genoemdAantal: 44, index: 51.6, techniek: 90.0, aanbod: 87.5 },
  top10: [
    { plaats: 1, bureau: 'Citeerbaar', genoemdPct: 25.3, index: 100.0, techniek: 100.0, aanbod: 100.0 },
    { plaats: 2, bureau: 'Searchlab', genoemdPct: 24.8, index: 99.1, techniek: 96.4, aanbod: 100.0 },
    { plaats: 3, bureau: 'AIGeschikt', genoemdPct: 22.7, index: 95.2, techniek: 93.3, aanbod: 87.5 },
    { plaats: 4, bureau: 'Internet Impact', genoemdPct: 14.5, index: 95.1, techniek: 96.7, aanbod: 87.5 },
    { plaats: 5, bureau: 'BDMNL', genoemdPct: 11.2, index: 75.8, techniek: 95.4, aanbod: 100.0 },
    { plaats: 6, bureau: 'ROXTAR', genoemdPct: 8.5, index: 75.0, techniek: 92.5, aanbod: 100.0 },
    { plaats: 7, bureau: 'SmartRanking', genoemdPct: 12.5, index: 74.5, techniek: 70.3, aanbod: 87.5 },
    { plaats: 8, bureau: 'Estrelle', genoemdPct: 9.8, index: 71.0, techniek: 93.0, aanbod: 100.0 },
    { plaats: 9, bureau: 'Organiq Grow', genoemdPct: 5.7, index: 66.0, techniek: 96.6, aanbod: 100.0 },
    { plaats: 10, bureau: 'OpsCode', genoemdPct: 7.9, index: 65.1, techniek: 96.6, aanbod: 100.0 },
  ] as BenchmarkRij[],
  // Uit de editie: herkomst van de bronnen onder de antwoorden die een bureau noemen.
  bronnen: [
    { soort: 'Websites van bureaus zelf', pct: 76.9 },
    { soort: 'Overige sites (kennisbanken, blogs, bedrijvengidsen buiten de marketing)', pct: 19.4 },
    { soort: 'Gidsen en vergelijkingssites voor bureaus', pct: 1.8 },
    { soort: 'Vakmedia en platforms', pct: 1.9 },
  ],
} as const;
