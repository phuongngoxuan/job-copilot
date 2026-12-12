import type { DragEvent } from "react";
import { Link } from "react-router-dom";

import { ScoreBadge } from "@/components/inbox/ScoreBadge";
import { NextStep } from "@/components/tracker/NextStep";
import { StatusAge } from "@/components/tracker/StatusAge";
import { StatusSelect } from "@/components/tracker/StatusSelect";
import { isStale } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { Application, ApplicationStatus } from "@/types/application";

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

  return (
    <article
      aria-label={`${title} – ${company}`}
      draggable
      onDragStart={(e) => onDragStart(e, app.id)}
      onDragEnd={onDragEnd}
      className={cn(
        "flex cursor-grab flex-col gap-2 rounded-lg border border-border bg-card p-3 transition-opacity active:cursor-grabbing",
        isStale(app) && "border-destructive/40",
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

      <StatusAge app={app} />
      <NextStep app={app} />

      {/* Thay thế cho kéo thả: bàn phím, trình đọc màn hình và màn hình cảm ứng (HTML5 drag không chạy trên touch). */}
      <StatusSelect app={app} title={title} onMove={onMove} />
    </article>
  );
}
