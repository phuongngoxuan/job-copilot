import { KanbanSquare } from "lucide-react";

import { EmptyState } from "@/components/EmptyState";

export function TrackerPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Theo dõi tiến trình ứng tuyển theo 7 trạng thái.
      </p>
      <EmptyState
        icon={KanbanSquare}
        title="Chưa có đơn ứng tuyển nào"
        description="Lưu một JD từ Inbox để bắt đầu theo dõi tại đây."
      />
    </div>
  );
}
