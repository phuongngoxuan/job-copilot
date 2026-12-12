import { useState, type DragEvent } from "react";

import { ApplicationCard } from "@/components/tracker/ApplicationCard";
import { groupByStatus, STATUS_DOT, STATUS_LABEL } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import {
  APPLICATION_STATUSES,
  type Application,
  type ApplicationStatus,
} from "@/types/application";

// Kéo thả bằng HTML5 Drag and Drop gốc của trình duyệt thay cho @dnd-kit (ui-spec 2.1):
// không được cài thêm package trong lượt chạy tự động. Đủ cho chuột; bàn phím/cảm ứng dùng
// ô "Chuyển trạng thái" trên từng thẻ.
const DRAG_TYPE = "application/x-job-copilot-application";

interface KanbanBoardProps {
  applications: Application[];
  onMove: (id: number, status: ApplicationStatus) => void;
}

export function KanbanBoard({ applications, onMove }: KanbanBoardProps) {
  const groups = groupByStatus(applications);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [overStatus, setOverStatus] = useState<ApplicationStatus | null>(null);

  const startDrag = (event: DragEvent<HTMLElement>, id: number) => {
    event.dataTransfer.setData(DRAG_TYPE, String(id));
    event.dataTransfer.effectAllowed = "move";
    setDraggingId(id);
  };

  const endDrag = () => {
    setDraggingId(null);
    setOverStatus(null);
  };

  const drop = (event: DragEvent<HTMLElement>, status: ApplicationStatus) => {
    event.preventDefault();
    const id = Number(event.dataTransfer.getData(DRAG_TYPE));
    endDrag();
    const app = applications.find((a) => a.id === id);
    // Thả lại đúng cột cũ không phải là đổi trạng thái: không PATCH, không sinh event thừa.
    if (app && app.status !== status) onMove(id, status);
  };

  return (
    <div
      className="-mx-4 flex flex-1 snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:snap-none md:px-0"
      aria-label="Bảng Kanban đơn ứng tuyển"
    >
      {APPLICATION_STATUSES.map((status) => {
        const cards = groups[status];
        const headingId = `tracker-col-${status}`;
        return (
          <section
            key={status}
            aria-labelledby={headingId}
            onDragOver={(e) => {
              // Chỉ nhận thẻ của chính bảng này (không nhận file/text kéo từ ngoài vào).
              if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (overStatus !== status) setOverStatus(status);
            }}
            onDragLeave={(e) => {
              // dragleave cũng bắn khi con trỏ đi vào thẻ con — chỉ bỏ highlight khi rời hẳn cột.
              const to = e.relatedTarget;
              if (!(to instanceof Node && e.currentTarget.contains(to))) setOverStatus(null);
            }}
            onDrop={(e) => drop(e, status)}
            className={cn(
              "flex w-[85vw] shrink-0 snap-start flex-col gap-2 rounded-lg border border-border bg-muted/40 p-2 transition-colors sm:w-60",
              overStatus === status && "border-primary bg-primary/5",
            )}
          >
            <h2 id={headingId} className="flex items-center gap-2 px-1 py-1 text-sm font-medium">
              <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[status])} aria-hidden="true" />
              {STATUS_LABEL[status]}
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                {cards.length}
              </span>
            </h2>
            {cards.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-2 py-6 text-center text-xs text-muted-foreground">
                {/* Cảm ứng không kéo được → mobile chỉ báo cột trống. */}
                <span className="hidden md:inline">Kéo thẻ vào đây</span>
                <span className="md:hidden">Chưa có đơn</span>
              </p>
            ) : (
              cards.map((app) => (
                <ApplicationCard
                  key={app.id}
                  app={app}
                  dragging={draggingId === app.id}
                  onDragStart={startDrag}
                  onDragEnd={endDrag}
                  onMove={onMove}
                />
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}
