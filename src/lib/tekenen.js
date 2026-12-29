// Losse tekenlink: /tekenen/<token>. Eén document lezen, met de vinger tekenen en
// daarna de ondertekende PDF downloaden, zonder portaal-login. Het token (32 random
// bytes) is de toegang; D1 bewaart alleen de hash. Tabel: migrations/0030.
//   GET  /tekenen/<token>      leespagina + formulier, of de bedankpagina na tekenen
//   POST /tekenen/<token>      ondertekenen (JSON)
//   GET  /tekenen/<token>/pdf  ondertekende PDF, pas beschikbaar na ondertekening
import { jsonResponse, errorResponse } from './google-auth.js';
import { randomId, randomToken, sha256Hex } from './auth.js';
import { escapeHtml } from './escape.js';
import { renderHtml } from './markdown-lite.js';
import { rateLimit } from './rate-limit.js';
import { notifyTelegram } from './notify.js';
import { sendMail } from './portal-routes.js';
import { decodeSignaturePng, formatAmsterdam } from './overeenkomst-core.js';
import { buildAgreementPdf } from './agreement-pdf.js';

const STAFF_MAIL = 'm.dogan@aanloopai.nl';
const PATH = /^\/tekenen\/([a-f0-9]{64})(\/pdf)?\/?$/;
const MAX_BODY = 500 * 1024;

export const bevoegdLabel = (bedrijf) => `Ik ben bevoegd om ${bedrijf} te vertegenwoordigen en teken deze overeenkomst digitaal. Deze handtekening is rechtsgeldig (eIDAS, art. 3:15a BW).`;
export const AKKOORD_LABEL = 'Ik heb de hele overeenkomst gelezen en ga akkoord, ook met de looptijd en de automatische verlenging.';

const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256Bytes = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const toBuffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

function base64ToBytes(b64) {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const CSS = `*{box-sizing:border-box}body{margin:0;background:#f1f5f9;color:#0f172a;font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:760px;margin:0 auto;padding:20px 16px 56px}.logo{display:block;height:36px;margin:4px 0 16px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:22px 20px;margin-bottom:18px;overflow-wrap:anywhere}
h1{font-size:26px;line-height:1.25;margin:0 0 12px}h2{font-size:19px;line-height:1.35;margin:28px 0 8px}p{margin:0 0 12px}ul{padding-left:22px;margin:0 0 12px}
table{width:100%;border-collapse:collapse;margin:14px 0 18px;font-size:16px}th,td{text-align:left;vertical-align:top;padding:9px 10px;border-bottom:1px solid #e2e8f0}th{background:#f1f5f9}
label.f{display:block;font-weight:600;margin:16px 0 6px}input[type=text]{width:100%;font:inherit;padding:12px;border:1px solid #64748b;border-radius:10px;background:#fff;color:inherit}
h2.top{margin-top:0}.sig{display:block;width:auto;max-width:240px;max-height:110px;margin:0 0 10px}
.row{display:flex;justify-content:space-between;align-items:center;margin-top:16px}.row b{font-weight:600}
canvas{display:block;width:100%;height:190px;border:2px dashed #64748b;border-radius:10px;background:#fff;touch-action:none;margin-top:6px}
.chk{display:flex;gap:12px;margin-top:16px;align-items:flex-start}.chk input{width:24px;height:24px;flex:none;margin:2px 0 0}
.btn{display:block;width:100%;min-height:52px;border:0;border-radius:12px;background:#4338ca;color:#fff;font-family:inherit;font-size:18px;font-weight:600;line-height:1.3;padding:14px 18px;text-align:center;text-decoration:none;cursor:pointer;margin-top:20px}
.btn:disabled{background:#94a3b8;cursor:default}.lnk{background:none;border:0;color:#4338ca;font:inherit;text-decoration:underline;padding:10px 4px;cursor:pointer}
:focus-visible{outline:3px solid #818cf8;outline-offset:2px}.err{color:#b91c1c;font-weight:600;margin:14px 0 0}.mut{color:#475569;font-size:15px}[hidden]{display:none}`;

function page(title, body, { status = 200, script = '' } = {}) {
  const nonce = randomToken().slice(0, 32);
  const html = `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${escapeHtml(title)}</title><style nonce="${nonce}">${CSS}</style></head>
<body><main><img class="logo" src="/brand/logo-horizontal-light.svg" alt="AanloopAI">${body}</main>${script ? `<script nonce="${nonce}">${script}</script>` : ''}</body></html>`;
  return new Response(html, {
    status,
    headers: {
      ...PRIVATE_HEADERS,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; img-src 'self' data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
    },
  });
}

const nietBeschikbaar = (status = 404) => page('Link niet beschikbaar', '<div class="card"><h1>Deze link werkt niet (meer)</h1><p>Vraag AanloopAI om een nieuwe link: m.dogan@aanloopai.nl.</p></div>', { status });

function klaarHtml(doc, token) {
  return `<div class="card"><h1>De overeenkomst is ondertekend</h1><p>Getekend door ${escapeHtml(doc.typed_name)} op ${escapeHtml(formatAmsterdam(doc.signed_at))}.</p>
<a class="btn" href="/tekenen/${token}/pdf">Download de ondertekende overeenkomst</a><p class="mut">Bewaar de PDF in uw eigen administratie.</p></div>`;
}

const CLIENT_JS = `(function(){var $=function(i){return document.getElementById(i)},c=$('cv'),x=c.getContext('2d'),n=0,on=false,w0=0,busy=false;
function size(){var w=c.clientWidth;if(!w||w===w0)return;w0=w;var d=Math.min(window.devicePixelRatio||1,2);c.width=Math.round(w*d);c.height=Math.round(c.clientHeight*d);x.setTransform(d,0,0,d,0,0);x.lineWidth=2.4;x.lineCap=x.lineJoin='round';x.strokeStyle='#0f172a';n=0;gate()}
function pt(e){var r=c.getBoundingClientRect();return[e.clientX-r.left-c.clientLeft,e.clientY-r.top-c.clientTop]}
function gate(){$('go').disabled=busy||!($('naam').value.trim().length>=4&&$('functie').value.trim().length>=2&&n>=12&&$('akkoord').checked&&$('bevoegd').checked)}
c.addEventListener('pointerdown',function(e){on=true;try{c.setPointerCapture(e.pointerId)}catch(_){}var p=pt(e);x.beginPath();x.moveTo(p[0],p[1]);e.preventDefault()});
c.addEventListener('pointermove',function(e){if(!on)return;var p=pt(e);x.lineTo(p[0],p[1]);x.stroke();x.beginPath();x.moveTo(p[0],p[1]);n++;gate();e.preventDefault()});
['pointerup','pointercancel'].forEach(function(t){c.addEventListener(t,function(){on=false;gate()})});
$('wis').addEventListener('click',function(){w0=0;size()});window.addEventListener('resize',size);
['naam','functie','akkoord','bevoegd'].forEach(function(i){$(i).addEventListener('input',gate);$(i).addEventListener('change',gate)});
$('go').addEventListener('click',function(){busy=true;gate();$('go').textContent='Bezig met ondertekenen...';$('fout').hidden=true;
fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content_sha256:$('go').getAttribute('data-sha'),naam:$('naam').value,functie:$('functie').value,akkoord:$('akkoord').checked,bevoegd:$('bevoegd').checked,signature_png:c.toDataURL('image/png')})})
.then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'');window.scrollTo(0,0);location.reload()})})
.catch(function(e){busy=false;$('go').textContent='Overeenkomst ondertekenen';$('fout').textContent=e.message&&!/fetch|JSON|load/i.test(e.message)?e.message:'Ondertekenen is niet gelukt. Controleer uw verbinding en probeer het opnieuw.';$('fout').hidden=false;gate()})});
size()})();`;

// Handtekening van AanloopAI zoals die ook in de PDF komt. Zonder opgeslagen
// afbeelding staat er alleen de naam.
function aanloopHtml(b64) {
  const img = b64 && /^[A-Za-z0-9+/=]+$/.test(b64)
    ? `<img class="sig" src="data:image/png;base64,${b64}" alt="Handtekening van Mustafa Dogan">` : '';
  return `<div class="card"><h2 class="top">Ondertekend namens AanloopAI</h2>${img}<p><b>Mustafa Dogan</b><br>Eigenaar, 4M Enterprise (AanloopAI)</p></div>`;
}

function tekenHtml(doc, aanloopB64) {
  return `<div class="card">${renderHtml(doc.body_markdown)}</div>
${aanloopHtml(aanloopB64)}
<div class="card"><h2 class="top" id="tekenen">Ondertekenen namens ${escapeHtml(doc.bedrijf)}</h2>
<p class="mut">AanloopAI heeft al getekend. Na uw handtekening kunt u de overeenkomst als PDF downloaden.</p>
<label class="f" for="naam">Volledige naam</label><input type="text" id="naam" maxlength="120" autocomplete="name" value="${escapeHtml(doc.signer_name)}">
<label class="f" for="functie">Functie</label><input type="text" id="functie" maxlength="80" autocomplete="organization-title" placeholder="Bijvoorbeeld bestuurder" value="${escapeHtml(doc.functie || '')}">
<div class="row"><b>Handtekening</b><button type="button" class="lnk" id="wis">Wissen</button></div>
<canvas id="cv" role="img" aria-label="Vak om uw handtekening te tekenen"></canvas><p class="mut">Teken met uw vinger in het vak.</p>
<label class="chk"><input type="checkbox" id="akkoord"><span>${escapeHtml(AKKOORD_LABEL)}</span></label>
<label class="chk"><input type="checkbox" id="bevoegd"><span>${escapeHtml(bevoegdLabel(doc.bedrijf))}</span></label>
<p class="err" id="fout" role="alert" hidden></p>
<button type="button" class="btn" id="go" data-sha="${escapeHtml(doc.content_sha256)}" disabled>Overeenkomst ondertekenen</button>
<p class="mut">Als bewijs bewaren wij het tijdstip, het IP-adres en het type apparaat.</p></div>`;
}

async function loadAanloopB64(env) {
  const row = await env.PORTAL_DB.prepare("SELECT value_b64 FROM portal_assets WHERE key = 'handtekening-aanloopai'").first();
  return row?.value_b64 || null;
}
async function loadAanloopSignature(env) {
  const b64 = await loadAanloopB64(env);
  return b64 ? base64ToBytes(b64) : null;
}

async function onderteken(request, env, doc, url) {
  // Alleen vanaf de eigen pagina.
  if (request.headers.get('Origin') !== url.origin) return errorResponse('Ongeldige aanvraag', 403);
  if (doc.status !== 'open') return errorResponse('Deze overeenkomst is al ondertekend.', 409);
  const ip = request.headers.get('CF-Connecting-IP') || null;
  const rl = await rateLimit(env.PORTAL_FILES, `rl:tekenen:${ip || 'onbekend'}`, 20, 3600);
  if (!rl.allowed) return errorResponse('Te veel pogingen. Probeer het over een uur opnieuw.', 429);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return errorResponse('De handtekening is te groot.', 413);
  let b;
  try { b = JSON.parse(raw); } catch { b = null; }
  if (!b || typeof b !== 'object') return errorResponse('Ongeldige aanvraag', 400);
  const naam = str(b.naam, 120);
  const functie = str(b.functie, 80);
  if (naam.length < 4) return errorResponse('Vul uw volledige naam in.', 400);
  if (functie.length < 2) return errorResponse('Vul uw functie in.', 400);
  if (b.akkoord !== true || b.bevoegd !== true) return errorResponse('Vink beide verklaringen aan.', 400);
  // De tekst die op het scherm stond moet de tekst zijn die wordt getekend.
  if (b.content_sha256 !== doc.content_sha256 || await sha256Hex(doc.body_markdown) !== doc.content_sha256) {
    return errorResponse('De tekst is gewijzigd. Laad de pagina opnieuw en lees de overeenkomst nog eens.', 409);
  }
  let png;
  try { png = decodeSignaturePng(b.signature_png); } catch { return errorResponse('De handtekening is niet goed ontvangen. Teken opnieuw.', 400); }

  const signedAt = Date.now();
  const ua = (request.headers.get('User-Agent') || '').slice(0, 300) || null;
  const evidence = await sha256Hex(JSON.stringify({
    id: doc.id, contentSha256: doc.content_sha256, naam, functie, akkoord: AKKOORD_LABEL, bevoegd: bevoegdLabel(doc.bedrijf),
    signedAt, ip, ua, signatureSha256: await sha256Bytes(png),
  }));
  const pdfInput = {
    agreement: { id: doc.id, title: doc.title, signed_at: signedAt, evidence_sha256: evidence },
    customer: { bedrijf: doc.bedrijf },
    documents: [{ title: doc.title, template_version: '1.0', rendered_markdown: doc.body_markdown, content_sha256: doc.content_sha256 }],
    signature: {
      typed_name: `${naam}, ${functie}`, pngBytes: png, signed_at: signedAt, ip, user_agent: ua,
      accepted_all_at: signedAt, acceptance_label: `${AKKOORD_LABEL} ${bevoegdLabel(doc.bedrijf)}`,
    },
    consents: [{ document_title: doc.title, template_version: '1.0', content_sha256: doc.content_sha256, checkbox_at: signedAt }],
    otpVerifiedAt: null,
    aanloopSignaturePngBytes: await loadAanloopSignature(env),
    concept: false,
  };
  const base = `portal:pdf:teken:${doc.id}:${randomToken().slice(0, 16)}`;
  const klantKey = `${base}:klant`;
  const cleanup = () => Promise.allSettled([env.PORTAL_FILES.delete(base), env.PORTAL_FILES.delete(klantKey)]);
  let full;
  try {
    full = await buildAgreementPdf(pdfInput);
    const klant = await buildAgreementPdf({ ...pdfInput, auditTrail: false });
    await env.PORTAL_FILES.put(base, toBuffer(full), { metadata: { mime: 'application/pdf' } });
    await env.PORTAL_FILES.put(klantKey, toBuffer(klant), { metadata: { mime: 'application/pdf' } });
  } catch (err) {
    console.error('[tekenen] PDF mislukt:', err?.message || err);
    await cleanup();
    return errorResponse('Ondertekenen is niet gelukt. Probeer het opnieuw.', 500);
  }
  // status = 'open' maakt dubbel tekenen onmogelijk.
  const res = await env.PORTAL_DB.prepare(`UPDATE teken_documenten SET status = 'signed', signed_at = ?, typed_name = ?, functie = ?,
      ip = ?, user_agent = ?, evidence_sha256 = ?, pdf_key = ?, pdf_klant_key = ?, pdf_sha256 = ?
      WHERE id = ? AND status = 'open' AND content_sha256 = ?`)
    .bind(signedAt, naam, functie, ip, ua, evidence, base, klantKey, await sha256Bytes(full), doc.id, doc.content_sha256).run();
  if (res?.meta?.changes !== 1) {
    await cleanup();
    return errorResponse('Deze overeenkomst is al ondertekend.', 409);
  }
  try {
    await sendMail(env, STAFF_MAIL, 'Mustafa Dogan', `[Tekenlink] Ondertekend: ${doc.bedrijf}`,
      `<p>${escapeHtml(naam)} (${escapeHtml(functie)}) heeft "${escapeHtml(doc.title)}" ondertekend op ${escapeHtml(formatAmsterdam(signedAt))}. De PDF met controlelogboek zit in de bijlage.</p>`,
      [{ name: `overeenkomst-${doc.id}.pdf`, contentBase64: bytesToBase64(full) }]);
  } catch (err) { console.error('[tekenen] mail mislukt:', err?.message || err); }
  await notifyTelegram(env, `Overeenkomst ondertekend: ${doc.bedrijf} (${naam}, ${doc.id})`);
  return jsonResponse({ ok: true });
}

export async function handleTekenen(request, env, url) {
  const m = url.pathname.match(PATH);
  if (!m || !env.PORTAL_DB) return nietBeschikbaar();
  const [, token, pdf] = m;
  const doc = await env.PORTAL_DB.prepare('SELECT * FROM teken_documenten WHERE token_hash = ?').bind(await sha256Hex(token)).first();
  if (!doc || !['open', 'signed'].includes(doc.status)) return nietBeschikbaar();
  if (doc.status === 'open' && doc.expires_at < Date.now()) return nietBeschikbaar(410);

  if (pdf) {
    if (request.method !== 'GET' || doc.status !== 'signed') return nietBeschikbaar();
    const buf = await env.PORTAL_FILES.get(doc.pdf_klant_key, 'arrayBuffer');
    if (!buf) return nietBeschikbaar();
    return new Response(buf, {
      headers: { ...PRIVATE_HEADERS, 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="overeenkomst-${doc.id}.pdf"` },
    });
  }
  if (request.method === 'POST') return onderteken(request, env, doc, url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return errorResponse('Methode niet toegestaan', 405);
  if (doc.status === 'signed') return page('Overeenkomst ondertekend', klaarHtml(doc, token));
  return page('Overeenkomst ondertekenen', tekenHtml(doc, await loadAanloopB64(env)), { script: CLIENT_JS });
}

// Voor scripts en tests: maakt de rij en geeft het token één keer terug.
export async function maakTekenDocument(db, { title, bedrijf, signerName = '', body, dagenGeldig = 30 }) {
  const token = randomToken();
  const id = randomId('tek');
  const now = Date.now();
  await db.prepare('INSERT INTO teken_documenten (id, token_hash, title, bedrijf, signer_name, body_markdown, content_sha256, status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, await sha256Hex(token), title, bedrijf, signerName, body, await sha256Hex(body), 'open', now, now + dagenGeldig * 864e5).run();
  return { id, token };
}
