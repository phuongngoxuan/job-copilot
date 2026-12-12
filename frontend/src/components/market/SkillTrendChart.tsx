import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatShare, lineSegments, SERIES_BG, SERIES_STROKE, type TrendSlots } from "@/lib/market";
import { cn } from "@/lib/utils";
import type { SkillTrend } from "@/types/stats";

interface SkillTrendChartProps {
  options: string[];
  slots: TrendSlots;
  onToggle: (skill: string) => void;
  data: SkillTrend | undefined;
}

function weekLabel(monday: string): string {
  const [, month, day] = monday.split("-");
  return `${day}/${month}`;
}

/** Trục trên làm tròn lên bội số 10% để vạch chia là số tròn. */
function axisMax(data: SkillTrend): number {
  const all = data.series.flatMap((s) => s.shares.filter((v): v is number => v !== null));
  return Math.max(0.1, Math.ceil(Math.max(0, ...all) * 10) / 10);
}

/**
 * Line chart xu hướng ≤ 5 kỹ năng theo tuần (ui-spec 4.6). Đường vẽ bằng SVG co giãn theo khung
 * (non-scaling-stroke giữ nét 2px), còn điểm và nhãn là HTML định vị theo % — chữ không bị méo.
 * Kèm bảng số liệu cho trình đọc màn hình và để đọc số chính xác.
 */
export function SkillTrendChart({ options, slots, onToggle, data: raw }: SkillTrendChartProps) {
  const full = !slots.includes(null);
  const pickable = [...new Set([...slots.filter((s): s is string => s !== null), ...options])];
  const slotOf = (skill: string) => slots.indexOf(skill);
  // Query giữ dữ liệu cũ (keepPreviousData) trong lúc tải lại, và cả khi bị tắt vì bỏ chọn hết →
  // chỉ vẽ kỹ năng đang được chọn, nếu không sẽ còn đường của kỹ năng vừa bỏ.
  const data = raw && { ...raw, series: raw.series.filter((s) => slotOf(s.skill) !== -1) };
  const max = data ? axisMax(data) : 0.1;
  // > 6 tuần thì nhãn dd/mm trên màn hẹp chồng lên nhau → mobile chỉ hiện tuần chẵn.
  const sparseLabels = (data?.weeks.length ?? 0) > 6;

  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label="Chọn kỹ năng cho xu hướng"
        className="flex flex-wrap gap-2 sm:gap-1.5"
      >
        {pickable.map((skill) => {
          const slot = slotOf(skill);
          const on = slot !== -1;
          return (
            <Button
              key={skill}
              type="button"
              size="sm"
              variant={on ? "secondary" : "outline"}
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => onToggle(skill)}
              // Mobile: vùng bấm ≥ 40px (ui-spec checklist); desktop giữ nút nhỏ cho gọn.
              className="h-10 gap-1.5 sm:h-8"
            >
              {on ? (
                <span className={cn("h-2 w-2 rounded-full", SERIES_BG[slot])} aria-hidden="true" />
              ) : null}
              {skill}
            </Button>
          );
        })}
      </div>
      {!data || data.series.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {slots.some((s) => s !== null)
            ? "Chưa có số liệu cho các kỹ năng đã chọn."
            : "Chọn ít nhất một kỹ năng để xem xu hướng."}
        </p>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Xu hướng % JD yêu cầu ${data.series.map((s) => s.skill).join(", ")} theo tuần`}
            className="relative ml-10 mr-2 h-48"
          >
            {[1, 0.5, 0].map((f) => (
              <div
                key={f}
                className="absolute inset-x-0 border-t border-border"
                style={{ top: `${(1 - f) * 100}%` }}
              >
                <span className="absolute -left-10 -top-2 w-8 text-right text-xs text-muted-foreground tabular-nums">
                  {formatShare(max * f)}
                </span>
              </div>
            ))}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full overflow-visible"
              aria-hidden="true"
            >
              {data.series.map((series) =>
                lineSegments(series.shares, { width: 100, height: 100, max }).map((points, i) => (
                  <polyline
                    key={`${series.skill}-${i}`}
                    points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                    className={SERIES_STROKE[slotOf(series.skill)] ?? "stroke-muted-foreground"}
                  />
                )),
              )}
            </svg>
            {data.series.flatMap((series) =>
              lineSegments(series.shares, { width: 100, height: 100, max })
                .flat()
                .map((p) => {
                  const week = Math.round((p.x / 100) * (data.weeks.length - 1));
                  return (
                    <span
                      key={`${series.skill}-${p.x}`}
                      title={`${series.skill} · tuần ${weekLabel(data.weeks[week] ?? "")}: ${formatShare(series.shares[week] ?? null)}`}
                      className={cn(
                        "absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card",
                        SERIES_BG[slotOf(series.skill)] ?? "bg-muted-foreground",
                      )}
                      style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    />
                  );
                }),
            )}
          </div>
          <div
            className="relative ml-10 mr-2 h-4 text-xs text-muted-foreground tabular-nums"
            aria-hidden="true"
          >
            {data.weeks.map((w, i) => {
              const last = data.weeks.length - 1;
              const left = last === 0 ? 0 : (i / last) * 100;
              return (
                <span
                  key={w}
                  // Nhãn căn giữa đúng điểm của tuần; nhãn đầu/cuối căn mép để không tràn khung.
                  className={cn(
                    "absolute whitespace-nowrap",
                    i === 0 ? "" : i === last ? "-translate-x-full" : "-translate-x-1/2",
                    // Đếm từ tuần cuối (tuần mới nhất luôn hiện) để 2 nhãn hiện không bao giờ liền nhau.
                    sparseLabels && (last - i) % 2 === 1 ? "hidden sm:inline" : "",
                  )}
                  style={{ left: `${left}%` }}
                >
                  {weekLabel(w)}
                </span>
              );
            })}
          </div>
          {data.totals.includes(0) ? (
            <p className="text-xs text-muted-foreground">Chỗ đường bị đứt: tuần đó không có JD nào.</p>
          ) : null}
          <details className="text-sm">
            <summary className="cursor-pointer text-xs text-muted-foreground">Xem bảng số liệu</summary>
            <div className="mt-2 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tuần</TableHead>
                    <TableHead className="text-right">Số JD</TableHead>
                    {data.series.map((s) => (
                      <TableHead key={s.skill} className="text-right">
                        {s.skill}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.weeks.map((w, i) => (
                    <TableRow key={w}>
                      <TableCell>{weekLabel(w)}</TableCell>
                      <TableCell className="text-right tabular-nums">{data.totals[i]}</TableCell>
                      {data.series.map((s) => (
                        <TableCell key={s.skill} className="text-right tabular-nums">
                          {formatShare(s.shares[i] ?? null)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
