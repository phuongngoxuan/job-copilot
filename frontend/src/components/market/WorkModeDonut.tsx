import { donutSegments, formatShare, WORK_MODE_CHART_LABELS } from "@/lib/market";
import { cn } from "@/lib/utils";
import type { CategoryStats } from "@/types/stats";

// Màu theo giá trị cố định (không theo thứ hạng): Hybrid luôn cùng màu dù bộ lọc đổi.
const COLOR: Record<string, { stroke: string; bg: string }> = {
  onsite: { stroke: "stroke-chart-1", bg: "bg-chart-1" },
  hybrid: { stroke: "stroke-chart-2", bg: "bg-chart-2" },
  remote: { stroke: "stroke-chart-3", bg: "bg-chart-3" },
};
const UNKNOWN = { stroke: "stroke-muted-foreground/40", bg: "bg-muted-foreground/40" };
// Khe hở giữa 2 phần (đơn vị pathLength) để các phần cạnh nhau không dính vào nhau.
const GAP = 1;

export function WorkModeDonut({ data }: { data: CategoryStats }) {
  const segments = donutSegments(data.items);
  const gap = segments.length > 1 ? GAP : 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden="true">
          {segments.map((s) => (
            <circle
              key={s.value}
              cx="18"
              cy="18"
              r="15"
              pathLength={100}
              fill="none"
              strokeWidth="5"
              className={(COLOR[s.value] ?? UNKNOWN).stroke}
              strokeDasharray={`${Math.max(s.length - gap, 0.5)} ${100 - s.length + gap}`}
              strokeDashoffset={-s.start}
            >
              <title>{`${WORK_MODE_CHART_LABELS[s.value] ?? s.value}: ${formatShare(s.length / 100)}`}</title>
            </circle>
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold tabular-nums">{data.total_jobs}</span>
          <span className="text-xs text-muted-foreground">JD</span>
        </div>
      </div>
      <ul aria-label="Hình thức làm việc" className="flex min-w-40 flex-1 flex-col gap-1.5 text-sm">
        {data.items.map((item) => (
          <li key={item.value} className="flex items-center gap-2">
            <span
              className={cn("h-2.5 w-2.5 shrink-0 rounded-full", (COLOR[item.value] ?? UNKNOWN).bg)}
              aria-hidden="true"
            />
            <span className="flex-1">{WORK_MODE_CHART_LABELS[item.value] ?? item.value}</span>
            <span className="font-medium tabular-nums">{formatShare(item.share)}</span>
            <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">
              {item.count} JD
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
