import { useId } from "react";

import { ScoreBadge } from "@/components/inbox/ScoreBadge";
import { scoreBand } from "@/lib/format";

// Cột phải của trang chi tiết (ui-spec 4.4): điểm tổng + điểm thành phần.
// Trọng số theo design.md 8.3. Chưa có scoring (T-021 do người dùng tự viết, T-022 nối vào)
// nên mọi thành phần hiện "—" — giữ chỗ để bố cục không nhảy khi có số.
const COMPONENTS = [
  { label: "Kỹ năng", max: "/40" },
  { label: "Lương", max: "/20" },
  { label: "Level", max: "/15" },
  { label: "Địa điểm", max: "/10" },
  { label: "Công ty", max: "/10" },
  { label: "Red flag", max: "tối đa −20" },
] as const;

export function ScoreCard({ score }: { score: number | null }) {
  const titleId = useId();
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col items-center gap-1 py-2">
        <ScoreBadge score={score} className="h-16 min-w-20 text-3xl" />
        <span className="text-sm font-medium text-muted-foreground">{scoreBand(score).label}</span>
      </div>
      <section className="flex flex-col gap-2" aria-labelledby={titleId}>
        <h3
          id={titleId}
          className="text-xs font-medium uppercase tracking-wide text-muted-foreground"
        >
          Điểm thành phần
        </h3>
        <dl className="flex flex-col gap-1.5 text-sm">
          {COMPONENTS.map((c) => (
            <div key={c.label} className="flex items-baseline justify-between gap-2">
              <dt>{c.label}</dt>
              <dd className="flex items-baseline gap-1 tabular-nums">
                <span className="font-medium text-muted-foreground">—</span>
                <span className="text-xs text-muted-foreground">{c.max}</span>
              </dd>
            </div>
          ))}
        </dl>
        {/* Luôn hiện: kể cả khi đã có điểm tổng, 6 dòng "—" cần lời giải thích. */}
        <p className="text-xs text-muted-foreground">
          Điểm thành phần sẽ có khi bộ chấm điểm theo Profile hoàn thành.
        </p>
      </section>
    </div>
  );
}
