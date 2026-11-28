# Flowlet

A mini webhook automation service that receives signed events, executes configurable workflow steps, and records execution history.

The repository is [https://github.com/KelvinNath/Flowet](https://github.com/KelvinNath/Flowet). The product name is Flowlet.

## Demo

[Flowlet demo](https://drive.google.com/file/d/1HNwtW5rpaLHN4TxyMnKWkfaYb_h3DjxF/view?usp=sharing)

## How to run

These commands should work from a fresh clone. The API listens on port `4000` and the web app on port `3000`.

```bash
cp .env.example .env
docker compose up -d
bun install
bun run migrate
bun run dev
bun test
```

`docker compose up -d` starts MongoDB and PostgreSQL. PostgreSQL is published on host port `5434` (`5434:5432` in the compose file), and `.env.example` uses that port. `bun run dev` starts the Hono API using Bun and the Next.js web application.

The API does not run on Node.js.

## How the code is organised

- `apps/api` – Hono API, webhook verification, flow execution and run-history endpoints.
- `apps/web` – Next.js App Router frontend.
- `packages/shared` – shared TypeScript types and Zod validation contracts.
- `apps/api/src/db` – MongoDB and PostgreSQL database access.
- `apps/api/db/migrations` – PostgreSQL schema migrations.

Flow definitions are stored in MongoDB. Execution records and step history are stored in PostgreSQL.

### Database indexes

**MongoDB**

The `flows` collection has an index on `{ createdAt: -1 }`, named `flows_createdAt_desc`. It supports the newest-first flow listing. The list query uses a projection to return only the required flow fields and applies a limit, avoiding unnecessary reads of step configuration and webhook secrets.

**PostgreSQL**

- `runs_flow_started_idx` on `(flow_id, started_at DESC, id DESC)` supports newest-first run history.
- `runs_flow_status_started_idx` on `(flow_id, status, started_at DESC, id DESC)` supports run history filtered by status.
- A unique index on `(run_id, position)` prevents duplicate step positions within a run.

## What is finished

### Backend
- Flow creation, listing, viewing, editing, enabling, disabling and deletion.
- Server-generated webhook secrets.
- HMAC-SHA256 signature verification against the raw request body.
- Filter steps with `eq`, `neq`, `gt`, `lt` and `contains` operators.
- Transform steps using dot-path field mapping.
- HTTP request steps with POST/PUT support and a five-second timeout.
- Run and step persistence in PostgreSQL.
- Run history with cursor pagination and status filtering.
- SQL-based flow statistics.
- Mock HTTP receiver for testing successful and failed HTTP requests.

### Frontend
- Flow dashboard.
- Create and edit flow forms.
- Add, remove and reorder workflow steps.
- Flow details with webhook information and copyable curl example.
- Test event functionality.
- Run history with filtering and pagination.
- Individual run details with execution timeline and step input/output/error information.
- Loading, empty and error states across the application.
- Responsive layouts, including mobile widths.

### Testing
- TypeScript type checking.
- Backend unit and integration tests.
- API integration checks.
- Frontend build verification.
- End-to-end checks covering flow creation, editing, webhook execution, filtering, failed runs, pagination and mobile layout.

Latest recorded test results: 50 tests passed, with 298 assertions. The Next.js production build and TypeScript checks also passed.

## What is not implemented

The following optional extras were not implemented:

- Automatic retries for failed HTTP steps.
- Duplicate-event detection using `X-Event-Id`.
- Replay of previous events.
- Live run-history updates.
- Public deployment.

Background queues, authentication, teams and permissions, and a drag-and-drop workflow canvas were outside the assignment scope.

## Known limitations

- Events are executed synchronously in the webhook request rather than through a background queue.
- Duplicate deliveries are treated as separate events and create separate runs.
- Deleting a flow removes the MongoDB definition and keeps the PostgreSQL run rows. `GET /api/runs/:runId` still returns a run. The flow's run list and stats return 404 because those routes require the flow document.

## Time spent

Approximately **18–22 hours**.

## AI tools

- **Cursor Agent:** Used for implementation, code changes, refactoring, test execution and debugging.
- **ChatGPT:** Used for implementation planning, understanding requirements, reviewing technical decisions, troubleshooting and preparing development prompts.
- **Figma Make:** Used for the UI.

## Architecture questions

### 1. Why do flows fit MongoDB and runs fit PostgreSQL? Would you have chosen differently?

Flows are configuration-oriented documents containing different step types, so MongoDB provides flexibility when storing and updating them. Runs and their individual steps are relational records that benefit from PostgreSQL transactions, foreign keys and structured queries. I would retain this separation for the current requirements, although PostgreSQL JSONB could also store flow configurations.

### 2. Which indexes did you create, and which query does each one serve?

MongoDB uses `flows_createdAt_desc` to support newest-first flow listing. PostgreSQL uses `runs_flow_started_idx` for a flow's newest-first run history and `runs_flow_status_started_idx` for status-filtered history. A unique index on `(run_id, position)` ensures that step positions are unique within each run.

### 3. What happens if the same event is delivered twice?

Each accepted webhook request is treated as an independent event. Therefore, two deliveries create two separate runs and execute the configured steps twice. I have not implemented idempotency using an event ID. In production, I would consider accepting an `X-Event-Id` header and enforcing uniqueness to prevent duplicate processing.

### 4. What happens to the run history when a flow is deleted? Why did you choose that?

Deleting a flow removes its definition from MongoDB but retains its execution history in PostgreSQL. `GET /api/runs/:runId` still returns that run. The flow's run list and stats return 404, because those routes require the flow document. `runs.flow_id` is not a foreign key, so deleting the definition does not delete the rows. I chose this approach to preserve historical execution records for debugging and auditing.

### 5. If this service received 100 events per second, what would break first, and what would you change?

Synchronous webhook execution would become a bottleneck, particularly when HTTP steps take up to five seconds. The PostgreSQL pool uses the driver default of 10 connections, so in-flight requests and pool connections would be exhausted first. I would introduce a durable background queue so webhook requests can validate and enqueue events quickly. Workers could then execute flows independently, with controlled concurrency, retries, monitoring and dead-letter handling.
