import { ArrowRight, Clock3, FileWarning, GitCompareArrows, ListChecks } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ApiClient } from "../api/client";
import type { DashboardSummary, InstructionSummary, ParticipantContext } from "../api/domain";
import { formatDateTime, formatPercent } from "../format";
import { ErrorState, LoadingState } from "../components/PageState";
import { StatusBadge } from "../components/StatusBadge";

interface DashboardPageProps {
  api: ApiClient;
  participant: ParticipantContext;
  onOpenInstruction: (id: string) => void;
}

export function DashboardPage({ api, participant, onOpenInstruction }: DashboardPageProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [instructions, setInstructions] = useState<InstructionSummary[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [nextSummary, nextInstructions] = await Promise.all([
        api.getDashboardSummary(),
        api.listInstructions(),
      ]);
      setSummary(nextSummary);
      setInstructions(nextInstructions);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unexpected error");
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!summary) return <LoadingState label="Loading operational overview" />;

  const metrics = [
    {
      label: "Open instructions",
      value: summary.openInstructions,
      note: "Awaiting action or reconciliation",
      icon: ListChecks,
    },
    {
      label: "Overdue acknowledgements",
      value: summary.overdueAcknowledgements,
      note: "Past recipient due time",
      icon: Clock3,
    },
    {
      label: "Unresolved exceptions",
      value: summary.unresolvedExceptions,
      note: "Require explicit follow-up",
      icon: FileWarning,
    },
    {
      label: "Reconciliation rate",
      value: formatPercent(summary.reconciliationRate),
      note: "Across visible instructions",
      icon: GitCompareArrows,
    },
  ];

  return (
    <div className="page-enter">
      <section className="page-heading">
        <div>
          <p className="eyebrow">OPERATIONS OVERVIEW</p>
          <h1>Shared status, without the status meeting.</h1>
          <p>
            Monitoring instructions visible to <strong>{participant.organization}</strong>. All figures use synthetic demo data.
          </p>
        </div>
        <div className="heading-aside">
          <span>Median publish → acknowledge</span>
          <strong>{summary.medianPublishToAcknowledgeMinutes} min</strong>
        </div>
      </section>

      <section className="metric-strip" aria-label="Operational metrics">
        {metrics.map(({ label, value, note, icon: Icon }) => (
          <div className="metric" key={label}>
            <div className="metric-label">
              <Icon size={16} strokeWidth={1.8} />
              <span>{label}</span>
            </div>
            <strong>{value}</strong>
            <small>{note}</small>
          </div>
        ))}
      </section>

      <section className="section-block">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow">LIVE WORK QUEUE</p>
            <h2>Recent instructions</h2>
          </div>
          <span className="data-freshness">Updated just now</span>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Model / version</th>
                <th>Status</th>
                <th>Exceptions</th>
                <th>Due</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {instructions.slice(0, 6).map((instruction) => (
                <tr key={instruction.id} onClick={() => onOpenInstruction(instruction.id)}>
                  <td>
                    <strong>{instruction.modelName}</strong>
                    <span>Version {instruction.version}</span>
                  </td>
                  <td><StatusBadge status={instruction.status} /></td>
                  <td>
                    {instruction.unresolvedExceptionCount ? (
                      <span className="exception-count">{instruction.unresolvedExceptionCount} open</span>
                    ) : (
                      <span className="muted-value">None</span>
                    )}
                  </td>
                  <td>
                    <strong className={new Date(instruction.dueAt) < new Date() ? "overdue" : ""}>
                      {formatDateTime(instruction.dueAt)}
                    </strong>
                    <span>Updated {formatDateTime(instruction.updatedAt)}</span>
                  </td>
                  <td><ArrowRight size={16} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="control-principle">
        <span className="principle-index">01</span>
        <div>
          <p className="eyebrow">CONTROL PRINCIPLE</p>
          <h3>Coordinate the record. Preserve the decision.</h3>
        </div>
        <p>
          WIS Rail standardizes data, permissions and status. Participants retain product approval, suitability, portfolio and execution authority.
        </p>
      </section>
    </div>
  );
}
