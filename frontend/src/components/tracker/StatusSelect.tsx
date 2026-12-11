import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { STATUS_LABEL } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import {
  APPLICATION_STATUSES,
  type Application,
  type ApplicationStatus,
} from "@/types/application";

interface StatusSelectProps {
  app: Application;
  /** Tên hiển thị của đơn, cho aria-label "Chuyển trạng thái: …". */
  title: string;
  onMove: (id: number, status: ApplicationStatus) => void;
  className?: string;
}

/** Đổi trạng thái không cần kéo: dùng ở thẻ Kanban (bàn phím, cảm ứng) và ở dạng bảng. */
export function StatusSelect({ app, title, onMove, className }: StatusSelectProps) {
  return (
    <Select
      value={app.status}
      onValueChange={(value) => {
        // Radix trả string; tìm lại trong danh sách để có kiểu đúng mà không cần ép kiểu.
        const next = APPLICATION_STATUSES.find((s) => s === value);
        if (next && next !== app.status) onMove(app.id, next);
      }}
    >
      <SelectTrigger
        className={cn("h-10 text-xs md:h-8", className)}
        aria-label={`Chuyển trạng thái: ${title}`}
      >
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
  );
}
