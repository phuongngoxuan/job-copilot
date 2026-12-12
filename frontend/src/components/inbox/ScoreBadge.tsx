import { scoreBand } from "@/lib/format";
import { cn } from "@/lib/utils";

// Badge điểm phù hợp: màu theo thang ui-spec 2.2, số dùng tabular-nums để cột thẳng hàng.
export function ScoreBadge({ score, className }: { score: number | null; className?: string }) {
  const band = scoreBand(score);
  return (
    <span
      className={cn(
        "inline-flex h-7 min-w-10 items-center justify-center rounded-md border px-1.5 text-sm font-semibold tabular-nums",
        band.className,
        className,
      )}
      title={band.label}
      aria-label={score === null ? band.label : `Điểm ${score} – ${band.label}`}
    >
      {score ?? "—"}
    </span>
  );
}
