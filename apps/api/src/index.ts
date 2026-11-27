import { Pool } from "pg";
import { ensureFlows } from "./db/flows";
import { createRunRepository } from "./db/runs";
import { createApp } from "./app";

const mongoUrl = process.env.MONGODB_URL;
const databaseUrl = process.env.DATABASE_URL;

if (!mongoUrl || !databaseUrl) {
  throw new Error("MONGODB_URL and DATABASE_URL are required");
}

const port = Number(process.env.API_PORT ?? 4000);

if (!Number.isInteger(port) || port <= 0) {
  throw new Error("API_PORT must be a positive integer");
}

const mongo = await ensureFlows(mongoUrl);
const pool = new Pool({ connectionString: databaseUrl });
await pool.query("SELECT 1");
const app = createApp(mongo.flows, createRunRepository(pool));

export default {
  port,
  fetch: app.fetch,
};
