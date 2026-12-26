# backend

One API service, not five microservices — the right call for a small team pre-MVP (tech.md never proposes splitting these into independently deployed services; that's an implementation choice made here for buildability, not something drawn from the docs).

## Layout

- `routes/` — HTTP API endpoints. What `apps/field-collector` syncs to and `apps/mill-dashboard` reads from. Thin: validates input, calls a service, returns a response.
- `services/` — the actual business logic, one folder per domain: `rules_engine`, `verification_engine`, `evidence_pack`, `national_integration`, `renewal`. See each folder's README.
- `db/` — schema, migrations, and the multi-tenant isolation rules that keep one mill from ever seeing another mill's data.

## Request flow (typical)

`apps/field-collector` captures a record → syncs to a `routes/` endpoint → route calls `services/rules_engine` and/or `services/verification_engine` → result written via `db/` → once cleared, `services/evidence_pack` assembles a pack → `apps/mill-dashboard` reads the updated status through another `routes/` endpoint.

## Tech

The backend uses **Python + FastAPI + Postgres** (see root `pyproject.toml`, `Dockerfile`, `docker-compose.yml`). `backend/main.py` mounts the implemented health, authentication, user, mill, household, gap assessment, land rules, labour and consent, plot and verification, evidence pack, dashboard, national integration, and renewal routes. See `docs/api-routes.md` for the endpoint reference.
