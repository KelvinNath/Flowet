# Flowlet — Implementation Plan

## Development Approach

Build the application incrementally. Complete and verify each milestone before starting the next.

The source of truth is `docs/assignment-brief.pdf`. Behaviour that the brief states is collected in `docs/assignment-summary.md`. Items in that file's "Open decisions" section are choices, not requirements. Record each choice when it is made. Do not invent extra mandatory behaviour.

This project uses Hono on Bun, Zod, and Bun for both packages. The brief also allows Bun.serve or Elysia, any validation library, and npm for the frontend.

The API listens on port 4000. The web app listens on port 3000. `bun run dev` starts both. Do not implement the API with Express or on Node.js.

Keep this route list and the shapes in the assignment summary:

```text
POST   /api/flows
GET    /api/flows
GET    /api/flows/:id
PATCH  /api/flows/:id
DELETE /api/flows/:id
POST   /api/hooks/:flowId
GET    /api/flows/:id/runs?status=&limit=&cursor=
GET    /api/runs/:runId
GET    /api/flows/:id/stats
POST   /api/mock/receiver
```

Do not add a route for "Send test event". The box triggers `POST /api/hooks/:flowId`.

Do not start an optional extra until the mandatory behaviour passes. Pick at most two.

## Milestone 1 — Project Foundation

Depends on the contracts in `docs/assignment-summary.md`.

- Initialise the Bun workspace and spell package names Flowlet.
- Configure TypeScript `strict` for the API and the web app.
- Create the API, web, and shared packages.
- Add Docker Compose for MongoDB and PostgreSQL.
- Add `.env.example` with no real credentials. Include the values needed for MongoDB, PostgreSQL, and the ports 4000 and 3000.
- Add root scripts:
  - `bun run dev` starts Hono on port 4000 and Next.js on port 3000.
  - `bun run migrate` is the root entry completed in Milestone 2.
  - `bun test` runs from the repository root.
- `bun install` produces `bun.lock`. The brief requires that lockfile to be committed with the project. Do not commit until asked.
- Add shared types and Zod schemas for the request and response shapes the brief specifies: flow create and step objects, the error envelope, the webhook 200 body, the runs wrapper, the stats object, and the mock receiver's 200 echo.

Acceptance:

- `bun install` succeeds and writes `bun.lock`.
- Workspace packages resolve.
- TypeScript checks pass.
- `.env.example` and Docker Compose exist.
- `bun run dev` starts the API on port 4000 and the web app on port 3000.
- Schemas accept the brief's create example and the error envelope.

## Milestone 2 — Database

Depends on Milestone 1.

- Connect to MongoDB. Store each flow's name, optional description, enabled flag, one to five steps, and the server-generated webhook secret.
- The flow list query uses a projection and a limit. The projection omits step configuration and the secret.
- Create at least one MongoDB index. Record which query it serves. That explanation belongs in the README.
- Add SQL migrations in the repository for at least two tables linked by a foreign key.
- A run row stores the flow id, status, incoming payload, start time, finish time, duration in milliseconds, and an error message when the run failed.
- A step row stores position, type, status (`success`, `failed`, or `skipped`), input, output, error, and duration.
- Add an index that serves the newest-first run list. More indexes are optional.
- Implement `bun run migrate` so it applies those files.

Acceptance:

- `docker compose up -d` starts MongoDB and PostgreSQL.
- `bun run migrate` applies the committed SQL files on a fresh database.
- The foreign key and the run-list index exist.
- The MongoDB list query uses a projection, a limit, and the index that the README will explain.

## Milestone 3 — Flow Management APIs

Depends on Milestones 1 and 2.

- `POST /api/flows` creates a flow and generates the webhook secret on the server.
- `GET /api/flows` lists flows and does not include step configuration or the secret. The page also needs each flow's name, enabled flag, and latest-run status. How that status is attached is an open decision in the summary.
- `GET /api/flows/:id` returns one flow with its steps and its webhook secret.
- `PATCH /api/flows/:id` updates name, description, enabled, or steps. Enable and disable use this route.
- `DELETE /api/flows/:id` deletes the flow. What happens to existing runs is an open decision. The README must explain it.
- Validate the name length and the step count. Return the error envelope. The brief's sample validation error uses code `VALIDATION_ERROR` and the message `Name must be at least 3 characters`.
- Validate every request body at runtime.

Tests in this milestone:

- At least one test calls a flow API endpoint.
- A short name produces the error envelope.
- The list response has no steps and no secret.
- The detail response includes the steps and the secret.

Acceptance:

- Create, list, get, update, and delete follow section 7 of the assignment summary.
- Invalid names and step counts are rejected.
- Enabling and disabling is a PATCH of `enabled`.

## Milestone 4 — Execution Engine

Depends on Milestone 1. Saving runs is Milestone 5.

- Current data starts as the JSON event.
- Implement `filter` with dot paths and `eq`, `neq`, `gt`, `lt`, and `contains`.
- A false filter stops the run as `filtered` and marks the remaining steps `skipped`.
- Implement `transform`. A missing path becomes `null`. The new object is the next step's input.
- Implement `http_request` with `url`, method `POST` or `PUT`, a JSON body, and a 5 second timeout.
- A network error, a timeout, or a non-2xx response fails that step and the run.
- The step output stores the response status and the first 2 KB of the response body.
- Implement `POST /api/mock/receiver`. It returns 200 and echoes the body. `?fail=1` returns 500.
- Step status values are only `success`, `failed`, and `skipped`.

Tests in this milestone:

- Each filter operator, including the brief's `gt` cases: amount 4999 continues, amount 500 filters the run and skips the later steps.
- Transform mapping, including a missing path and the brief's three-field order mapping.
- HTTP success against the mock receiver, and failure when `?fail=1` is set.
- Timeout and network failure fail the step and the run.

Acceptance:

- The three step types match section 3 of the assignment summary.
- The worked example's last-step input is `{ "orderId": "ORD-1042", "total": 4999, "email": "asha@example.com" }`.
- These tests pass with `bun test`.

## Milestone 5 — Webhook

Depends on Milestones 2, 3, and 4.

- Implement `POST /api/hooks/:flowId`.
- Verify `X-Flowlet-Signature` as `sha256=` plus the hex HMAC-SHA256 of the raw request bytes, using the flow secret as the key.
- Return 404, 401, 400, 409, and 200 for the situations in section 4 of the assignment summary.
- A missing or wrong signature records no run.
- An accepted event runs the steps in the request, then returns 200 with `{ "runId", "status" }`.
- Persist one run and one step record per step, including the fields in section 5 of the assignment summary.
- Choose and document the webhook check order where the brief leaves it open. Test the order that is chosen.

Tests in this milestone:

- A valid signature over the raw body, not over a re-serialized body.
- A missing or wrong signature returns 401 and writes no run.
- The accepted order example returns 200 with `runId` and `status`.

Acceptance:

- Status codes and the 200 body match the brief.
- A bad signature does not create a run.
- A valid event persists the run, the payload, the timings, and the step records.

## Milestone 6 — Run History and Statistics

Depends on Milestone 5.

- `GET /api/flows/:id/runs` returns `{ "items", "nextCursor" }`.
- Results are newest first. The default limit is 20 and the maximum is 100.
- Optional `status` and `cursor` query parameters work. Choose and document the omitted-status behaviour and what happens when `limit` is above 100.
- Cursor pages do not skip or repeat rows.
- `GET /api/runs/:runId` returns one run and its steps, including status, duration, input, output, and error.
- `GET /api/flows/:id/stats` returns `total`, `success`, `failed`, `filtered`, `avgDurationMs`, and `lastRunAt`, computed by one SQL query.
- The `/flows` page needs the latest run status for each flow. Provide it from PostgreSQL without dropping the list endpoint's exclusion of steps and the secret.

Tests in this milestone:

- Newest-first order, the default limit, and the maximum of 100.
- A later page has no duplicates and no gaps.
- The stats JSON matches a SQL aggregate over the stored rows.

Acceptance:

- The runs wrapper, order, and limits match the brief.
- Stats are not counted in JavaScript.
- The flow list still omits steps and the secret.

## Milestone 7 — Frontend

Depends on Milestone 6.

- `/flows` shows every flow's name, enabled state, and latest run status.
- `/flows/new` and `/flows/[id]/edit` edit the name, the description, and the steps. The user can add, remove, and reorder steps.
- Invalid input is shown next to the field. Every form field has a label.
- `/flows/[id]` shows the flow, the webhook URL, a ready-to-copy curl example, the stats summary, a "Send test event" box, and paginated run history with a status filter.
- The curl example can be copied and run against port 4000. It uses the secret returned by `GET /api/flows/:id`.
- The test box accepts JSON and triggers the flow through `POST /api/hooks/:flowId`. Do not add an API route for it.
- `/runs/[id]` shows each step's status, duration, input, output, and error.
- Every page has a loading state, an empty state, and an error state.
- The layout is usable at 375 px wide.

Acceptance:

- The pages show the behaviour in section 6 of the assignment summary.
- The copied curl matches the brief's signing method.
- A test event creates a run that appears in the history.
- Loading, empty, and error states exist, and the layout works at 375 px.

## Milestone 8 — Integration and QA

Depends on Milestones 1 through 7.

- Run the API and the web app together with `bun run dev`.
- Confirm at least six tests cover filter operators, transform mapping, signature verification, and at least one API call.
- Fix integration failures.
- From a clean tree, run:

```text
cp .env.example .env
docker compose up -d
bun install
bun run migrate
bun run dev
bun test
```

Acceptance:

- Those commands work.
- The API is on port 4000 and the web app is on port 3000.
- `bun test` passes.
- No optional extra is required for this milestone to pass.

## Milestone 9 — Submission

Depends on Milestone 8.

- Complete the README in the brief's order: how to run, how the code is organised, what is finished and any known bugs, time spent, and which AI tools were used for what.
- Answer the five architecture questions in the README, in three to five lines each. Use the indexes, duplicate-delivery behaviour, and delete behaviour that were actually built.
- Leave optional extras undone unless the core already passes and at most two are chosen.
- Review the commit history. The brief asks for commits made as the work proceeds, with messages that say what changed. Do not create those commits until asked.
- The screen recording is optional. The shortlist call includes a live code change.

## Development Rules

- Finish the mandatory behaviour before any optional extra.
- Do not skip acceptance checks.
- Do not add routes or response fields that the brief's contract does not allow. Where a JSON field is an open decision, keep it inside the object the brief already names.
- Keep the API on Bun and off Express.
- `GET /api/flows` omits the secret. `GET /api/flows/:id` returns it.
- Keep the implementation understandable for a live interview.
