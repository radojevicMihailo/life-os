CREATE TABLE routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period text NOT NULL CHECK (length(period) BETWEEN 1 AND 60),
  plan jsonb NOT NULL CHECK (jsonb_array_length(plan->'steps') > 0),
  active boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT (active AND archived))
);

CREATE UNIQUE INDEX routines_active_period ON routines(period) WHERE active;

-- A switched-out run keeps its own steps and progress, including during the same day.
CREATE TABLE routine_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day date NOT NULL,
  period text NOT NULL,
  routine_id uuid NOT NULL REFERENCES routines(id),
  plan jsonb NOT NULL CHECK (jsonb_array_length(plan->'steps') > 0),
  selected boolean NOT NULL DEFAULT true,
  custom boolean NOT NULL DEFAULT false,
  results jsonb NOT NULL DEFAULT '[]'::jsonb,
  started_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 1,
  UNIQUE (day, period, routine_id)
);

CREATE UNIQUE INDEX routine_runs_selected_period ON routine_runs(day, period) WHERE selected;
