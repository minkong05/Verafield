# Follow-up checklist for completing apps/mill-dashboard and building apps/field-collector against the implemented FastAPI backend (backend/main.py).

> Status: Phases 1–4 passed a local live walkthrough on 23 Dec 2026. The production PWA reloaded offline with a queued household, then synced it. The dashboard showed cleared, pending, and frozen suppliers; successful and blocked evidence packs; mill-user access; and cross-mill isolation. Deployment verification remains separate.

> Cross-app polish verified against an isolated PostgreSQL database in Chromium. The field app reopened offline, synced seven captured records, and showed the result of an approved correction. A mill user generated and downloaded the JSON and GeoJSON pack from that corrected evidence.

Local walkthrough records named “Phase 4” remain in the development database for inspection. The temporary test accounts were deactivated and their credentials removed after verification.

- apps/field-collector stack: React + TypeScript + Vite PWA (offline storage via IndexedDB + outbox sync queue + Service Worker).
- apps/mill-dashboard stack: React 19 + TypeScript + Vite SPA (already scaffolded and ~75% implemented).
- Execution order: Phase 0 → Phase 1 (mill-dashboard) → Phase 2 (field-collector foundation) → Phase 3 (field-collector capture workflows) → Phase 4 (end-to-end verification).
Every evidence-collection POST route is currently admin-only (require_admin + validate_mill) and create-once (409 Conflict on duplicate; no PATCH/DELETE).
- POST /mills/{mill_id}/households
- POST /mills/{mill_id}/households/{household_id}/gap-assessment
- GET /land-ownership-rules/{state}/{land_type}
- POST /mills/{mill_id}/households/{household_id}/land-ownership-assessment
- POST /mills/{mill_id}/households/{household_id}/labour-declaration
- POST /mills/{mill_id}/households/{household_id}/consent
- POST /mills/{mill_id}/households/{household_id}/plots
- POST /mills/{mill_id}/households/{household_id}/plots/{plot_id}/field-verification-check
Already consuming read routes + auth, mills, users, batches, and evidence packs. Original admin back-office write targets (implemented in Phase 1):
- POST /mills/{mill_id}/households/{household_id}/plots/{plot_id}/deforestation-check (Feature 04)
- POST /mills/{mill_id}/households/{household_id}/yield-licence-check (Feature 05)
- POST /mills/{mill_id}/households/{household_id}/national-systems-lookup (Feature 08)
Note: No GET /mills/{mill_id}/households endpoint exists. Both apps discover households via GET /mills/{mill_id}/dashboard (household_id, name, district, status).
- [x] Confirm apps/field-collector stack: React + Vite PWA
- [x] Verify local tooling (Node.js v24.13.0, npm 11.6.2, Python 3.11.8, Docker 29.9.3)
- [x] Copy root .env.example → .env (JWT_SECRET_KEY present — dev default; change for prod)
- [x] Configure apps/mill-dashboard/.env for live mode (VITE_USE_MOCKS=false)
- [x] Start Postgres & FastAPI (docker compose up -d --build) (requires Docker Desktop running)
- [x] Run Alembic migrations (alembic -c backend/alembic.ini upgrade head)
- [x] Verify GET http://localhost:8000/health returns {"status":"ok"}
- [x] Bootstrap first admin account (python -m backend.cli create-admin --email ... --password ...)
- [x] Optional: seed 1–2 mills, a mill_user, and sample households for live testing
- [x] Use same-origin /api proxy for dev, preview, and deployment; CORS middleware is unnecessary for this setup
- [x] Add API create helpers (createDeforestationCheck, createYieldLicenceCheck, createNationalSystemsLookup) and matching TS request types in src/types/api.ts
- Deforestation Check form (per plot, in SupplierDrawer):
  -  Validate pre_2020_imagery_date <= 2020-12-31 and post_2020_imagery_date > 2020-12-31
  -  Fields: forest_area_ha, tree_height_m, canopy_cover_pct, predominantly_agricultural_or_urban, pre_2020_imagery_date, post_2020_imagery_date, forest_loss_detected, review_inconclusive, reviewed_by (defaults to signed-in email)
- Yield / Licence Check form (per household, in SupplierDrawer):
  -  Fields: mpob_licensed_area_ha (4dp), annual_output_kg (2dp), regional_yield_benchmark_kg_per_ha (2dp), recorded_by (defaults to signed-in email)
- National Systems Lookup form (per household, in SupplierDrawer):
  -  Fields: mpob_licence_number, sims_transaction_volume_kg (2dp), regional_yield_benchmark_kg_per_ha (2dp), geosawit_mapping_exists, optional geosawit_reference, emspo_certification_status, looked_up_by (defaults to signed-in email)
- [x] Support mock-mode handlers in src/data/ so VITE_USE_MOCKS=true continues working cleanly
- [x] Refresh supplier detail, dashboard statuses, and review queue after each submission
- [x] Handle 409 Conflict cleanly ("Already recorded") and hide/disable duplicate create actions
- [x] Surface the backend 422 detail message inside EvidencePacksPage when pack generation is Blocked
- [x] Add GeoJSON download alongside the existing JSON snapshot download on EvidencePacksPage
- [x] Add expandable/detail batch composition view (plot IDs & harvest dates) on EvidencePacksPage
- [x] Verify mill_user does not fire admin-only evidence endpoints in supplier, pack, renewal, and settings flows
- [x] Verify invalid-token redirect and deactivated-mill 403 handling through the shared app state
- [x] Confirm npm run build (tsc -b && vite build) passes cleanly
- [ ] Add ESLint config for apps/mill-dashboard (optional if scope allows)
- [x] Add frontend npm ci && npm run build job to .github/workflows/ci.yml
- [x] Update CLAUDE.md to reflect that apps/mill-dashboard now has Bearer auth, admin mill/user management, and back-office write forms
- [x] Update backend/README.md to reflect all 13 mounted routers (not just /health)
Exit criteria: An admin can manage mills/users, enter deforestation/yield/national checks, review flags, create batches, and generate/download JSON + GeoJSON evidence packs. A mill_user can sign in, view supplier status & renewals, download packs, and update mill contact details — all working in live mode (VITE_USE_MOCKS=false).
- [x] Scaffold React + TypeScript + Vite PWA inside apps/field-collector/
  -  Web app manifest (manifest.webmanifest) + app icons + standalone installable config
  -  Service Worker (e.g. vite-plugin-pwa) for offline app-shell caching
  -  Vite /api dev proxy → http://localhost:8000 (same pattern as mill-dashboard)
- [x] Create strict TypeScript wire types mirroring packages/shared_types/ (including LandType, DocumentType, SignatureMethod, and all Create payloads)
- [x] Implement Auth & Mill selection:
  -  Login (POST /auth/login, GET /auth/me), token persistence, session expiry handling, logout
  -  Block mill_user with a clear message (all collection routes require admin)
  -  Mill selector (GET /mills), cached locally for offline operation inside the selected mill
- [x] Implement IndexedDB local store & dependency-ordered outbox sync queue:
  -  Record statuses: draft | queued | syncing | synced | conflict | error
  -  Sync order:
    1. Household (POST /households) → map local_household_id to server household_id
    2. Gap Assessment, Land Ownership Assessment, Labour Declaration, Consent, Plots (once household_id exists)
    3. Field Verification Check (POST .../plots/{plot_id}/field-verification-check, once parent plot_id exists)
  -  Preserve client-captured collected_at, gnss_checkin_at, photo_taken_at ISO timestamps (never overwrite at sync time)
  -  Treat 409 Conflict as already created (stop retrying)
  -  Surface 422 validation errors for officer correction; retry transient network/5xx errors
- [x] Cache GET /land-ownership-rules/{state}/{land_type} for all valid Sabah & Sarawak combinations for offline Feature 02 use
Exit criteria: Officer can sign in online, select a mill, cache land rules, go offline, and persist queued records across page reloads/restarts.
- [x] Household list & intake (POST /mills/{mill_id}/households)
  -  Merge server households (GET /mills/{mill_id}/dashboard) with local offline drafts
  -  Form: name, postal_address, email, district
  -  Household hub showing per-section status chips (Gap, Land, Labour, Consent, Plots)
- [x] Gap Assessment checklist — Feature 01 (POST .../gap-assessment)
  -  Fixed 6 categories (product_quantity, geolocation, land_ownership, deforestation_proof, labour_consent, documentation_pack)
  -  Status (present | missing | needs_verification), optional notes, assessed_by
- [x] Land & Ownership Verification — Feature 02 (POST .../land-ownership-assessment)
  -  State (sabah | sarawak) → valid LandType options
  -  Show required/optional docs (is_hard_fail badges) from cached LandDocumentRule
  -  Multi-select DocumentType collected + display computed status (cleared | failed | needs_follow_up) once synced
- [x] Labour Declaration & Consent — Feature 03 (POST .../labour-declaration, POST .../consent)
  -  Labour: arrangement description, no-child-labour confirmation, land dispute toggle + conditional notes, signature/thumbprint method, client collected_at
  -  Consent: mykad_last4 (^\d{4}$ only — never collect full MyKad), credit referral consent, signature/thumbprint method, client collected_at
- [x] Plot Geolocation & Field Verification — Features 04 & 05 (POST .../plots, POST .../field-verification-check)
  -  Multiple plots per household
  -  Capture polygon vertices as [lon, lat] pairs (min 3 points) via browser Geolocation API or manual coordinate entry
  -  Auto-compute centroid (6dp) and area in ha (4dp)
  -  Capture GNSS check-in (lat/lon 6dp, timestamp), photo geotag/EXIF (lat/lon 6dp, timestamp, with manual fallback), and title_area_ha (4dp)
  -  Shared decimal-formatting helper matching backend decimal_places constraints
- [x] Sync Queue / Outbox screen: pending count, online/offline indicator, last sync time, manual Sync now, per-item error display, retry button
Exit criteria: Officer completes full offline capture → reconnects → syncs cleanly → household and all evidence appear in apps/mill-dashboard.
- [x] Admin bootstraps account, logs into mill-dashboard, creates mill + mill_user
- [x] Officer logs into field-collector, selects mill, goes offline, captures household + Gap + Land + Labour + Consent + 2 Plots + Field Verification Checks
- [x] Officer goes online and syncs all queued items (verify timestamps preserved & dependency order)
- [x] Admin opens mill-dashboard, reviews household, submits Deforestation, Yield/Licence, and National Systems checks
- [x] Admin creates a batch and tests both 422 Blocked (with a mismatch) and successful EvidencePack generation
- [x] mill_user logs into mill-dashboard, checks status transitions (pending → cleared / frozen), checks Renewals, downloads JSON & GeoJSON pack
- [x] Confirm zero cross-mill visibility with a second registered mill
- [x] GET /mills/{mill_id}/plots (lets mill_user discover eligible plot IDs and create batches directly)
- [x] GET /mills/{mill_id}/households/{household_id} (displays household email/postal address in live mode)
- [x] Dedicated review-queue endpoint (replaces client-side fan-out in mill-dashboard)
- [x] Field records saved on this device reopen in their original form for sync recovery.
- [x] Synced field corrections require a reason and review by another admin. Previous values and decisions remain in history.
- [ ] Re-assess existing verification checks after plot geometry changes. Plot corrections are blocked when those checks already exist.
- CORSMiddleware in backend/main.py (needed only if field-collector calls API cross-origin without proxy)
