import { AlertTriangle, Clock } from "lucide-react";

import { formatFullDate } from "@/lib/format";
import { daysInStatus, isStale, STALE_AFTER_DAYS } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { Application } from "@/types/application";

/** "N ngày" ở trạng thái hiện tại, đỏ + icon cảnh báo khi quá 14 ngày (ui-spec 4.5). */
export function StatusAge({ app }: { app: Application }) {
  const days = daysInStatus(app.status_changed_at);
  const stale = isStale(app);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap text-xs tabular-nums",
        stale ? "font-medium text-destructive" : "text-muted-foreground",
      )}
      title={`Ở trạng thái này từ ${formatFullDate(app.status_changed_at)}`}
    >
      {stale ? (
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {days === 0 ? "Hôm nay" : `${days} ngày`}
      {stale ? <span className="sr-only"> — quá {STALE_AFTER_DAYS} ngày chưa cập nhật</span> : null}
    </span>
  );
}
