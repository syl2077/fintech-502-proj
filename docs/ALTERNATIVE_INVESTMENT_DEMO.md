# Alternative Investment Resilience Demo

## Demo question

Can a shared operating record detect and contain a redemption-window or liquidity-gate mismatch before different parties act on incompatible cash expectations?

The demo is intentionally not a complete end-to-end alternative-investment platform. It demonstrates one high-value breakdown, its cross-party impact, and the controls that keep the failure from propagating.

## Synthetic scenario

- Product: Evergreen Private Credit Fund II
- Request: $4.8m redemption submitted on October 28, 2026
- Platform record: monthly liquidity, October 28 cutoff, no gate recorded
- Governing record: quarterly liquidity, October 24 cutoff, 90-day notice, 5% fund-level gate
- Next-window executable capacity: $1.6m
- Deferred residual: $3.2m
- Portfolio impact: the Q4 liquidity bucket is overstated by $3.2m

## Participant journey

### Investor and advisor

Submits a $4.8m request for a December cash need and initially sees it as accepted. The desired control is a validated window and executable amount before release.

### Portfolio manager

Counts the full $4.8m in the Q4 liquidity bucket. The desired control is an automatic update from requested cash to executable cash, with the residual assigned to the next eligible window.

### Alternative fund operations

Receives a request that is late and above the governing gate. The desired control is a canonical term snapshot and one shared exception event rather than manual, bilateral reconciliation.

## Breakdown hypotheses

1. The platform and governing documents disagree on the redemption cutoff.
2. The portfolio model treats requested liquidity as executable liquidity.
3. A fund-level gate is missing from the platform record.
4. Each participant records a different status and next action.

## Shared-control response

1. Publish canonical product terms with effective dates and source lineage.
2. Validate window eligibility and gate capacity before submission.
3. Preserve the original request while recording the executable amount and residual separately.
4. Distribute one linked exception and status event to all entitled parties.
5. Retain participant decision rights; the shared infrastructure coordinates evidence and state.

## Contract mapping

The UI continues to use `contracts/openapi.yaml` as its only network contract:

- `Instruction` carries the common workflow identifier.
- `LifecycleEvent` adds the backward-compatible `REDEMPTION` event type.
- `Reconciliation` records $4.8m expected, $1.6m executable, and the resulting variance.
- `AuditEvent` links the lifecycle and reconciliation actions.

Product-term comparison data is synthetic presentation evidence for this demo. A future backend iteration can add a versioned product-terms resource without changing the lifecycle chain above.

## Demo success criteria

- A reviewer can explain the breakdown in under 60 seconds.
- Switching participants changes the impact narrative without changing the underlying event.
- The system distinguishes requested, executable, and deferred amounts.
- Every action remains linked to the same instruction and audit timeline.
- The demo shows DTCC-style coordination without implying that shared infrastructure makes investment or suitability decisions.
