import { Settings as SettingsIcon } from "lucide-react";

import { EmptyState } from "@/components/EmptyState";

export function SettingsPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Hồ sơ, trọng số chấm điểm, nguồn dữ liệu, giới hạn chi phí AI.
      </p>
      <EmptyState
        icon={SettingsIcon}
        title="Chưa có hồ sơ"
        description="Thiết lập hồ sơ (kỹ năng, lương mong muốn, địa điểm) để bắt đầu chấm điểm JD."
      />
    </div>
  );
}
