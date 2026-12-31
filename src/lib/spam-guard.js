// Inhoudsfilter voor /api/submit. Honeypot en IP-limiet vangen domme bots; de
// inzendingen van nov-dec 2026 kwamen van AI-agents die het formulier netjes
// invullen, één keer per site. Die herken je alleen aan de inhoud.
//
// Een treffer wordt NOOIT weggegooid: de lead blijft in D1 en komt per mail
// binnen met "[Mogelijk spam]". Alleen Telegram, autoresponder, CRM en
// lead-telling worden overgeslagen. Eén link in een bericht is nooit genoeg.

export const SPAM_DREMPEL = 4;

const LINK = /(?:https?:\/\/|\bwww\.)[^\s<>"']+/gi;
const MARKUP = /<\s*\/?\s*[a-z!][^>]*>|javascript:|\[url[=\]]/i;
const VERKORTER = /\b(?:bit\.ly|tinyurl\.com|t\.me|telegra\.ph|cutt\.ly|rebrand\.ly|gumroad\.com|is\.gd|shorturl\.at)\b/i;
const AFMELDTAAL = /\b(?:reply|antwoord|reageer)\b.{0,12}\bstop\b|\bnot interested\?|\bgeen interesse\?|\bunsubscribe\b|dit bericht is reclame|no problem (?:at all )?if (?:it is )?not|\bwill not (?:write|contact|email|message)(?: you)? again\b|\b(?:write|reply|answer) ["“']?yes["”']? to\b/i;
const VERKOOP = /\b(?:offering (?:it|this) for sale|domain name (?:only|for sale)|guest post|backlinks?|link insertion|seo (?:audit|services)|cost comparison|set up a trial|worth a look|audit \$\d+|casino|crypto investment|forex|no fees? and no commission|(?:add|list|put) (?:you|your (?:site|website|business|company)) (?:in|on|to) (?:our|my|a|the) (?:catalog(?:ue)?|directory|platform|marketplace)|(?:through|via) your contact form)\b/i;
// Zeven of meer gelijke cijfers achter elkaar: 1000000000, 0600000000.
const NEPNUMMER = /(\d)\1{6,}/;
const PRIJS = /(?:[$€£]\s?\d|\b\d[\d.,]*\s?(?:euro|usd|eur)\b)/i;

const tekst = (v) => (v == null ? '' : String(v));

/**
 * @param {Record<string, unknown>} fields formuliervelden
 * @param {string} eigenDomein bijv. 'aanloopai.nl'
 * @returns {{ spam: boolean, score: number, redenen: string[] }}
 */
export function beoordeelInzending(fields, eigenDomein) {
  const kort = [fields.name, fields.naam, fields.voornaam, fields.achternaam, fields.company, fields.bedrijf].map(tekst).join(' ');
  const bericht = [fields.message, fields.bericht, fields.vraag].map(tekst).join(' ');
  const email = tekst(fields.email).trim().toLowerCase();
  const redenen = [];
  let score = 0;
  const tel = (punten, reden) => { score += punten; redenen.push(reden); };

  if (email.endsWith(`@${eigenDomein}`)) tel(4, 'afzender gebruikt ons eigen e-maildomein');
  if (kort.match(LINK) || MARKUP.test(kort)) tel(4, 'link of code in naam of bedrijf');
  if (NEPNUMMER.test([fields.phone, fields.telefoon].map(tekst).join(' ').replace(/[^\d ]/g, ''))) tel(2, 'nep-telefoonnummer');
  if (MARKUP.test(bericht)) tel(4, 'code in bericht');
  const links = (bericht.match(LINK) || []).length;
  if (links) tel(links >= 3 ? 3 : 2, `${links} link(s) in bericht`);
  if (VERKORTER.test(bericht)) tel(2, 'linkverkorter of verkooplink');
  if (AFMELDTAAL.test(bericht)) tel(3, 'afmeldtekst van een massabericht');
  if (VERKOOP.test(bericht)) tel(2, 'verkooptaal');
  if (links && PRIJS.test(bericht)) tel(1, 'prijs naast een link');
  return { spam: score >= SPAM_DREMPEL, score, redenen };
}
