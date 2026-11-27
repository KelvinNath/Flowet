import { ensureFlows } from "./flows";
import { runMigrations } from "./migrate";

const databaseUrl = process.env.DATABASE_URL;
const mongoUrl = process.env.MONGODB_URL;

if (!databaseUrl || !mongoUrl) {
  console.error("DATABASE_URL and MONGODB_URL are required");
  process.exit(1);
}

const applied = await runMigrations(databaseUrl);
if (applied.length === 0) {
  console.log("SQL migrations already applied.");
} else {
  console.log(`Applied SQL migrations: ${applied.join(", ")}`);
}

const mongo = await ensureFlows(mongoUrl);
await mongo.client.close();
console.log("MongoDB flows collection and createdAt index are ready.");
