// Reactie met trefwoord -> privébericht, voor meerdere Instagram-accounts.
//
// Waarom pollen: Meta stuurt comment-webhooks alleen naar apps met Advanced
// Access (app review + bedrijfsverificatie). Reacties op je eigen posts mag je
// wel zelf ophalen. Eén keer per POLL_MS kijkt de bot dus zelf.
//
// Regels: heel woord als trefwoord, één DM per reactie (via comment_id, eis van
// Meta), eigen reacties overslaan, nooit reageren op reacties van vóór de eerste
// start van een account, en na MAX_TRIES mislukte pogingen stoppen.

import fs from "node:fs/promises";
import path from "node:path";

export const GRAPH_HOST = "https://graph.instagram.com";
export const GRAPH = `${GRAPH_HOST}/v23.0`;
const DAY = 24 * 3600 * 1000;
// Meta staat een privé-antwoord toe tot 7 dagen na de reactie.
export const MAX_AGE_MS = 6.5 * DAY;
export const MAX_TRIES = 3;
const REFRESH_MS = 7 * DAY;
// Ongeldig token (code 190): niet elke ronde opnieuw proberen. Een nieuw token
// komt via een deploy, en die herstart de bot.
export const DEAD_TOKEN_WAIT_MS = 6 * 3600 * 1000;
// Meta's limiet per account: 4800 x impressies per 24 uur. Bij een limietfout
// even wachten in plaats van elke ronde opnieuw tegen de muur lopen.
export const RATE_LIMIT_WAIT_MS = 5 * 60 * 1000;
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80002]);
export const isRateLimit = (e) => RATE_LIMIT_CODES.has(e?.code) || e?.status === 429;
const FULL_SCAN_MS = 3600 * 1000;
const MEDIA_LIMIT = 25;

export function keywordIn(text, keywords) {
  const words = new Set(
    (text || "").toUpperCase().match(/[\p{L}\p{N}]+/gu) || [],
  );
  return keywords.find((k) => words.has(k.toUpperCase())) || null;
}

/** Puur: welke reacties krijgen een DM? */
export function selectComments(comments, { account, state, now }) {
  const keys = Object.keys(account.keywords);
  const out = [];
  for (const c of comments) {
    if (!c?.id) continue;
    const at = Date.parse(c.timestamp || "");
    if (!Number.isFinite(at) || at < state.since || now - at > MAX_AGE_MS) continue;
    const who = c.username || c.from?.username || "";
    if (who.toLowerCase() === account.username.toLowerCase()) continue;
    if (state.done[c.id] || (state.tries[c.id] || 0) >= MAX_TRIES) continue;
    const keyword = keywordIn(c.text, keys);
    if (keyword) out.push({ id: c.id, keyword });
  }
  return out;
}

export class CommentPoller {
  constructor({ accounts, env, statePath, dry = false, fetchFn = fetch, now = Date.now, log = console }) {
    Object.assign(this, { statePath, dry, fetchFn, now, log });
    this.accounts = accounts
      .map((a) => ({ ...a, envToken: (env[a.tokenEnv] || "").trim() }))
      .filter((a) => a.envToken);
    this.skipped = accounts.filter((a) => !(env[a.tokenEnv] || "").trim()).map((a) => a.key);
    this.state = {};
    this.status = {};
    this.busy = false;
  }

  async load() {
    try {
      this.state = JSON.parse(await fs.readFile(this.statePath, "utf8"));
    } catch (e) {
      // Ontbreekt = eerste start. Kapot = niet stil opnieuw beginnen.
      if (e.code !== "ENOENT") throw e;
    }
    for (const a of this.accounts) {
      const s = (this.state[a.key] ||= {});
      s.since ||= this.now();
      s.done ||= {};
      s.tries ||= {};
      s.counts ||= {};
      // Nieuw token in de env wint van het eerder ververste token.
      if (s.envToken !== a.envToken) {
        s.envToken = a.envToken;
        s.token = a.envToken;
        s.refreshedAt = this.now();
      }
      this.status[a.key] = { ok: null, lastPoll: null, sent: 0 };
    }
    await this.save();
  }

  async save() {
    const cutoff = this.now() - 30 * DAY;
    for (const s of Object.values(this.state)) {
      for (const [id, ts] of Object.entries(s.done || {})) {
        if (ts < cutoff) {
          delete s.done[id];
          delete s.tries?.[id];
        }
      }
    }
    await fs.mkdir(path.dirname(this.statePath), { recursive: true });
    const tmp = `${this.statePath}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(this.state), { encoding: "utf8", mode: 0o600 });
    await fs.rename(tmp, this.statePath);
  }

  async call(account, urlPath, { method = "GET", params, body, base = GRAPH } = {}) {
    const url = new URL(`${base}${urlPath}`);
    for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, v);
    const res = await this.fetchFn(url.toString(), {
      method,
      headers: {
        Authorization: `Bearer ${this.state[account.key].token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      const err = new Error(
        `HTTP ${res.status} code ${data.error?.code ?? "?"}: ${String(data.error?.message || "").slice(0, 200)}`,
      );
      err.code = data.error?.code;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async refreshToken(account) {
    const s = this.state[account.key];
    if (this.now() - s.refreshedAt < REFRESH_MS) return;
    try {
      const d = await this.call(account, "/refresh_access_token", {
        base: GRAPH_HOST,
        params: { grant_type: "ig_refresh_token", access_token: s.token },
      });
      if (d.access_token) s.token = d.access_token;
      s.refreshedAt = this.now();
      this.log.log(`[${account.key}] token ververst`);
    } catch (e) {
      // Oude token blijft werken; morgen opnieuw.
      s.refreshedAt = this.now() - REFRESH_MS + DAY;
      this.log.error(`[${account.key}] token verversen mislukt: ${e.message}`);
    }
    await this.save();
  }

  async pollAccount(account) {
    const s = this.state[account.key];
    const st = this.status[account.key];
    await this.refreshToken(account);
    const media = await this.call(account, "/me/media", {
      params: { fields: "id,comments_count", limit: String(MEDIA_LIMIT) },
    });
    const full = this.now() - (s.fullScanAt || 0) >= FULL_SCAN_MS;
    for (const m of media.data || []) {
      const count = m.comments_count || 0;
      if (count === 0 || (!full && s.counts[m.id] === count)) continue;
      const res = await this.call(account, `/${m.id}/comments`, {
        params: { fields: "id,text,timestamp,username", limit: "50" },
      });
      let failed = false;
      for (const hit of selectComments(res.data || [], { account, state: s, now: this.now() })) {
        if (!(await this.answer(account, hit))) failed = true;
      }
      // Mislukt? Telling niet onthouden, dan komt de volgende ronde terug.
      if (failed) delete s.counts[m.id];
      else s.counts[m.id] = count;
    }
    if (full) s.fullScanAt = this.now();
    Object.assign(st, { ok: true, lastPoll: new Date(this.now()).toISOString() });
    delete st.error;
  }

  async answer(account, { id, keyword }) {
    const s = this.state[account.key];
    if (this.dry) {
      this.log.log(`[DRY] [${account.key}] ${keyword} -> DM op reactie ${id}`);
      s.done[id] = this.now();
      return true;
    }
    s.tries[id] = (s.tries[id] || 0) + 1;
    try {
      await this.call(account, "/me/messages", {
        method: "POST",
        body: { recipient: { comment_id: id }, message: { text: account.keywords[keyword] } },
      });
    } catch (e) {
      await this.save();
      this.status[account.key].lastSendError = e.message;
      this.log.error(`[${account.key}] DM mislukt (poging ${s.tries[id]}): ${e.message}`);
      return s.tries[id] >= MAX_TRIES;
    }
    // Eerst vastleggen, zodat een herstart nooit een tweede DM stuurt.
    s.done[id] = this.now();
    this.status[account.key].sent += 1;
    await this.save();
    this.log.log(`[${account.key}] ${keyword} -> DM verstuurd`);
    try {
      await this.call(account, `/${id}/replies`, {
        method: "POST",
        body: { message: account.publicReply },
      });
    } catch (e) {
      this.log.error(`[${account.key}] openbaar antwoord mislukt: ${e.message}`);
    }
    return true;
  }

  async pollAll() {
    if (this.busy) return;
    this.busy = true;
    try {
      for (const a of this.accounts) {
        if ((this.status[a.key].retryAt || 0) > this.now()) continue;
        try {
          await this.pollAccount(a);
        } catch (e) {
          Object.assign(this.status[a.key], { ok: false, error: e.message });
          if (e.code === 190) this.status[a.key].retryAt = this.now() + DEAD_TOKEN_WAIT_MS;
          else if (isRateLimit(e)) this.status[a.key].retryAt = this.now() + RATE_LIMIT_WAIT_MS;
          this.log.error(`[${a.key}] poll mislukt: ${e.message}`);
        }
      }
      await this.save();
    } finally {
      this.busy = false;
    }
  }

  /** Voor /health: geen tokens, geen gebruikersnamen van reageerders. */
  health() {
    return { active: this.status, waitingForToken: this.skipped };
  }
}
