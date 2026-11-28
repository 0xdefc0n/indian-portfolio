-- The FIRE calculator's saved plan (plan §21.3, M27): one per household. Only what the user typed (ages, spending,
-- assumptions, goals, and any numbers they overrode), never a copy of holdings. Sealed with the household DEK under
-- the AAD "fire/{household_id}", so the row can't be moved to another household. Goes with the household on delete.
CREATE TABLE fire_plan (
  household_id TEXT PRIMARY KEY REFERENCES household(id) ON DELETE CASCADE,
  plan_enc     BLOB NOT NULL,
  updated_at   INTEGER NOT NULL
);
