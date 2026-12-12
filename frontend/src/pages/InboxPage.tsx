import { Inbox as InboxIcon } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/EmptyState";

export function InboxPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Danh sách JD đã thu thập, sắp theo điểm phù hợp.
      </p>
      <EmptyState
        icon={InboxIcon}
        title="Inbox đang trống"
        description="Thêm JD đầu tiên (dán text, URL, hoặc ảnh) để bắt đầu."
        actionLabel="Thêm JD"
        onAction={() => toast.info("Thêm JD sẽ có ở bản sau (T-016)")}
      />
    </div>
  );
}
