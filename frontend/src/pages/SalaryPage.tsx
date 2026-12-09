import { Wallet } from "lucide-react";

import { EmptyState } from "@/components/EmptyState";

export function SalaryPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Khoảng lương theo level, so với hồ sơ của bạn.
      </p>
      <EmptyState
        icon={Wallet}
        title="Chưa đủ dữ liệu lương"
        description="Cần thêm JD có thông tin lương để tổng hợp khoảng lương thị trường."
      />
    </div>
  );
}
