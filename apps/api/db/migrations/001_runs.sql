-- Runs and step records. Flows stay in MongoDB, so flow_id is not a foreign key.
-- ON DELETE CASCADE removes step rows when a run is deleted. It does not run when a flow is deleted.

CREATE TABLE IF NOT EXISTS runs (
  id text PRIMARY KEY,
  flow_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'filtered', 'failed')),
  payload jsonb NOT NULL,
  started_at timestamptz NOT NULL,
  finished_at timestamptz NOT NULL,
  duration_ms integer NOT NULL CHECK (duration_ms >= 0),
  error text
);

CREATE TABLE IF NOT EXISTS run_steps (
  id text PRIMARY KEY,
  run_id text NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  step_type text NOT NULL CHECK (step_type IN ('filter', 'transform', 'http_request')),
  status text NOT NULL CHECK (status IN ('success', 'failed', 'skipped')),
  input jsonb,
  output jsonb,
  error text,
  duration_ms integer NOT NULL CHECK (duration_ms >= 0),
  UNIQUE (run_id, position)
);

-- Newest-first run history: WHERE flow_id = $1 ORDER BY started_at DESC, id DESC.
CREATE INDEX IF NOT EXISTS runs_flow_started_idx
  ON runs (flow_id, started_at DESC, id DESC);

-- Status filter on that same history: AND status = $2.
CREATE INDEX IF NOT EXISTS runs_flow_status_started_idx
  ON runs (flow_id, status, started_at DESC, id DESC);
