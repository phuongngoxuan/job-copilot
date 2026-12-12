import { formatShare } from "@/lib/market";
import { cn } from "@/lib/utils";

export interface ShareBarItem {
  key: string;
  label: string;
  count: number;
  share: number;
  /** Chữ phụ cạnh nhãn (vd. "Đã có"): màu không bao giờ là cách mã hoá duy nhất. */
  note?: string;
  barClassName: string;
}

interface ShareBarsProps {
  label: string;
  items: ShareBarItem[];
  /**
   * "max": thang theo cột cao nhất (top kỹ năng — một JD có nhiều kỹ năng, tổng > 100%).
   * "whole": thang 100% cho các phần của một tổng (loại công ty), để 40% không trông như 100%.
   */
  scale?: "max" | "whole";
}

/**
 * Bar ngang dạng danh sách HTML (ui-spec 4.6): nhãn và số luôn hiện bằng chữ nên đọc được
 * không cần hover, màn hình hẹp tự xuống dòng, trình đọc màn hình đọc như một danh sách.
 */
export function ShareBars({ label, items, scale = "max" }: ShareBarsProps) {
  // "max": top 1 chỉ 30% thì mọi bar vẫn đủ dài để so. "whole": mốc 100% là hết ray.
  const max = scale === "whole" ? 1 : Math.max(...items.map((i) => i.share), 0);
  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-1 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 truncate">
              {item.label}
              {item.note ? (
                <span className="ml-2 text-xs text-muted-foreground">{item.note}</span>
              ) : null}
            </span>
            <span className="shrink-0 tabular-nums">
              <span className="font-medium">{formatShare(item.share)}</span>
              <span className="ml-1.5 text-xs text-muted-foreground">{item.count} JD</span>
            </span>
          </div>
          <div
            className={cn("h-2 w-full", scale === "whole" && "rounded-sm bg-muted")}
            aria-hidden="true"
          >
            <div
              className={cn("h-full rounded-r-sm", item.barClassName)}
              style={{ width: max > 0 ? `${(item.share / max) * 100}%` : 0 }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
