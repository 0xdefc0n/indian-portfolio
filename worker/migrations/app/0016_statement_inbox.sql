-- The statements inbox (plan §20.1): each household's own forwarding address, statements+<token>@pocketfolio.in.
-- The token is random (12 base32 characters, 60 bits): whoever has the address can send PDFs in, and a PDF is only
-- added if it opens with a password the household already has (a member's PAN or the KFintech request password).
-- The token is kept sealed with the household's key (to show it again); lookups use its SHA-256, so the table alone
-- doesn't reveal anyone's address. "New address" replaces the row.
CREATE TABLE statement_inbox (
  household_id  TEXT PRIMARY KEY REFERENCES household(id) ON DELETE CASCADE,
  token_sha256  TEXT NOT NULL UNIQUE,
  token_enc     BLOB NOT NULL,
  created_at    INTEGER NOT NULL
);
