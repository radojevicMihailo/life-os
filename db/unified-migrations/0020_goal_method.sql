CREATE TABLE goal_method_entries (
  year integer NOT NULL,
  slot integer NOT NULL,
  title text NOT NULL,
  planned_date date,
  completed boolean NOT NULL DEFAULT false,
  PRIMARY KEY (year, slot),
  CONSTRAINT goal_method_year_check CHECK (year BETWEEN 1000 AND 9999),
  CONSTRAINT goal_method_slot_check CHECK (slot BETWEEN 0 AND 10),
  CONSTRAINT goal_method_title_check CHECK (char_length(btrim(title)) BETWEEN 1 AND 500),
  CONSTRAINT goal_method_date_check CHECK (
    planned_date IS NULL OR (slot < 7 AND extract(year from planned_date) = year)
  )
);
