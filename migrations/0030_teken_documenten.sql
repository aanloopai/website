-- Losse tekenlink (/tekenen/<token>): één document, één ondertekenaar, geen login.
-- De tekst van een overeenkomst staat alleen hier in D1, nooit in de (publieke) repo.
-- Alleen de SHA-256 van het token wordt bewaard.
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
  pdf_sha256 TEXT
);
