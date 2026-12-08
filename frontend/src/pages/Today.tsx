import { Sparkles } from "lucide-react";

import { EmptyState } from "@/components/EmptyState";

export function TodayPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Tổng quan JD mới và việc cần làm hôm nay.
      </p>
      <EmptyState
        icon={Sparkles}
        title="Chưa có dữ liệu hôm nay"
        description="Khi có JD mới từ Inbox, tổng quan sẽ hiện ở đây."
      />
    </div>
  );
}
