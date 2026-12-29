# apps/field-collector

The offline-first mobile app field officers carry on-site: GNSS tracks, plot polygons, document photography, signatures/thumbprints, consent capture. Must work with no signal in rural Sabah/Sarawak and sync once connectivity returns. This is tech.md's "Collection" layer (§6.1, Table 38), scoped here to the one deployable app that implements it.

## Roadmap features this implements

- [`01-gap-assessment-report`](../../docs/roadmap/01-gap-assessment-report.md) — the on-site checklist of present/missing documents.
- [`02-land-ownership-verification`](../../docs/roadmap/02-land-ownership-verification.md) — photographing/collecting land documents, looked up against `backend/services/rules_engine`.
- [`03-labour-rights-declaration`](../../docs/roadmap/03-labour-rights-declaration.md) — signature/thumbprint capture and dual-track PDPA/GDPR consent.
- [`04-deforestation-satellite-check`](../../docs/roadmap/04-deforestation-satellite-check.md) — captures the plot geolocation/polygon this check runs against (the satellite comparison itself runs in `backend/services/verification_engine`).

## Talks to

`backend/routes` — syncs captured records to the API once online. Nothing here talks directly to any backend service.

## Current implementation

Phase 2 foundation: React + TypeScript + Vite PWA. Run `npm ci` then `npm run dev`; the dev server proxies `/api` to the FastAPI backend on port 8000. `npm run build` checks types and creates the installable app shell. `npm run preview` serves the production build with the same local `/api` proxy, so offline reloads can be checked locally. In deployment, serve the PWA and reverse-proxy `/api` from the same origin.

Sign in online, choose a mill, and select **Prepare for offline**. The app saves the mill's household directory, plots, and land rules. **Ready offline** also requires the production service worker to control the page. Use the household search to open a saved household, or add one and start capturing evidence. **Sync** shows records waiting to send or needing correction.

The IndexedDB queue supports dependency-ordered sync for household, gap assessment, land assessment, labour declaration, consent, plot, and field verification records. A 409 is marked as a conflict, a 422 awaits correction, and network errors remain queued. Client-captured timestamps are sent unchanged.

Phase 3 capture screens now cover household intake, the six-category gap checklist, land document selection against cached rules, labour declaration, last-four-digit MyKad consent, multiple plot polygons, and field verification. The plot form accepts longitude/latitude vertices manually or from the browser geolocation sensor and computes centroid and approximate area. The field form can read GPS and capture time from photo EXIF, with manual entry when the file lacks them. Photo files stay on the device; only their geotag values enter the outbox.

Run `npm test` to verify IndexedDB persistence, parent-first sync order, captured timestamps, and create-once conflict handling. A local live walkthrough confirmed offline PWA reload, reconnect/sync, preservation of capture instants, and the resulting dashboard records. Deployment behavior still needs verification in the target environment.

## Non-goals

No farmer-facing UI (rejected in tech.md §6.7 on evidence of low active usage in comparable products). Field-officer tool only.
