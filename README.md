# WIS Rail — Alternative Investment Resilience Demo

Contract-first MVP showing where an alternative-investment redemption can break across investors, portfolio managers, platforms, and fund operations. The focused scenario tests stale redemption windows, liquidity gates, liquidity-bucket assumptions, exception distribution, and audit lineage.

## Quick start

Requirements: Node.js 20+ and npm 10+.

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

The application starts in mock mode with synthetic data, so no backend or credentials are required.

## Demo flow

1. Open **Stress scenario** and run the $4.8m Q4 redemption request.
2. Observe the October 28 platform cutoff conflict with the October 24 governing cutoff.
3. Apply the 5% quarterly gate and expose the $3.2m liquidity-bucket shortfall.
4. Switch among **Investor & advisor**, **Portfolio manager**, and **Alternative fund operations**.
5. Apply shared controls and review the linked lifecycle and reconciliation events.
6. Use **Reset scenario** to return to the pre-submission state.

The scenario rationale, participant journey, breakdown hypotheses, and success criteria are documented in [`docs/ALTERNATIVE_INVESTMENT_DEMO.md`](docs/ALTERNATIVE_INVESTMENT_DEMO.md).

## Interface contract

[`contracts/openapi.yaml`](contracts/openapi.yaml) is the single source of truth for the web and API teams.

- `npm run generate:api` generates `apps/web/src/api/schema.d.ts`.
- UI domain types are aliases of the generated OpenAPI schemas.
- `VITE_API_MODE=mock` uses the in-memory contract-compatible adapter.
- `VITE_API_MODE=http` calls the FastAPI service at `VITE_API_BASE_URL`.
- All HTTP writes send `Idempotency-Key`; all requests send `X-Participant-Id`.
- Redemption is represented as `LifecycleEvent.eventType=REDEMPTION`; the executable amount and deferred residual reuse the existing reconciliation and audit chain.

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
apps/web/                              React + TypeScript resilience demo
contracts/openapi.yaml                 Shared OpenAPI 3.1 contract
docs/ALTERNATIVE_INVESTMENT_DEMO.md    Narrowed demo scope and user journey
docs/MVP_PLAN.zh-CN.md                 Five-day MVP plan and team responsibilities
```
