import type { InstructionStatus } from "../api/domain";
import { humanize } from "../format";

const toneByStatus: Record<InstructionStatus, string> = {
  PUBLISHED: "blue",
  ACKNOWLEDGED: "violet",
  UNDER_REVIEW: "violet",
  APPROVED: "green",
  APPROVED_WITH_EXCEPTION: "amber",
  REJECTED: "red",
  IN_PROGRESS: "blue",
  RECONCILED: "green",
};

export function StatusBadge({ status }: { status: InstructionStatus }) {
  return (
    <span className={`status-badge status-${toneByStatus[status]}`}>
      <span className="status-dot" aria-hidden="true" />
      {humanize(status)}
    </span>
  );
}
