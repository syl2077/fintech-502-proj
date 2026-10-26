# WIS Rail — Model Portfolio Operations Console

Contract-first MVP for a shared model-portfolio operating record. The demo coordinates model publication, recipient acknowledgement and decisions, alternative-investment lifecycle events, reconciliation, and an immutable audit timeline.

## Quick start

Requirements: Node.js 20+ and npm 10+.

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

The application starts in mock mode with synthetic data, so no backend or credentials are required.

## Demo flow

1. Use **Model strategist** to publish version 2.1.
2. Switch to **Platform / home office** to acknowledge and approve with an exception.
3. Switch to **Fund operations** to record a capital call and reconciliation.
4. Review the complete **Mirror Ledger** audit timeline.
5. Use **Reset demo data** to return to the initial state.

## Interface contract

[`contracts/openapi.yaml`](contracts/openapi.yaml) is the single source of truth for the web and API teams.

- `npm run generate:api` generates `apps/web/src/api/schema.d.ts`.
- UI domain types are aliases of the generated OpenAPI schemas.
- `VITE_API_MODE=mock` uses the in-memory contract-compatible adapter.
- `VITE_API_MODE=http` calls the FastAPI service at `VITE_API_BASE_URL`.
- All HTTP writes send `Idempotency-Key`; all requests send `X-Participant-Id`.

To connect the real API:

```bash
cp apps/web/.env.example apps/web/.env
# Set VITE_API_MODE=http after the API is running.
npm run dev
```

## Quality checks

```bash
npm run build
npm test
npm run check:contract
npm audit --omit=dev
```

## Repository layout

```text
apps/web/                  React + TypeScript operations console
contracts/openapi.yaml     Shared OpenAPI 3.1 contract
docs/MVP_PLAN.zh-CN.md     Five-day MVP plan and team responsibilities
```
