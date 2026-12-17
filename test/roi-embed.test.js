// De inbedbare ROI-calculator is een verdiende-link-kanaal: andere sites zetten
// hem in een iframe, met een bronlink terug. Dat werkt alleen als (1) framing
// uitsluitend voor /embed/* open staat, (2) de inbedversie geen gegevens
// verzamelt en (3) de formule gelijk blijft aan /ai-roi-calculator/.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');
const embed = read('src/pages/embed/roi-calculator.astro');
const main = read('src/pages/ai-roi-calculator.astro');
const worker = read('src/worker.js');

describe('inbedbare ROI-calculator', () => {
  it('framing staat alleen open voor /embed/', () => {
    expect(worker).toContain("const EMBED_PREFIX = '/embed/';");
    expect(worker).toMatch(/if \(pathname\.startsWith\(EMBED_PREFIX\)\) \{\s*headers\.delete\('x-frame-options'\);/);
    expect(worker).toContain("'x-frame-options': 'DENY'");
    expect(read('public/_headers')).not.toMatch(/^\/embed/m);
  });

  it('inbedversie verzamelt niets en linkt terug naar de bron', () => {
    expect(embed).not.toMatch(/<form|fetch\(|gtag|dataLayer|generate_lead|type="email"/);
    expect(embed).toContain('<meta name="robots" content="noindex, follow" />');
    expect(embed).toContain('href="https://aanloopai.nl/ai-roi-calculator/" target="_blank" rel="noopener"');
    expect(embed).not.toMatch(/rel="[^"]*nofollow/);
    expect(embed).toContain('Rekenvoorbeeld, geen meting');
  });

  it('zelfde standaardaannames als de hoofdcalculator', () => {
    expect(embed).toContain('WORK_DAYS = 250, RECOVERY = 0.5, CONVERSION = 0.1, TIME_SAVING = 0.25, WEEKS = 52');
    expect(main).toContain('const workDaysPerYear = 250;');
    expect(main).toContain("readPct('assume-recovery', 0.5)");
    expect(main).toContain("readPct('assume-conversion', 0.1)");
    expect(main).toContain("readPct('assume-time', 0.25)");
    expect(main).toContain('manualHours * 52 * aiTimeSaving * hourlyRate');
  });

  it('inbedversie staat niet in de sitemap (noindex)', () => {
    // De sitemap-bouwer moet de eigen robots-meta van een pagina zonder
    // BaseLayout herkennen; zonder die regel kwam /embed/ in de sitemap (#316).
    const src = read('scripts/build-sitemap.cjs');
    const body = src.slice(src.indexOf('function isNoindex'), src.indexOf('function isNoindex') + 400);
    const metaRule = body.match(/\|\| (\/<meta name="robots".*?\/i)\.test\(content\)/);
    expect(metaRule).not.toBeNull();
    const re = new RegExp(metaRule[1].slice(1, metaRule[1].lastIndexOf('/')), 'i');
    expect(re.test(embed)).toBe(true);
  });

  it('hoofdpagina biedt de inbedcode aan', () => {
    expect(main).toContain('data-embed-code');
    expect(main).toContain('src="https://aanloopai.nl/embed/roi-calculator/"');
  });
});
