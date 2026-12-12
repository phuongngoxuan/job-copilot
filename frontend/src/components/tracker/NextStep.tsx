import { CalendarClock } from "lucide-react";

import { fullDate, shortDate } from "@/lib/tracker";
import type { Application } from "@/types/application";

/** "Bước tiếp theo · 20/12"; không có bước tiếp theo thì không render gì. */
export function NextStep({ app }: { app: Application }) {
  if (!app.next_step) return null;
  return (
    <p className="flex items-start gap-1 text-xs">
      <CalendarClock className="mt-px h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="line-clamp-2">
        {app.next_step}
        {app.next_date ? (
          <span className="text-muted-foreground tabular-nums" title={fullDate(app.next_date)}>
            {" "}
            · {shortDate(app.next_date)}
          </span>
        ) : null}
      </span>
    </p>
  );
}
