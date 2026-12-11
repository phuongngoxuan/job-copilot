import { formatShare } from "@/lib/market";
import type { LearnNext } from "@/types/stats";

/** Thẻ "Nên học tiếp" (ui-spec 4.6): 3 kỹ năng thiếu hay gặp nhất, kèm % JD điểm ≥ 65 cần nó. */
export function LearnNextList({ data }: { data: LearnNext }) {
  if (data.items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Bạn đã có mọi kỹ năng hay gặp trong khoảng này — không có gì cần học thêm.
      </p>
    );
  }
  const noHighScore = data.items.every((i) => i.high_score_share === null);
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-3">
        {data.items.map((item, index) => (
          <li key={item.skill} className="flex items-start gap-3">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{item.skill}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatShare(item.share)} JD yêu cầu ({item.count} JD)
              </p>
            </div>
            {item.high_score_share === null ? null : (
              <div className="shrink-0 text-right">
                <p className="text-lg font-semibold leading-none tabular-nums">
                  {formatShare(item.high_score_share)}
                </p>
                <p className="text-xs text-muted-foreground">JD điểm ≥ 65</p>
              </div>
            )}
          </li>
        ))}
      </ol>
      {noHighScore ? (
        // null không phải 0%: chưa có JD nào đủ điểm để so, nói rõ thay vì hiện số gây hiểu nhầm.
        <p className="text-xs text-muted-foreground">
          Hiện chưa có JD điểm ≥ 65 nên chưa tính được mức độ cần thiết trong JD hợp với bạn.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Tính trên {data.high_score_jobs} JD điểm ≥ 65.
        </p>
      )}
    </div>
  );
}
