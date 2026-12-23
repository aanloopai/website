import { describe, expect, it } from 'vitest';
import { TEMPLATE_SEED } from '../src/lib/overeenkomst-templates-seed.js';
import { TEMPLATE_SEED_V1_1 } from '../src/lib/overeenkomst-templates-seed-v1-1.js';

describe('sjablonen v1.1 (looptijd en verlenging Beheer & marketing)', () => {
  const bij = (slug) => TEMPLATE_SEED_V1_1.find((t) => t.slug === slug);

  it('staat naast v1.0 en is nieuwer', () => {
    expect(TEMPLATE_SEED_V1_1.map((t) => t.id)).toEqual(['tpl_overeenkomst_1_1', 'tpl_av_1_1']);
    expect(TEMPLATE_SEED_V1_1.every((t) => t.version === '1.1' && t.created_at > 1760000000000)).toBe(true);
    // v1.0 blijft bevroren: getekende overeenkomsten wijzen naar die rijen.
    expect(TEMPLATE_SEED.find((t) => t.slug === 'overeenkomst').body).toContain('Maandelijks opzegbaar');
  });

  it('overeenkomst: drie maanden opzegbaar, daarna twaalf maanden en verlenging, alleen ondertekenen', () => {
    const body = bij('overeenkomst').body;
    expect(body).toContain('## 9. Looptijd en verlenging van Beheer & marketing');
    expect(body).toContain('## 10. Ondertekening');
    expect(body).toContain('De eerste drie maanden na de start kunt u stoppen');
    expect(body).toContain('telkens automatisch met twaalf maanden verlengd');
    expect(body).not.toContain('Maandelijks opzegbaar met een opzegtermijn');
    expect(body).not.toMatch(/☐|KEUZE|OPTIE/);
  });

  it('algemene voorwaarden: Module B met B2 t/m B13 en aangepaste artikelen in het Algemeen deel', () => {
    const body = bij('algemene-voorwaarden').body;
    expect(body).toContain('Versie 1.1');
    for (const nr of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) expect(body).toContain(`### Artikel B${nr} — `);
    expect(body).toContain('16.2 Voor doorlopende diensten gelden de looptijd en de opzegregels van de betreffende module.');
    expect(body).not.toMatch(/KEUZE|OPTIE|\*\*\[/);
  });
});
