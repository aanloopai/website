-- Tekenlink met toegangscode en automatische kopie per e-mail.
-- code_hash = sha256(token:code). De code werkt tot er getekend is; daarna alleen de lopende sessie nog.
ALTER TABLE teken_documenten ADD COLUMN code_hash TEXT;
ALTER TABLE teken_documenten ADD COLUMN code_fails INTEGER NOT NULL DEFAULT 0;
ALTER TABLE teken_documenten ADD COLUMN session_hash TEXT;
ALTER TABLE teken_documenten ADD COLUMN session_exp INTEGER;
ALTER TABLE teken_documenten ADD COLUMN signer_email TEXT;
ALTER TABLE teken_documenten ADD COLUMN klant_mail_at INTEGER;
