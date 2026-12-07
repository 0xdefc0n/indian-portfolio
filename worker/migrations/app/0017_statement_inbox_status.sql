-- The statements inbox's last email, for the app's status line (plan §20.1): "Got your email, reading the statement",
-- then what happened. Outcomes only ('added', 'password', ...): no names, amounts, senders or subjects.
ALTER TABLE statement_inbox ADD COLUMN last_at INTEGER;       -- when the last email arrived
ALTER TABLE statement_inbox ADD COLUMN last_state TEXT;       -- 'reading' while its PDFs are processed, then 'done'
ALTER TABLE statement_inbox ADD COLUMN last_outcomes TEXT;    -- JSON array of StatementInboxOutcome, once done
