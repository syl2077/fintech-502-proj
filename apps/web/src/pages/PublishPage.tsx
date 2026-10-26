import { ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApiClient } from "../api/client";
import type { AllocationInput, ModelPortfolio, ParticipantContext } from "../api/domain";
import { PARTICIPANTS } from "../api/domain";
import { ErrorState, LoadingState } from "../components/PageState";

interface PublishPageProps {
  api: ApiClient;
  participant: ParticipantContext;
  onPublished: (instructionId: string) => void;
  onToast: (message: string) => void;
}

type AllocationDraft = Omit<AllocationInput, "targetWeight"> & { targetPercent: string };

const defaultAllocations: AllocationDraft[] = [
  {
    productId: "ALT-PC-2026",
    productName: "Northstar Private Credit Fund IV",
    assetClass: "PRIVATE_CREDIT",
    targetPercent: "25",
    intentType: "COMMITMENT_TARGET",
  },
  {
    productId: "EQ-GLOBAL-01",
    productName: "Global Equity Core",
    assetClass: "PUBLIC_EQUITY",
    targetPercent: "55",
    intentType: "TARGET_HOLDING",
  },
  {
    productId: "CASH-USD-01",
    productName: "USD Liquidity Reserve",
    assetClass: "CASH",
    targetPercent: "20",
    intentType: "TARGET_HOLDING",
  },
];

const localDateTime = (hoursFromNow: number) => {
  const value = new Date(Date.now() + hoursFromNow * 3_600_000);
  value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
  return value.toISOString().slice(0, 16);
};

export function PublishPage({ api, participant, onPublished, onToast }: PublishPageProps) {
  const [models, setModels] = useState<ModelPortfolio[]>([]);
  const [modelId, setModelId] = useState("");
  const [version, setVersion] = useState("2.1");
  const [effectiveAt, setEffectiveAt] = useState(localDateTime(72));
  const [dueAt, setDueAt] = useState(localDateTime(24));
  const [rationale, setRationale] = useState("Increase private credit exposure while preserving the liquidity sleeve.");
  const [allocations, setAllocations] = useState<AllocationDraft[]>(defaultAllocations);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await api.listModels();
      setModels(next);
      setModelId((current) => current || next[0]?.id || "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const total = useMemo(
    () => allocations.reduce((sum, item) => sum + (Number(item.targetPercent) || 0), 0),
    [allocations],
  );
  const validTotal = Math.abs(total - 100) < 0.0001;
  const platform = PARTICIPANTS.find((item) => item.role === "platform")!;

  const updateAllocation = (index: number, field: keyof AllocationDraft, value: string) => {
    setAllocations((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validTotal || !modelId) return;
    setSubmitting(true);
    setError("");
    try {
      const created = await api.createModelVersion(modelId, {
        version,
        effectiveAt: new Date(effectiveAt).toISOString(),
        rationale,
        allocations: allocations.map(({ targetPercent, ...item }) => ({
          ...item,
          targetWeight: (Number(targetPercent) / 100).toFixed(6),
        })),
      });
      const result = await api.publishModelVersion(created.id, {
        recipientParticipantIds: [platform.id],
        acknowledgementDueAt: new Date(dueAt).toISOString(),
      });
      onToast(`Version ${version} published to ${platform.organization}`);
      onPublished(result.instructionIds[0]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to publish model version");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState label="Loading model catalog" />;

  return (
    <div className="page-enter">
      <section className="page-heading compact-heading">
        <div>
          <p className="eyebrow">CAPTURE / NEW VERSION</p>
          <h1>Publish one authoritative instruction.</h1>
          <p>Data is validated against the v0.1 contract before any recipient instruction is created.</p>
        </div>
        <div className="publish-owner">
          <span>Publishing as</span>
          <strong>{participant.organization}</strong>
        </div>
      </section>

      {participant.role !== "strategist" ? (
        <div className="role-warning">
          Switch to the Model strategist role to publish a new version. This form remains visible for demo review.
        </div>
      ) : null}
      {error ? <ErrorState message={error} /> : null}

      <form className="publish-form" onSubmit={submit}>
        <section className="form-section">
          <div className="form-section-heading">
            <span>01</span>
            <div>
              <h2>Version identity</h2>
              <p>Establish the version and timing that all downstream records will reference.</p>
            </div>
          </div>
          <div className="form-grid three-column">
            <label>
              <span>Model portfolio</span>
              <select value={modelId} onChange={(event) => setModelId(event.target.value)} required>
                {models.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>
              <span>Version</span>
              <input value={version} onChange={(event) => setVersion(event.target.value)} pattern="[0-9]+\.[0-9]+" required />
            </label>
            <label>
              <span>Effective date</span>
              <input type="datetime-local" value={effectiveAt} onChange={(event) => setEffectiveAt(event.target.value)} required />
            </label>
          </div>
          <label className="full-field">
            <span>Investment rationale</span>
            <textarea value={rationale} onChange={(event) => setRationale(event.target.value)} maxLength={1000} rows={3} />
          </label>
        </section>

        <section className="form-section">
          <div className="form-section-heading allocations-heading">
            <span>02</span>
            <div>
              <h2>Target allocation</h2>
              <p>Weights must equal exactly 100% before the version can be published.</p>
            </div>
            <div className={validTotal ? "weight-total valid" : "weight-total invalid"}>
              <small>TOTAL WEIGHT</small>
              <strong>{total.toFixed(1)}%</strong>
            </div>
          </div>
          <div className="allocation-table">
            <div className="allocation-header">
              <span>Product</span><span>Asset class</span><span>Intent</span><span>Weight</span><span />
            </div>
            {allocations.map((item, index) => (
              <div className="allocation-row" key={`${item.productId}-${index}`}>
                <span className="product-fields">
                  <input value={item.productName} onChange={(event) => updateAllocation(index, "productName", event.target.value)} aria-label={`Product name ${index + 1}`} required />
                  <input value={item.productId} onChange={(event) => updateAllocation(index, "productId", event.target.value)} aria-label={`Product ID ${index + 1}`} required />
                </span>
                <select value={item.assetClass} onChange={(event) => updateAllocation(index, "assetClass", event.target.value)} aria-label={`Asset class ${index + 1}`}>
                  <option value="PRIVATE_CREDIT">Private credit</option>
                  <option value="PRIVATE_EQUITY">Private equity</option>
                  <option value="PUBLIC_EQUITY">Public equity</option>
                  <option value="FIXED_INCOME">Fixed income</option>
                  <option value="CASH">Cash</option>
                  <option value="REAL_ASSETS">Real assets</option>
                </select>
                <select value={item.intentType} onChange={(event) => updateAllocation(index, "intentType", event.target.value)} aria-label={`Intent ${index + 1}`}>
                  <option value="TARGET_HOLDING">Target holding</option>
                  <option value="COMMITMENT_TARGET">Commitment target</option>
                  <option value="PACING_TARGET">Pacing target</option>
                </select>
                <label className="weight-input">
                  <input type="number" min="0" max="100" step="0.1" value={item.targetPercent} onChange={(event) => updateAllocation(index, "targetPercent", event.target.value)} aria-label={`Target weight ${index + 1}`} />
                  <span>%</span>
                </label>
                <button type="button" className="icon-button" aria-label={`Remove ${item.productName}`} onClick={() => setAllocations((current) => current.filter((_, itemIndex) => itemIndex !== index))}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          <button
            className="add-row-button"
            type="button"
            onClick={() => setAllocations((current) => [...current, { productId: "", productName: "", assetClass: "OTHER", intentType: "TARGET_HOLDING", targetPercent: "0" }])}
          >
            <Plus size={15} /> Add allocation
          </button>
        </section>

        <section className="form-section distribution-section">
          <div className="form-section-heading">
            <span>03</span>
            <div>
              <h2>Distribution</h2>
              <p>Create the recipient instruction and acknowledgement deadline.</p>
            </div>
          </div>
          <div className="distribution-row">
            <span className="recipient-identity">
              <span className="participant-avatar">{platform.initials}</span>
              <span><strong>{platform.organization}</strong><small>{platform.label}</small></span>
            </span>
            <label>
              <span>Acknowledgement due</span>
              <input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} required />
            </label>
            <span className="entitlement-check"><Check size={15} /> Entitled recipient</span>
          </div>
        </section>

        <footer className="publish-footer">
          <div>
            <strong>{validTotal ? "Ready to publish" : "Allocation requires attention"}</strong>
            <span>{validTotal ? "Validation will be repeated by the API." : `Adjust weights by ${(100 - total).toFixed(1)}%.`}</span>
          </div>
          <button className="primary-button" type="submit" disabled={!validTotal || submitting || participant.role !== "strategist"}>
            {submitting ? "Publishing…" : "Publish model version"}
            {!submitting ? <ArrowRight size={16} /> : null}
          </button>
        </footer>
      </form>
    </div>
  );
}
