import { AlertTriangle, CalendarClock, Clock } from "lucide-react";
import type { DragEvent } from "react";
import { Link } from "react-router-dom";

import { ScoreBadge } from "@/components/inbox/ScoreBadge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatFullDate } from "@/lib/format";
import { daysInStatus, isStale, STALE_AFTER_DAYS, STATUS_LABEL } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import {
  APPLICATION_STATUSES,
  type Application,
  type ApplicationStatus,
} from "@/types/application";

/** "2026-12-20" → "20/12". Tách chuỗi thay vì new Date() để ngày không lệch theo múi giờ. */
function shortDate(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return `${day}/${month}`;
}

/** Tooltip ngày đầy đủ (ui-spec 3), cũng tách chuỗi vì lý do múi giờ như trên. */
function fullDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

interface ApplicationCardProps {
  app: Application;
  dragging: boolean;
  onDragStart: (event: DragEvent<HTMLElement>, id: number) => void;
  onDragEnd: () => void;
  onMove: (id: number, status: ApplicationStatus) => void;
}

export function ApplicationCard({
  app,
  dragging,
  onDragStart,
  onDragEnd,
  onMove,
}: ApplicationCardProps) {
  const title = app.job.title ?? "Chưa rõ vị trí";
  const company = app.job.company ?? "Chưa rõ công ty";
  const days = daysInStatus(app.status_changed_at);
  const stale = isStale(app);

  return (
    <article
      aria-label={`${title} – ${company}`}
      draggable
      onDragStart={(e) => onDragStart(e, app.id)}
      onDragEnd={onDragEnd}
      className={cn(
        "flex cursor-grab flex-col gap-2 rounded-lg border border-border bg-card p-3 transition-opacity active:cursor-grabbing",
        stale && "border-destructive/40",
        dragging && "opacity-50",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Link
            to={`/jobs/${app.job_id}`}
            // Kéo bắt đầu từ link thì trình duyệt kéo URL chứ không kéo thẻ → tắt kéo riêng link.
            draggable={false}
            className="line-clamp-2 text-sm font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {title}
          </Link>
          <p className="truncate text-xs text-muted-foreground">{company}</p>
        </div>
        <ScoreBadge score={app.job.final_score} />
      </div>

      <span
        className={cn(
          "inline-flex items-center gap-1 text-xs tabular-nums",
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
        {stale ? (
          <span className="sr-only"> — quá {STALE_AFTER_DAYS} ngày chưa cập nhật</span>
        ) : null}
      </span>

      {app.next_step ? (
        <p className="flex items-start gap-1 text-xs">
          <CalendarClock
            className="mt-px h-3.5 w-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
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
      ) : null}

      {/* Thay thế cho kéo thả: bàn phím, trình đọc màn hình và màn hình cảm ứng (HTML5 drag không chạy trên touch). */}
      <Select
        value={app.status}
        onValueChange={(value) => {
          // Radix trả string; tìm lại trong danh sách để có kiểu đúng mà không cần ép kiểu.
          const next = APPLICATION_STATUSES.find((s) => s === value);
          if (next) onMove(app.id, next);
        }}
      >
        <SelectTrigger className="h-10 text-xs md:h-8" aria-label={`Chuyển trạng thái: ${title}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {APPLICATION_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {STATUS_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </article>
  );
}
