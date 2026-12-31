// Voorbeelden zijn geanonimiseerde varianten van echte inzendingen (nov-dec 2026).
import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from '../src/worker.js';
import { beoordeelInzending } from '../src/lib/spam-guard.js';

const oordeel = (f) => beoordeelInzending(f, 'aanloopai.nl');

describe('spam-guard: beoordeling', () => {
  it.each([
    ['eigen adres als afzender', { name: 'Jan', email: 'hello@aanloopai.nl', message: 'Hallo' }],
    ['auditverkoop', { name: 'A', email: 'a@b.com', message: 'Audit $19: https://x.gumroad.com/l/y Not interested? Reply STOP' }],
    ['domeinverkoop', { name: 'B', email: 'b@c.com', message: 'I am offering it for sale. No problem at all if it is not.' }],
    ['reclame met afmeldtekst', { name: 'C', email: 'c@d.be', message: 'Zie https://demo.example/ voor 12.000 euro. Geen interesse? Laat het weten.' }],
    ['proefaanbod', { name: 'D', email: 'd@e.com', message: 'Worth a look? I can set up a trial. https://e.com' }],
    ['gratis catalogusvermelding', { name: 'F', phone: '+44 1000000000', email: 'f@g.com', message: 'No fee and no commission. Write "yes" to f@g.com. https://g.com If you say no, I will not write again.' }],
    ['link in naam', { name: 'win https://evil.example', email: 'e@f.com', message: 'hoi' }],
    ['script in naam', { name: '<script>x</script>', email: 'e@f.com', message: 'hoi' }],
  ])('verdacht: %s', (_, f) => expect(oordeel(f).spam).toBe(true));

  it.each([
    ['klant noemt eigen site', { name: 'Eva', email: 'eva@bakkerij.nl', message: 'Onze site is https://bakkerij.nl, kunnen jullie die vernieuwen?' }],
    ['klant met site en budget', { name: 'Tom', email: 'tom@x.nl', message: 'Voor www.x.nl hebben we € 5.000 budget.' }],
    ['klant vraagt SEO', { name: 'Lia', email: 'lia@y.nl', message: 'Doen jullie ook backlinks en een SEO audit?' }],
    ['leadpartner', { naam: 'Piet', bedrijf: 'Kozijnen BV', email: 'p@kozijn.nl', bericht: 'Woningontruimingen', sector: 'anders' }],
    ['toerist met link', { name: 'Ann', phone: '+44 7700 900123', email: 'ann@mail.com', message: 'Hi, is this tour available on 5 May for 2 people? https://tripandtick.com/en/balloon-tours' }],
    ['alleen telefoon', { naam: 'Sam', telefoon: '0612345678' }],
    ['kleiner-dan-teken', { name: 'Bo', email: 'bo@z.nl', message: 'Wij zitten < 50 km van Rotterdam' }],
  ])('gewoon: %s', (_, f) => expect(oordeel(f).spam).toBe(false));
});

describe('spam-guard: /api/submit', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function submit(fields) {
    const runs = []; const calls = [];
    vi.stubGlobal('fetch', async (url, init) => {
      calls.push({ url: String(url), body: String(init?.body || '') });
      return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const env = {
      BREVO_API_KEY: 'test', TELEGRAM_BOT_TOKEN: 'test', TELEGRAM_CHAT_ID: '1',
      GOOGLE_TOKENS: { get: async () => null, put: async () => {} },
      PORTAL_DB: { prepare: (sql) => ({ bind: (...args) => ({
        run: async () => { runs.push({ sql, args }); return { meta: {} }; }, first: async () => null, all: async () => ({ results: [] }),
      }) }) },
    };
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.append(k, v);
    const res = await worker.fetch(new Request('https://aanloopai.nl/api/submit', { method: 'POST', body }), env, { waitUntil() {}, passThroughOnException() {} });
    return { json: await res.json(), runs, mails: calls.filter((c) => c.url.includes('/smtp/email')), telegram: calls.filter((c) => c.url.includes('api.telegram.org')) };
  }

  it('verdacht: bewaard, één gemarkeerde mail aan ons, geen Telegram of autoresponder', async () => {
    const r = await submit({ form_type: 'contact', name: 'Alex', email: 'hello@aanloopai.nl', message: 'Reply STOP https://x.example' });
    expect(r.json.success).toBe(true);
    expect(r.runs.some((x) => /INSERT INTO inbound_leads/.test(x.sql))).toBe(true);
    expect(r.runs.some((x) => /SET notitie/.test(x.sql))).toBe(true);
    expect(r.mails).toHaveLength(1);
    expect(r.mails[0].body).toContain('[Mogelijk spam]');
    expect(r.telegram).toHaveLength(0);
  });

  it('gewone aanvraag: Telegram, notificatie en autoresponder blijven werken', async () => {
    const r = await submit({ form_type: 'contact', name: 'Eva', email: 'eva@bakkerij.nl', message: 'Onze site https://bakkerij.nl moet nieuw.' });
    expect(r.json.success).toBe(true);
    expect(r.mails).toHaveLength(2);
    expect(r.mails[0].body).not.toContain('[Mogelijk spam]');
    expect(r.telegram.length).toBeGreaterThan(0);
  });
});
