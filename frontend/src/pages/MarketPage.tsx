import { TrendingUp } from "lucide-react";

import { EmptyState } from "@/components/EmptyState";

export function MarketPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Xu hướng kỹ năng và hình thức làm việc từ các JD đã thu thập.
      </p>
      <EmptyState
        icon={TrendingUp}
        title="Chưa đủ dữ liệu thị trường"
        description="Cần thêm JD trong Inbox để tổng hợp xu hướng kỹ năng."
      />
    </div>
  );
}
