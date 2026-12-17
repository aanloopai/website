// Website-aanvraag (2026-12-17). Diagnose vóór deze wijziging: 15 inzendingen
// sinds 2026-09-01, nul website-aanvragen — er was geen formulier dat erom vroeg
// en de hoofd-CTA van de homepage stuurde naar de AI-scan. Besluit: "website
// laten maken met AI" is het hoofdaanbod; elke website-pagina en de homepage
// leiden naar één formulier (form_type=website). Wie dit terugdraait, moet deze
// test bewust aanpassen.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../src/worker.js';

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
const BUNDEL = 'src/pages/diensten/ai-website-bundel-mkb-nederland.astro';
const ANKER = '/diensten/ai-website-bundel-mkb-nederland/#aanvraag';

function env() {
  const runs = [];
  return {
    runs,
    GOOGLE_TOKENS: { get: async () => null, put: async () => {} },
    PORTAL_DB: {
      prepare: (sql) => ({
        bind: (...args) => ({
          run: async () => { runs.push({ sql, args }); return { meta: { last_row_id: 1 } }; },
          first: async () => null,
          all: async () => ({ results: [] }),
        }),
      }),
    },
  };
}

async function submit(fields, e = env()) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  const res = await worker.fetch(
    new Request('https://aanloopai.nl/api/submit', { method: 'POST', body, headers: { 'CF-Connecting-IP': '203.0.113.9' } }),
    e,
    { waitUntil() {}, passThroughOnException() {} },
  );
  return { res, json: await res.json(), e };
}

describe('website-aanvraag: formulier', () => {
  const form = read('src/components/WebsiteAanvraag.astro');

  it('post naar /api/submit als form_type=website, met honeypot en de kwalificatievelden', () => {
    expect(form).toContain("fetch('/api/submit'");
    expect(form).toMatch(/name="form_type" value="website"/);
    for (const name of ['botcheck', 'bedrijf', 'naam', 'email', 'doel', 'huidige_website']) {
      expect(form, name).toContain(`name="${name}"`);
    }
  });

  it('staat op beide website-pagina\'s en de bundel draagt het anker #aanvraag', () => {
    for (const p of [BUNDEL, 'src/pages/diensten/website-laten-maken-mkb-nederland-2026.astro']) {
      expect(read(p), p).toMatch(/<WebsiteAanvraag\b/);
    }
    expect(form).toMatch(/id = 'aanvraag'/);
  });
});

describe('website-aanvraag: positionering', () => {
  it('homepage: hoofd-CTA en slot-CTA leiden naar het websiteformulier', () => {
    const home = read('src/pages/index.astro');
    expect(home).toContain(`primaryHref="${ANKER}"`);
    expect(home.split(ANKER).length - 1).toBeGreaterThanOrEqual(2);
    expect(home).not.toMatch(/live in 7 werkdagen/i); // website = 6-8 weken; 7 werkdagen is Emma
  });

  it('bundelpagina richt zich op "website laten maken met AI" in title en H1', () => {
    const src = read(BUNDEL);
    expect(src).toMatch(/title="Website laten maken met AI/);
    expect(src).toMatch(/<h1[^>]*>\s*Website laten maken met AI/);
  });

  it('/start/ en /leads-kopen/ verwijzen naar het websiteformulier', () => {
    expect(read('src/pages/start.astro')).toContain(ANKER);
    expect(read('src/pages/leads-kopen/index.astro')).toContain(ANKER);
  });
});

describe('website-aanvraag: /api/submit', () => {
  const geldig = { form_type: 'website', bedrijf: 'Testbedrijf BV', naam: 'Test Persoon', email: 'test@example.com', doel: 'Meer offerte-aanvragen' };

  it('weigert een aanvraag zonder bedrijf of doel met 400 en slaat niets op', async () => {
    for (const weg of ['bedrijf', 'doel']) {
      const { res, json, e } = await submit({ ...geldig, [weg]: '' });
      expect(res.status, weg).toBe(400);
      expect(json.success).toBe(false);
      expect(e.runs.filter((r) => /inbound_leads/i.test(r.sql))).toHaveLength(0);
    }
  });

  it('slaat een geldige aanvraag op als form_type website', async () => {
    const { res, json, e } = await submit(geldig);
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    const insert = e.runs.find((r) => /insert\s+into\s+inbound_leads/i.test(r.sql));
    expect(insert).toBeTruthy();
    expect(insert.args).toContain('website');
  });

  // 2026-12-17: de bewijspagina's (prijzen, werk, resultaten) leiden ook naar het formulier,
  // en de losse-websitepagina bedient de prijsvraag ("website laten maken kosten", 590/mnd
  // zoekvolume NL, OpenSEO gemeten 2026-12-17) in plaats van met de bundelpagina te concurreren.
  it('prijzen, werk en resultaten leiden naar het aanvraagformulier', () => {
    for (const p of ['src/pages/tarieven.astro', 'src/pages/werk/index.astro', 'src/pages/resultaten.astro']) {
      expect(read(p), p).toContain(`href="${ANKER}"`);
    }
  });

  it('losse-websitepagina beantwoordt de prijsvraag zonder verzonnen bedragen', () => {
    const src = read('src/pages/diensten/website-laten-maken-mkb-nederland-2026.astro');
    expect(src).toMatch(/title="Website laten maken: kosten/);
    expect(src).toContain("question: 'Wat kost een website laten maken?'");
    expect(src).toContain('euro(WEBSITE_BUNDEL.setup)');
  });
});
