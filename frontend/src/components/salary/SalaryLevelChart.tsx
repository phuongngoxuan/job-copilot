import { Badge } from "@/components/ui/badge";
import { axisMax, bandLabel, formatMillions, positionOf } from "@/lib/salary";
import { cn } from "@/lib/utils";
import type { SalaryBand } from "@/types/stats";

interface SalaryLevelChartProps {
  bands: SalaryBand[];
  /** Lương mong muốn của profile (triệu VND), vẽ thành vạch đứt để so; null = không vẽ. */
  expect: number | null;
}

/**
 * Bar khoảng P25–P75 kèm vạch P50, một hàng mỗi level (ui-spec 4.7). Dạng danh sách HTML
 * như ShareBars: số luôn hiện bằng chữ nên không cần hover, trình đọc màn hình đọc được.
 */
export function SalaryLevelChart({ bands, expect }: SalaryLevelChartProps) {
  const max = axisMax(bands, expect);
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Lương theo level" className="flex flex-col gap-4">
        {bands.map((band) => (
          <li key={band.level ?? "all"} className="flex flex-col gap-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className={cn("truncate", band.level === null && "font-medium")}>
                  {bandLabel(band.level)}
                </span>
                {band.low_confidence ? (
                  // Chữ text-foreground: amber trên nền trắng chỉ ~2,6:1, không đạt 4,5:1.
                  <Badge
                    variant="outline"
                    className="shrink-0 border-warning/50 bg-warning/15 text-foreground"
                  >
                    Ít dữ liệu
                  </Badge>
                ) : null}
              </div>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {band.n} JD
              </span>
            </div>
            <div className="relative h-3 w-full rounded-sm bg-muted" aria-hidden="true">
              {band.p25 !== null && band.p75 !== null ? (
                <div
                  className={cn(
                    "absolute inset-y-0 rounded-sm",
                    // Ít dữ liệu → nhạt hơn: khoảng này chưa đáng tin bằng các hàng khác.
                    band.low_confidence ? "bg-chart-1/40" : "bg-chart-1",
                  )}
                  style={{
                    left: `${positionOf(band.p25, max)}%`,
                    // Tối thiểu 2px để khoảng P25 = P75 vẫn thấy được.
                    width: `max(2px, ${positionOf(band.p75, max) - positionOf(band.p25, max)}%)`,
                  }}
                />
              ) : null}
              {band.p50 !== null ? (
                <div
                  className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
                  style={{ left: `${positionOf(band.p50, max)}%` }}
                />
              ) : null}
              {expect !== null ? (
                <div
                  className="absolute -inset-y-1 border-l-2 border-dashed border-primary"
                  style={{ left: `${positionOf(expect, max)}%` }}
                />
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              P25 {formatMillions(band.p25)} ·{" "}
              <span className="font-medium text-foreground">P50 {formatMillions(band.p50)}</span>{" "}
              · P75 {formatMillions(band.p75)}
            </p>
          </li>
        ))}
      </ul>
      <div
        className="flex justify-between text-xs text-muted-foreground tabular-nums"
        aria-hidden="true"
      >
        <span>0</span>
        <span>{formatMillions(max / 2)}</span>
        <span>{formatMillions(max)}</span>
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-chart-1" aria-hidden="true" />
          P25–P75
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 rounded-full bg-foreground" aria-hidden="true" />
          P50 (trung vị)
        </span>
        {expect !== null ? (
          <span className="flex items-center gap-1.5">
            <span className="h-3 border-l-2 border-dashed border-primary" aria-hidden="true" />
            Lương mong muốn: {formatMillions(expect)}
          </span>
        ) : null}
      </p>
    </div>
  );
}
