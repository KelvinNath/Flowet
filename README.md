# Flowlet

Mini webhook automation service.

Mandatory behaviour, optional extras, and open decisions are in [docs/assignment-summary.md](docs/assignment-summary.md). The original brief is [docs/assignment-brief.pdf](docs/assignment-brief.pdf). The build order is in [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md).

## How to run

These commands must work from a fresh clone. The API listens on port 4000 and the web app on port 3000.

```text
cp .env.example .env
docker compose up -d
bun install
bun run migrate
bun run dev
bun test
```

`docker compose up -d` starts MongoDB and PostgreSQL. `bun run dev` starts the Hono API on Bun and the Next.js app. The API does not run on Node.js.

## How the code is organised

`apps/api` is the Hono API. `apps/web` is the Next.js app. `packages/shared` holds the Zod contracts. Database access lives in `apps/api/src/db`, separate from routes.

The MongoDB `flows` collection has an index `{ createdAt: -1 }`, named `flows_createdAt_desc`. It serves the flow list: project `name`, `description`, `enabled`, and `createdAt`, sort by `createdAt` descending, and apply a limit. That query does not read `steps` or `webhookSecret`.

PostgreSQL `runs_flow_started_idx` on `(flow_id, started_at DESC, id DESC)` serves newest-first run history. `runs_flow_status_started_idx` on `(flow_id, status, started_at DESC, id DESC)` serves the same list filtered by status.

## What is finished, what is not, and known bugs

Nothing is implemented yet. There are no known bugs.

## How long you spent

Not recorded.

## AI tools

Not recorded. List each tool and what it was used for.

## Architecture questions

Answer each question in three to five lines after the implementation exists. The brief says there is no single right answer.

1. Why do flows fit MongoDB and runs fit PostgreSQL? Would you have chosen differently?
2. Which indexes did you create, and which query does each one serve?
3. What happens if the same event is delivered twice?
4. What happens to the run history when a flow is deleted? Why did you choose that?
5. If this service received 100 events per second, what would break first, and what would you change?
