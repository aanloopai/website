-- Losse tekenlink (/tekenen/<token>): één document, één ondertekenaar, geen login.
-- De tekst van een overeenkomst staat alleen hier in D1, nooit in de (publieke) repo.
-- Alleen de SHA-256 van het token wordt bewaard.
-- code_hash = sha256(token:code). De code werkt tot er getekend is; daarna alleen de lopende sessie nog.
-- De kolommen vanaf code_hash zijn op 29-12-2026 met de hand aan de live tabel toegevoegd,
-- dezelfde avond als de tabel zelf; daarom staan ze hier en niet in een aparte migratie.
CREATE TABLE IF NOT EXISTS teken_documenten (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  bedrijf TEXT NOT NULL,
  signer_name TEXT NOT NULL DEFAULT '',
  body_markdown TEXT NOT NULL,
  content_sha256 TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  signed_at INTEGER,
  typed_name TEXT,
  functie TEXT,
  ip TEXT,
  user_agent TEXT,
  evidence_sha256 TEXT,
  pdf_key TEXT,
  pdf_klant_key TEXT,
  pdf_sha256 TEXT,
  code_hash TEXT,
  code_fails INTEGER NOT NULL DEFAULT 0,
  session_hash TEXT,
  session_exp INTEGER,
  signer_email TEXT,
  klant_mail_at INTEGER
);
