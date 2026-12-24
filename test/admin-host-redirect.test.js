// De admin staat op admin.4menterprise.nl; aanloopai.nl/admin verwijst daarheen.
import { describe, it, expect } from 'vitest';
import { adminHostRedirect, ADMIN_HOST } from '../src/worker.js';

function probeer(pad, { method = 'GET', headers = {}, host = 'aanloopai.nl' } = {}) {
  const url = new URL(`https://${host}${pad}`);
  return adminHostRedirect(new Request(url, { method, headers }), url);
}

describe('adminHostRedirect', () => {
  it('stuurt een admin-pagina op aanloopai.nl door naar het nieuwe adres, met pad en query', () => {
    const r = probeer('/admin/prospect?id=7');
    expect(r.status).toBe(302);
    expect(r.headers.get('Location')).toBe('https://admin.4menterprise.nl/admin/prospect?id=7');
  });
  it('stuurt /admin zelf ook door', () => {
    expect(probeer('/admin').headers.get('Location')).toBe('https://admin.4menterprise.nl/admin');
  });
  it('laat het verzoek van de proxy van het nieuwe adres door', () => {
    expect(probeer('/admin/', { headers: { 'x-admin-host': ADMIN_HOST } })).toBeNull();
  });
  it('raakt de API, het portaal en andere pagina\'s niet', () => {
    for (const pad of ['/api/admin/me', '/portal/login/', '/', '/administratie-ai', '/contact']) {
      expect(probeer(pad)).toBeNull();
    }
  });
  it('raakt POST en preview-hosts niet', () => {
    expect(probeer('/admin/', { method: 'POST' })).toBeNull();
    expect(probeer('/admin/', { host: 'x-website.aanloopai.workers.dev' })).toBeNull();
  });
});
