-- Existing habits still follow their inclusive start/end dates.
ALTER TABLE habits
  ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
  ADD COLUMN inactive_since date,
  ADD COLUMN breaks jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(breaks) = 'array'),
  ADD CONSTRAINT habit_status_dates CHECK ((status = 'active') = (inactive_since IS NULL));
