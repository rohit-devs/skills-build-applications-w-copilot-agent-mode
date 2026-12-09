# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: Keep React pages and components responsible for rendering capability data and user-visible loading, empty, and error states. Use the shared API client with relative `/api` paths so Vite continues to proxy requests to Express; do not put business rules or persistence in the UI.
- Logic tier decision: Keep request handling in the Express routes and capability behavior in the TypeScript service layer. Validate inputs and references there, return deliberate 4xx responses for invalid or unknown resources, and preserve the documented routes and response shapes.
- Data tier decision: Use Mongoose models for persisted entities and their required fields and references. Keep demo seeding idempotent and non-destructive so it preserves unrelated application data.
- Activity tracking approach: Accept `userId`, `teamId`, `type`, and `minutes`; validate both IDs and confirm the referenced user and team exist before writing. Store them as `user` and `team` references, compute `points` in the service, and set `occurredAt` when creating the activity.
- Team management approach: Create and list teams through the API and persist the submitted `name`, `mascot`, and members. Require a name and reject a missing name with `400`; use model validation for required team fields.
- Leaderboard approach: Aggregate activity points by team, sort totals highest first, and return each team's name, total points, and 1-based rank in the documented response shape.
- Workout suggestions approach: Find the user by email, use the user's fitness goal or recent activity to select matching workouts, and include a reason tied to that signal. Return a deliberate 4xx response when no user matches.

## Test plan

Run focused tests in dependency order, then run both builds:

- Data tier: `npm run test:data --prefix octofit-tracker/backend` — verifies required model fields, defaults, references, and idempotent, non-destructive seed behavior. Failures indicate a schema or seed contract mismatch.
- API logic: `npm run test:api --prefix octofit-tracker/backend` — verifies activity and team creation/listing and validation, leaderboard totals/order/ranks, and workout matching/reasons/unknown-user handling. Failures indicate route or service behavior does not meet the API contract.
- Presentation: `npm test --prefix octofit-tracker/frontend` — verifies API-backed rendering, the workout request, and accessible loading, empty, and error states for each capability. Failures indicate a frontend integration or user-visible state mismatch.
- Backend build: `npm run build --prefix octofit-tracker/backend` — runs the TypeScript check; failures indicate backend type or compile errors.
- Frontend build: `npm run build --prefix octofit-tracker/frontend` — runs the TypeScript check and Vite production build; failures indicate frontend type, compile, or bundling errors.

For each implementation step, run its focused test first, make the smallest change that satisfies it, and rerun that test. Finish by running all three test commands and both build commands.
