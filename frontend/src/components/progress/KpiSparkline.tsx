import { formatKpiWeek } from "@/lib/kpi";
import { lineSegments } from "@/lib/market";
import { shortDate } from "@/lib/tracker";
import type { KpiItem } from "@/types/kpi";

// Kích thước cố định (không co giãn theo khung) để chấm tròn không bị méo thành elip.
const WIDTH = 120;
const HEIGHT = 32;
const PAD = 3;

interface KpiSparklineProps {
  item: KpiItem;
  title: string;
  weeks: string[];
}

/**
 * Sparkline 8 tuần (ui-spec 4.11). Trục bắt đầu từ 0 chứ không từ giá trị nhỏ nhất: một KPI dao
 * động 6,0–6,3 giây không được trông như vừa tăng gấp đôi. Tuần không có dữ liệu làm đường đứt
 * (lineSegments), tuần lẻ loi giữa hai tuần trống vẽ thành một chấm.
 */
export function KpiSparkline({ item, title, weeks }: KpiSparklineProps) {
  const numbers = item.weekly.filter((v): v is number => v !== null);
  if (numbers.length === 0) {
    // KPI có số nhưng backend không chia theo tuần (U3, U6, U8 tính trên toàn bộ dữ liệu):
    // nói rõ thay vì để trống, người đọc khỏi tưởng sparkline bị lỗi.
    return item.value !== null ? (
      <p className="text-xs text-muted-foreground">Chưa có số theo tuần (tính trên toàn bộ dữ liệu).</p>
    ) : null;
  }

  const max = Math.max(...numbers);
  const segments = lineSegments(item.weekly, {
    width: WIDTH - PAD * 2,
    height: HEIGHT - PAD * 2,
    max,
  });
  const lastIndex = item.weekly.length - 1;
  const label = `${title}, ${item.weekly.length} tuần gần nhất: ${item.weekly
    .map((v, i) => `${shortDate(weeks[i] ?? "")}: ${formatKpiWeek(item, v)}`)
    .join("; ")}`;

  return (
    <div className="flex items-end gap-2">
      <svg
        role="img"
        aria-label={label}
        width={WIDTH}
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="shrink-0 overflow-visible"
      >
        <line
          x1={PAD}
          x2={WIDTH - PAD}
          y1={HEIGHT - PAD}
          y2={HEIGHT - PAD}
          className="stroke-border"
          strokeWidth={1}
        />
        <g transform={`translate(${PAD} ${PAD})`}>
          {segments.map((points, i) =>
            points.length === 1 ? (
              <circle key={i} cx={points[0]?.x} cy={points[0]?.y} r={2} className="fill-chart-1" />
            ) : (
              <polyline
                key={i}
                points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                className="stroke-chart-1"
              />
            ),
          )}
          {/* Chấm ở tuần hiện tại: mắt tìm "bây giờ" ở đâu trên đường. */}
          {item.weekly[lastIndex] !== null
            ? segments
                .flat()
                .slice(-1)
                .map((p) => <circle key="last" cx={p.x} cy={p.y} r={3} className="fill-chart-1" />)
            : null}
        </g>
      </svg>
      <span className="text-xs text-muted-foreground tabular-nums" aria-hidden="true">
        {item.weekly.length} tuần
      </span>
    </div>
  );
}
