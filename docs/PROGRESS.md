# Flowlet progress

Overall: 78% (7 of 9 milestones complete).

| Milestone | Progress | Status |
| --- | --- | --- |
| 1 — Project foundation | 100% | Completed and verified |
| 2 — Database | 100% | Completed and verified |
| 3 — Flow management APIs | 100% | Completed and verified |
| 4 — Execution engine | 100% | Completed and verified |
| 5 — Webhook | 100% | Completed and verified |
| 6 — Run history and statistics | 100% | Completed and verified |
| 7 — Frontend | 100% | Completed and verified |
| 8 — Integration and QA | 0% | Not started |
| 9 — Submission | 0% | Not started |

Milestone 2 final verification on 27 November 2026. Every check passed.

- MongoDB ping succeeded through `MONGODB_URL`.
- `flows` index `flows_createdAt_desc` is `{ createdAt: -1 }`.
- Tables `runs` and `run_steps` exist with the required columns and types.
- `run_steps.run_id` references `runs.id` on delete cascade. History and status indexes exist.
- `schema_migrations` contains `001_runs.sql`.
- A repeat `bun run migrate` reported that the SQL migrations were already applied.
- `bun run typecheck` passed. `bun test` passed 6 tests.
- `.env.example` uses host port 5434, matching Compose `5434:5432`.
- The lockfile resolves one Zod, 3.25.76, for `@flowlet/shared`. The API and web packages do not depend on Zod.

Milestone 3 verification on 27 November 2026.

- `bun run typecheck` passed.
- `bun test` passed 13 tests, 0 failed. The seven new flow API tests ran against MongoDB.
- Create, list, detail, PATCH, and DELETE are implemented. The list uses the repository projection, a limit of 100, and the `createdAt` index.
- A two-character name returns 400 with code `VALIDATION_ERROR` and message `Name must be at least 3 characters`.
- Webhook execution and frontend pages are not implemented.

Milestone 4 verification on 27 November 2026.

- `bun run typecheck` passed. `bun test` passed 26 tests, 0 failed.
- Filter, transform, and HTTP steps run in order. The amount 4999 example ends with input `{ orderId, total, email }`. Amount 500 is `filtered`, and the later steps are `skipped`.
- `POST /api/mock/receiver` echoes JSON with 200. `?fail=1` returns 500. Invalid JSON returns 400.
- Runs are not stored. Webhook signatures and frontend pages are not implemented.

Choices made in the engine, where the brief left the behaviour open:

- A filter that evaluates to false is a successful step. The run status is `filtered`.
- A missing filter path matches no operator, including `neq` and `eq null`. A stored null can match `eq null`.
- `eq` and `neq` use deep equality and do not coerce types. `gt` and `lt` require finite numbers. `contains` requires strings. A mismatched `gt`, `lt`, or `contains` fails the step.
- Steps after a failed HTTP request are `skipped`, with null input, output, and error. Positions start at 0.
- HTTP output is `{ statusCode, body, truncated }`. 2 KB means 2048 bytes.
- A canonical numeric path segment indexes an array. The same segment is an object key when the current value is an object.
- The mock 500 body uses the error envelope with code `MOCK_FAILED`.

Milestone 5 verification on 27 November 2026.

- `bun run typecheck` passed. `bun test` passed 36 tests, 0 failed.
- `POST /api/hooks/:flowId` checks in this order: unknown flow 404, invalid signature 401, invalid JSON 400, disabled flow 409, then synchronous execution.
- The signature is `sha256=` plus the HMAC-SHA256 of the raw body. Comparison uses the digest bytes in constant time. Generated hex is lowercase, and uppercase hex is also accepted.
- Rejected requests do not insert runs. Accepted events return 200 with `{ runId, status }` and persist the run and every step in one PostgreSQL transaction.
- 401 uses code `UNAUTHORIZED`. 409 uses code `CONFLICT`. Run and step ids are UUIDs. `finishedAt` is `startedAt` plus the engine duration.
- Frontend pages are not implemented.

Milestone 6 verification on 27 November 2026.

- `bun run typecheck` passed. `bun test` passed 43 tests, 0 failed.
- Run history is newest first. The default limit is 20. A limit above 100 is rejected. An omitted status returns every run.
- Pages use a keyset cursor on `started_at` and `id`, matching `runs_flow_started_idx` and `runs_flow_status_started_idx`. Checked pages had no duplicates and no gaps.
- Statistics come from one SQL aggregate. A flow with no runs returns zeros and null averages. `lastRunAt` is `max(started_at)`.
- `GET /api/flows` adds `latestRunStatus` from one `DISTINCT ON (flow_id)` query. The list still omits steps and the webhook secret.
- Frontend pages are not implemented.

Milestone 7 verification on 27 November 2026.

- `bun run typecheck` passed. `bun test` passed 50 tests, 0 failed. The new tests cover draft validation, curl formatting, and the browser HMAC matching the API signer on the raw body.
- `/flows` lists name, enabled state, and `latestRunStatus`. The list response has no `webhookSecret` and no steps. Empty and error states are shown.
- `/flows/new` creates a flow and opens its detail page. A two-character name shows `Name must be at least 3 characters` and does not submit.
- `/flows/[id]/edit` loads the saved steps, reorders them with Move up and Move down, caps the form at 1–5 steps, and shows `Flow saved.` Saving after the flow was deleted shows `Flow not found`.
- `/flows/[id]` shows the webhook URL, a curl example for `http://localhost:4000/api/hooks/:id` with `X-Flowlet-Signature: sha256=<hex>`, statistics, and the secret returned by the detail API. Sending the sample event created a `success` run. Invalid JSON is rejected in the page and creates no run. A body with extra spaces and amount 10 was signed as written and stored as `filtered`.
- Run history filters by status. With 21 successful runs, Next showed the remaining run and Previous returned to the first page of 20.
- `/runs/[id]` shows each step's status, duration, input, output, and error. The filtered run's later steps are `skipped` with null input and output. Unknown flow and run ids show an error and Try again.
- Disable and Enable update the flow. Delete asks for confirmation, says run history is kept, and returns to the list.
- At 375px, the new-flow form, flow detail, and run timeline do not scroll horizontally.
- The browser calls same-origin `/api`, and Next rewrites that prefix to `http://127.0.0.1:$API_PORT`. The copied curl still targets port 4000.

Choices made in the frontend, where the brief left the behaviour open:

- A filter value is parsed with `JSON.parse` when that succeeds, so `1000` stays a number. Other text stays a string.
- An empty description is omitted on create and sent as `null` on edit.
- The detail page shows the webhook secret because `GET /api/flows/:id` returns it and the curl example and test event must sign with it. The list page does not.
- `bun run dev` starts the API from `apps/api`, so the API scripts load the repo-root `.env`.
