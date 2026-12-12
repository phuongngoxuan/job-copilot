import { CheckCircle2, CircleDashed, CircleAlert, type LucideIcon } from "lucide-react";
import { useId } from "react";

import { KpiSparkline } from "@/components/progress/KpiSparkline";
import {
  APPLY_TARGET_TOTAL,
  formatKpiTarget,
  formatKpiValue,
  KPI_META,
  kpiStatus,
  type KpiStatus,
  type KpiTone,
} from "@/lib/kpi";
import { cn } from "@/lib/utils";
import type { KpiItem } from "@/types/kpi";

// Chữ dùng text-foreground trên nền nhạt (không text-warning/text-success): chữ màu trên nền
// sáng dưới 4,5:1 (bài học T-027c). Màu nằm ở viền, nền và icon.
const TONE: Record<KpiTone, { className: string; icon: LucideIcon; iconClassName: string }> = {
  success: {
    className: "border-success/30 bg-success/10",
    icon: CheckCircle2,
    iconClassName: "text-success",
  },
  warning: {
    className: "border-warning/40 bg-warning/15",
    icon: CircleAlert,
    iconClassName: "text-warning",
  },
  muted: { className: "border-border bg-muted", icon: CircleDashed, iconClassName: "text-muted-foreground" },
};

interface KpiCardProps {
  item: KpiItem;
  weeks: string[];
}

/** Một KPI của design.md mục 16: giá trị · mục tiêu · đạt/chưa · sparkline (ui-spec 4.11). */
export function KpiCard({ item, weeks }: KpiCardProps) {
  const titleId = useId();
  const meta = KPI_META[item.key];
  const value = formatKpiValue(item);
  const target = formatKpiTarget(item);
  const status = kpiStatus(item);

  let note: string | null = null;
  if (item.reason === "not_tracked") {
    note = meta.trackedBy ?? null;
  } else if (item.reason === "insufficient_data") {
    // Đã có mẫu thì tính năng còn thiếu (meta.needs) đã có rồi — chỉ còn thiếu số lượng.
    note = item.sample_size > 0 ? `Mới có ${item.sample_size} mẫu.` : (meta.needs ?? null);
  }

  return (
    <li
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4"
    >
      <div>
        <h2 id={titleId} className="text-sm font-semibold">
          <span className="mr-1.5 font-mono text-xs text-muted-foreground">{item.key}</span>
          {meta.title}
        </h2>
        <p className="text-xs text-muted-foreground">{meta.measure}</p>
      </div>

      <div>
        <div className="flex items-center justify-between gap-3">
          {value !== null ? (
            // 32px = cỡ "số KPI" của ui-spec 2.3, giống thẻ KPI trang Hôm nay.
            <p className="min-w-0 text-[2rem] font-semibold leading-tight tabular-nums">{value}</p>
          ) : (
            // Gạch ngang thay cho số: "chưa có" khác "bằng 0".
            <p className="text-[2rem] font-semibold leading-tight text-muted-foreground" aria-hidden="true">
              —
            </p>
          )}
          <StatusBadge status={status} />
        </div>
        {target ? (
          <p className="text-xs text-muted-foreground tabular-nums">Mục tiêu: {target}</p>
        ) : null}
        {item.key === "U6" ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            {item.sample_size}/{APPLY_TARGET_TOTAL} apply
          </p>
        ) : null}
      </div>

      <KpiSparkline item={item} title={meta.title} weeks={weeks} />

      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
    </li>
  );
}

function StatusBadge({ status }: { status: KpiStatus }) {
  const tone = TONE[status.tone];
  const StatusIcon = tone.icon;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium text-foreground",
        tone.className,
      )}
    >
      <StatusIcon className={cn("h-3.5 w-3.5", tone.iconClassName)} aria-hidden="true" />
      {status.label}
    </span>
  );
}
