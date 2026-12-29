import { readFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeD1, makeKv, SITE_ORIGIN } from './_portal-test-helpers.js';
import { handleTekenen, maakTekenDocument } from '../src/lib/tekenen.js';
import { sha256Hex } from '../src/lib/auth.js';

const BODY = '# Voorbeeld\n\n1.1 Tekst met <script>alert(1)</script>';

function png(w = 40, h = 20) {
  const chunk = (t, d) => {
    const td = Buffer.concat([Buffer.from(t), d]); const out = Buffer.alloc(8 + td.length);
    out.writeUInt32BE(d.length, 0); td.copy(out, 4); out.writeUInt32BE(crc32(td), 4 + td.length); return out;
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  return `data:image/png;base64,${Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64')}`;
}

let env; let token; let id;
const call = (path, { method = 'GET', body, origin = SITE_ORIGIN, cookie } = {}) => {
  const url = new URL(`${SITE_ORIGIN}${path}`);
  return handleTekenen(new Request(url, { method, headers: { Origin: origin, 'CF-Connecting-IP': '203.0.113.9', ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) }), env, url);
};
const goed = async (o = {}) => ({ content_sha256: await sha256Hex(BODY), naam: 'Test Persoon', functie: 'bestuurder', akkoord: true, bevoegd: true, signature_png: png(), ...o });

beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
  const d1 = makeD1();
  d1.raw.exec(readFileSync(new URL('../migrations/0030_teken_documenten.sql', import.meta.url), 'utf8'));
  d1.raw.exec(readFileSync(new URL('../migrations/0031_teken_code.sql', import.meta.url), 'utf8'));
  env = { PORTAL_DB: d1, PORTAL_FILES: makeKv() };
  ({ token, id } = await maakTekenDocument(d1, { title: 'Voorbeeld', bedrijf: 'Test BV', body: BODY }));
});

describe('tekenlink', () => {
  it('toont het document, noindex en geescaped, en verbergt een onbekend token', async () => {
    const r = await call(`/tekenen/${token}`);
    const html = await r.text();
    expect(r.status).toBe(200);
    expect(r.headers.get('X-Robots-Tag')).toContain('noindex');
    expect(r.headers.get('Cache-Control')).toContain('no-store');
    expect(html).toContain('&lt;script&gt;alert(1)');
    expect((await call(`/tekenen/${'a'.repeat(64)}`)).status).toBe(404);
    expect((await call('/tekenen/kort')).status).toBe(404);
  });

  it('PDF is er pas na ondertekening; daarna zonder IP in de klantversie', async () => {
    expect((await call(`/tekenen/${token}/pdf`)).status).toBe(404);
    expect((await call(`/tekenen/${token}`, { method: 'POST', body: await goed() })).status).toBe(200);
    const r = await call(`/tekenen/${token}/pdf`);
    expect(r.status).toBe(200);
    expect(Buffer.from(await r.arrayBuffer()).subarray(0, 4).toString()).toBe('%PDF');
    expect(await (await call(`/tekenen/${token}`)).text()).toContain('is ondertekend');
    const row = env.PORTAL_DB.raw.prepare('SELECT * FROM teken_documenten WHERE id = ?').get(id);
    expect(row.status).toBe('signed'); expect(row.ip).toBe('203.0.113.9'); expect(row.token_hash).not.toBe(token);
  });

  it('weigert dubbel tekenen, vreemde origin, gewijzigde tekst en ontbrekende velden', async () => {
    const post = async (o, x) => (await call(`/tekenen/${token}`, { method: 'POST', body: await goed(o), ...x })).status;
    expect(await post({}, { origin: 'https://kwaad.example' })).toBe(403);
    expect(await post({ content_sha256: 'x' })).toBe(409);
    expect(await post({ bevoegd: false })).toBe(400);
    expect(await post({ functie: '' })).toBe(400);
    expect(await post({ signature_png: 'data:image/png;base64,AAAA' })).toBe(400);
    expect(await post()).toBe(200);
    expect(await post()).toBe(409);
  });

  it('toont de opgeslagen handtekening van AanloopAI vóór het tekenvak', async () => {
    const b64 = png().split(',')[1];
    env.PORTAL_DB.raw.prepare('INSERT INTO portal_assets (key, value_b64, mime, created_at) VALUES (?, ?, ?, ?)').run('handtekening-aanloopai', b64, 'image/png', 1);
    const html = await (await call(`/tekenen/${token}`)).text();
    expect(html).toContain(`src="data:image/png;base64,${b64}"`);
    expect(html.indexOf('Ondertekend namens AanloopAI')).toBeLessThan(html.indexOf('id="cv"'));
  });

  it('vult een vooraf opgegeven functie in, aanpasbaar door de ondertekenaar', async () => {
    env.PORTAL_DB.raw.prepare("UPDATE teken_documenten SET functie = 'Eigenaar'").run();
    expect(await (await call(`/tekenen/${token}`)).text()).toMatch(/id="functie"[^>]*value="Eigenaar"/);
  });

  describe('met toegangscode', () => {
    const zet = async (extra = '') => env.PORTAL_DB.raw.prepare(`UPDATE teken_documenten SET code_hash = ?${extra}`).run(await sha256Hex(`${token}:12345678`));
    const login = (code, x) => call(`/tekenen/${token}/code`, { method: 'POST', body: { code }, ...x });

    it('toont zonder code niets van het document en laat niet tekenen of downloaden', async () => {
      await zet();
      const html = await (await call(`/tekenen/${token}`)).text();
      expect(html).toContain('Toegangscode');
      expect(html).not.toContain('Test BV'); expect(html).not.toContain('1.1 Tekst');
      expect((await call(`/tekenen/${token}`, { method: 'POST', body: await goed() })).status).toBe(401);
      expect((await call(`/tekenen/${token}/pdf`)).status).toBe(404);
      expect((await login('12345678', { origin: 'https://kwaad.example' })).status).toBe(403);
    });

    it('opent met de code, mailt beide partijen vanaf hello@ en sluit de code na tekenen', async () => {
      await zet(", signer_email = 'klant@example.nl'");
      env.BREVO_API_KEY = 'x';
      expect((await login('00000000')).status).toBe(401);
      const ok = await login('1234 5678');
      expect(ok.status).toBe(200);
      const set = ok.headers.get('Set-Cookie');
      expect(set).toMatch(/HttpOnly; Secure; SameSite=Lax/);
      const cookie = set.split(';')[0];
      expect(await (await call(`/tekenen/${token}`, { cookie })).text()).toContain('1.1 Tekst');
      expect((await call(`/tekenen/${token}`, { method: 'POST', body: await goed(), cookie })).status).toBe(200);
      const mails = fetch.mock.calls.filter(([u]) => String(u).includes('brevo')).map(([, o]) => JSON.parse(o.body));
      expect(mails.map((m) => m.to[0].email)).toEqual(['m.dogan@aanloopai.nl', 'klant@example.nl']);
      for (const m of mails) { expect(m.sender.email).toBe('hello@aanloopai.nl'); expect(m.attachment).toHaveLength(1); }
      expect((await call(`/tekenen/${token}/pdf`, { cookie })).status).toBe(200);
      expect((await login('12345678')).status).toBe(409);
      expect((await call(`/tekenen/${token}/pdf`)).status).toBe(404);
      expect(await (await call(`/tekenen/${token}`)).text()).toContain('werkt daarom niet meer');
    });

    it('blokkeert na tien verkeerde codes, ook voor de goede code', async () => {
      await zet();
      for (let i = 0; i < 9; i++) expect((await login('00000000')).status).toBe(401);
      expect((await login('00000000')).status).toBe(423);
      expect((await login('12345678')).status).toBe(423);
    });
  });

  it('verlopen link werkt niet', async () => {
    env.PORTAL_DB.raw.prepare('UPDATE teken_documenten SET expires_at = 1').run();
    expect((await call(`/tekenen/${token}`)).status).toBe(410);
  });
});
