import { CalendarClock, CalendarX2 } from "lucide-react";
import { Link } from "react-router-dom";

import { ChartCard } from "@/components/market/ChartCard";
import { Button } from "@/components/ui/button";
import { useApplications } from "@/hooks/useApplications";
import { cn } from "@/lib/utils";
import { fullDate } from "@/lib/tracker";
import { shortDayLabel, TODO_DAYS, upcomingTodos } from "@/lib/today";

/** "Việc cần làm" (ui-spec 4.1): bước tiếp theo của các đơn có hạn trong 7 ngày tới (+ quá hạn). */
export function TodoList({ today }: { today: string }) {
  const apps = useApplications();
  const todos = apps.isSuccess ? upcomingTodos(apps.data, today) : [];

  return (
    <ChartCard
      title="Việc cần làm"
      description={`Bước tiếp theo trong ${TODO_DAYS} ngày tới, từ Tracker`}
      state={apps}
      errorMessage="Không tải được việc cần làm."
      skeletonClassName="h-28"
    >
      {todos.length === 0 ? (
        <div className="flex flex-col items-start gap-2 text-sm">
          <p className="flex items-center gap-2 text-muted-foreground">
            <CalendarX2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Không có việc nào trong {TODO_DAYS} ngày tới.
          </p>
          <Button asChild variant="outline" size="sm" className="h-10 sm:h-9">
            <Link to="/tracker">Mở Tracker</Link>
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {todos.map(({ app, overdue }) => {
            const date = app.next_date ?? today;
            return (
              <li key={app.id} className="flex items-start gap-2.5">
                <CalendarClock
                  className={cn("mt-0.5 h-4 w-4 shrink-0", overdue ? "text-destructive" : "text-muted-foreground")}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium">{app.next_step ?? "Bước tiếp theo"}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[app.job.title ?? "Không rõ vị trí", app.job.company].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 text-xs tabular-nums",
                    overdue ? "font-medium text-destructive" : "text-muted-foreground",
                  )}
                  title={fullDate(date)}
                >
                  {overdue ? "Quá hạn · " : ""}
                  {shortDayLabel(date)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </ChartCard>
  );
}
