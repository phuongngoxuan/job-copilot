import { LineChart } from "lucide-react";

import { EmptyState } from "@/components/EmptyState";

export function MyProgressPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        KPI cá nhân: thời gian xử lý JD, phễu ứng tuyển, điểm mock interview.
      </p>
      <EmptyState
        icon={LineChart}
        title="Chưa có số liệu"
        description="Số liệu sẽ xuất hiện sau khi bạn dùng app vài ngày."
      />
    </div>
  );
}
