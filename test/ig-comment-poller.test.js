import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CommentPoller, keywordIn, selectComments, MAX_TRIES, DEAD_TOKEN_WAIT_MS, RATE_LIMIT_WAIT_MS } from '../scripts/ig-comment-poller.mjs';

const T0 = Date.parse('2026-12-24T10:00:00Z');
const MIN = 60_000;
const quiet = { log() {}, error() {} };
const cfg = JSON.parse(await fs.readFile('marketing/instagram/ig-accounts.json', 'utf8'));

let dir, clock, calls, comments, failDm;
const fakeFetch = async (url, opt) => {
  const u = new URL(url);
  calls.push({ path: u.pathname, method: opt.method, auth: opt.headers.Authorization, body: opt.body && JSON.parse(opt.body) });
  const ok = (d) => ({ ok: true, status: 200, json: async () => d });
  if (u.pathname.endsWith('/me/media')) return ok({ data: [{ id: 'm1', comments_count: comments.length }] });
  if (u.pathname.endsWith('/m1/comments')) return ok({ data: comments });
  if (u.pathname.endsWith('/me/messages') && failDm) return { ok: false, status: 400, json: async () => ({ error: { code: 10, message: 'nee' } }) };
  if (u.pathname.endsWith('/refresh_access_token')) return ok({ access_token: 'NIEUW' });
  return ok({ id: 'x' });
};
const make = async (env = { IG_TOKEN_KIB: 'tok' }) => {
  const p = new CommentPoller({ accounts: cfg.accounts, env, statePath: path.join(dir, 's.json'), fetchFn: fakeFetch, now: () => clock, log: quiet });
  await p.load();
  return p;
};
const c = (id, text, extra = {}) => ({ id, text, username: 'klant', timestamp: new Date(clock).toISOString(), ...extra });
const dms = () => calls.filter((x) => x.path.endsWith('/me/messages'));

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ig-'));
  clock = T0; calls = []; comments = []; failDm = false;
});

describe('trefwoord', () => {
  it('heel woord, hoofdletters en leestekens maken niet uit', () => {
    for (const t of ['CHECK', 'check', 'Check!', 'Hoi, check graag 👍']) expect(keywordIn(t, ['CHECK'])).toBe('CHECK');
    for (const t of ['checken', 'offertecheck', '', undefined]) expect(keywordIn(t, ['CHECK'])).toBe(null);
  });
});

describe('selectie', () => {
  it('slaat oude, eigen en al beantwoorde reacties over', () => {
    const account = cfg.accounts.find((a) => a.key === 'kib');
    const state = { since: T0, done: { d: T0 }, tries: { t: MAX_TRIES } };
    const list = [
      c('oud', 'check', { timestamp: '2026-12-01T00:00:00Z' }),
      c('eigen', 'check', { username: 'keukeninbeeld' }),
      c('d', 'check'), c('t', 'check'), c('ja', 'check'),
    ];
    expect(selectComments(list, { account, state, now: T0 }).map((x) => x.id)).toEqual(['ja']);
  });
});

describe('poller', () => {
  it('stuurt één DM via comment_id en één openbaar antwoord, ook na herstart', async () => {
    const p = await make();
    clock += MIN; comments = [c('c1', 'check')];
    await p.pollAll(); await p.pollAll();
    clock += 2 * 3600 * 1000;
    const again = await make();
    await again.pollAll();
    expect(dms()).toHaveLength(1);
    expect(dms()[0].body.recipient).toEqual({ comment_id: 'c1' });
    expect(dms()[0].body.message.text).toContain('keukeninbeeld.nl/offertecheck');
    expect(calls.filter((x) => x.path.endsWith('/c1/replies'))).toHaveLength(1);
  });

  it('stopt na MAX_TRIES en plaatst dan geen openbaar antwoord', async () => {
    const p = await make(); failDm = true;
    clock += MIN; comments = [c('c1', 'check')];
    for (let i = 0; i < 6; i++) await p.pollAll();
    expect(dms()).toHaveLength(MAX_TRIES);
    expect(calls.some((x) => x.path.endsWith('/replies'))).toBe(false);
    expect(p.health().active.kib.lastSendError).toContain('code 10');
  });

  it('account zonder token staat uit; health lekt geen token', async () => {
    const p = await make({ IG_TOKEN_KIB: 'geheim123' });
    await p.pollAll();
    expect(p.health().waitingForToken).toEqual(['alfa', 'aanloop', 'fth']);
    expect(JSON.stringify(p.health())).not.toContain('geheim123');
  });

  it('ververst het token wekelijks; een nieuw env-token wint', async () => {
    const p = await make();
    clock += 8 * 24 * 3600 * 1000;
    await p.pollAll();
    expect(calls.at(-1).auth).toBe('Bearer NIEUW');
    const q = await make({ IG_TOKEN_KIB: 'handmatig' });
    await q.pollAll();
    expect(calls.at(-1).auth).toBe('Bearer handmatig');
  });
});

describe('ongeldig token', () => {
  it('wacht na code 190 en laat andere accounts doorlopen', async () => {
    let tries = 0;
    const f = async (url, opt) => {
      if (opt.headers.Authorization === 'Bearer dood') {
        tries++;
        return { ok: false, status: 401, json: async () => ({ error: { code: 190, message: 'dood' } }) };
      }
      return fakeFetch(url, opt);
    };
    const p = new CommentPoller({ accounts: cfg.accounts, env: { IG_TOKEN_KIB: 'tok', IG_PAGE_ACCESS_TOKEN: 'dood' }, statePath: path.join(dir, 's.json'), fetchFn: f, now: () => clock, log: quiet });
    await p.load();
    await p.pollAll(); await p.pollAll();
    expect(tries).toBe(1);
    expect(p.health().active.kib.ok).toBe(true);
    clock += DEAD_TOKEN_WAIT_MS + 1;
    await p.pollAll();
    expect(tries).toBe(2);
  });
});

describe('limiet van Meta', () => {
  it('wacht na een limietfout en probeert het daarna opnieuw', async () => {
    let tries = 0;
    const f = async (url, opt) => {
      if (new URL(url).pathname.endsWith('/me/media')) {
        tries++;
        return { ok: false, status: 400, json: async () => ({ error: { code: 80002, message: 'limiet' } }) };
      }
      return fakeFetch(url, opt);
    };
    const p = new CommentPoller({ accounts: cfg.accounts, env: { IG_TOKEN_KIB: 'tok' }, statePath: path.join(dir, 's.json'), fetchFn: f, now: () => clock, log: quiet });
    await p.load();
    await p.pollAll(); await p.pollAll(); await p.pollAll();
    expect(tries).toBe(1);
    clock += RATE_LIMIT_WAIT_MS + 1;
    await p.pollAll();
    expect(tries).toBe(2);
  });
});

describe('configuratie', () => {
  it('elk merk linkt naar zijn eigen site en FTH noemt geen hardwaremerk', () => {
    const host = { kib: 'keukeninbeeld.nl', alfa: 'alfareclame.nl', aanloop: 'aanloopai.nl', fth: 'fleettrackholland.nl' };
    for (const a of cfg.accounts) for (const t of Object.values(a.keywords)) {
      expect(t).toContain(host[a.key]);
      expect(t).not.toMatch(/teltonika/i);
      expect(t.length).toBeLessThan(1000);
    }
  });
});
