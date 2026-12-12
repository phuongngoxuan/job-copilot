import { BookOpen } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/EmptyState";

export function StoriesPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Câu chuyện STAR dùng để chuẩn bị phỏng vấn.
      </p>
      <EmptyState
        icon={BookOpen}
        title="Chưa có câu chuyện nào"
        description="Viết câu chuyện STAR đầu tiên để dùng khi chuẩn bị phỏng vấn."
        actionLabel="Viết câu chuyện"
        onAction={() => toast.info("Trình soạn câu chuyện sẽ có ở bản sau")}
      />
    </div>
  );
}
