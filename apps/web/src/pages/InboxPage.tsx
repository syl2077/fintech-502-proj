import { ArrowRight, Filter, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApiClient } from "../api/client";
import type { InstructionStatus, InstructionSummary, ParticipantContext } from "../api/domain";
import { ErrorState, LoadingState } from "../components/PageState";
import { StatusBadge } from "../components/StatusBadge";
import { formatDateTime } from "../format";

interface InboxPageProps {
  api: ApiClient;
  participant: ParticipantContext;
  onOpenInstruction: (id: string) => void;
}

type FilterValue = "ALL" | InstructionStatus;

export function InboxPage({ api, participant, onOpenInstruction }: InboxPageProps) {
  const [items, setItems] = useState<InstructionSummary[]>([]);
  const [filter, setFilter] = useState<FilterValue>("ALL");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await api.listInstructions(filter === "ALL" ? undefined : { status: filter }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  }, [api, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term
      ? items.filter((item) => `${item.modelName} ${item.version} ${item.status}`.toLowerCase().includes(term))
      : items;
  }, [items, search]);

  return (
    <div className="page-enter">
      <section className="page-heading compact-heading">
        <div>
          <p className="eyebrow">INSTRUCTION INBOX</p>
          <h1>One queue for every handoff.</h1>
          <p>{participant.organization} can see the authoritative version, due time and current disposition.</p>
        </div>
        <div className="inbox-count">
          <strong>{items.length}</strong>
          <span>visible instructions</span>
        </div>
      </section>

      <section className="toolbar" aria-label="Instruction filters">
        <label className="search-control">
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search model or status"
            aria-label="Search instructions"
          />
        </label>
        <div className="filter-control">
          <Filter size={15} />
          <select value={filter} onChange={(event) => setFilter(event.target.value as FilterValue)} aria-label="Filter status">
            <option value="ALL">All statuses</option>
            <option value="PUBLISHED">Needs acknowledgement</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="APPROVED_WITH_EXCEPTION">Open exceptions</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="RECONCILED">Reconciled</option>
          </select>
        </div>
      </section>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {loading ? <LoadingState label="Loading instruction queue" /> : null}

      {!loading && !error ? (
        <section className="instruction-list">
          <div className="instruction-list-header">
            <span>Model instruction</span>
            <span>Recipient state</span>
            <span>Timing</span>
            <span />
          </div>
          {visible.map((instruction, index) => (
            <button
              className="instruction-row"
              key={instruction.id}
              onClick={() => onOpenInstruction(instruction.id)}
              type="button"
              style={{ animationDelay: `${index * 40}ms` }}
            >
              <span className="instruction-identity">
                <span className="version-mark">v{instruction.version}</span>
                <span>
                  <strong>{instruction.modelName}</strong>
                  <small>{instruction.id.slice(0, 8)} · {instruction.unresolvedExceptionCount ?? 0} exceptions</small>
                </span>
              </span>
              <StatusBadge status={instruction.status} />
              <span className="instruction-timing">
                <strong className={new Date(instruction.dueAt) < new Date() ? "overdue" : ""}>{formatDateTime(instruction.dueAt)}</strong>
                <small>Updated {formatDateTime(instruction.updatedAt)}</small>
              </span>
              <ArrowRight size={17} />
            </button>
          ))}
          {!visible.length ? (
            <div className="empty-state">
              <strong>No instructions match this view.</strong>
              <p>Change the status filter or search term.</p>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
