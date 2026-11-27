import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "bun:test";
import { Client } from "pg";
import { ensureFlows } from "./flows";
import { runMigrations } from "./migrate";

const migrationSql = await readFile(
  join(import.meta.dir, "../../db/migrations/001_runs.sql"),
  "utf8",
);

test("run migration declares the assignment fields, foreign key, and indexes", () => {
  expect(migrationSql).toContain("CREATE TABLE IF NOT EXISTS runs");
  expect(migrationSql).toContain("CREATE TABLE IF NOT EXISTS run_steps");
  expect(migrationSql).toContain("flow_id text NOT NULL");
  expect(migrationSql).toContain("payload jsonb NOT NULL");
  expect(migrationSql).toContain("started_at timestamptz NOT NULL");
  expect(migrationSql).toContain("finished_at timestamptz NOT NULL");
  expect(migrationSql).toContain("duration_ms integer NOT NULL");
  expect(migrationSql).toContain("REFERENCES runs (id) ON DELETE CASCADE");
  expect(migrationSql).toContain("position integer NOT NULL");
  expect(migrationSql).toContain("step_type text NOT NULL");
  expect(migrationSql).toContain("input jsonb");
  expect(migrationSql).toContain("output jsonb");
  expect(migrationSql).toContain("runs_flow_started_idx");
  expect(migrationSql).toContain("runs_flow_status_started_idx");
  expect(migrationSql).toContain("CREATE INDEX IF NOT EXISTS");
});

const databaseUrl = process.env.DATABASE_URL;
const mongoUrl = process.env.MONGODB_URL;

test.skipIf(!databaseUrl || !mongoUrl)(
  "migrations and the flows index can be applied repeatedly",
  async () => {
    if (!databaseUrl || !mongoUrl) {
      throw new Error("DATABASE_URL and MONGODB_URL are required");
    }

    await runMigrations(databaseUrl);
    expect(await runMigrations(databaseUrl)).toEqual([]);

    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      const tables = await client.query<{ table_name: string }>(
        `SELECT table_name
         FROM information_schema.tables
         WHERE table_schema = 'public'
           AND table_name = ANY($1::text[])
         ORDER BY table_name`,
        [["run_steps", "runs", "schema_migrations"]],
      );
      expect(tables.rows.map((row) => row.table_name)).toEqual([
        "run_steps",
        "runs",
        "schema_migrations",
      ]);

      const indexes = await client.query<{ indexname: string }>(
        `SELECT indexname
         FROM pg_indexes
         WHERE tablename = $1
         ORDER BY indexname`,
        ["runs"],
      );
      const indexNames = indexes.rows.map((row) => row.indexname);
      expect(indexNames).toContain("runs_flow_started_idx");
      expect(indexNames).toContain("runs_flow_status_started_idx");

      const foreignKey = await client.query<{ target: string }>(
        `SELECT confrelid::regclass::text AS target
         FROM pg_constraint
         WHERE conrelid = 'run_steps'::regclass
           AND contype = 'f'`,
      );
      expect(foreignKey.rows.map((row) => row.target)).toEqual(["runs"]);
    } finally {
      await client.end();
    }

    const mongo = await ensureFlows(mongoUrl);
    try {
      expect(await mongo.flows.listIndexes()).toContain("flows_createdAt_desc");
    } finally {
      await mongo.client.close();
    }
  },
);
