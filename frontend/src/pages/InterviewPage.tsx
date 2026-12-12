import { MessageSquare } from "lucide-react";

import { EmptyState } from "@/components/EmptyState";

export function InterviewPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Câu hỏi phỏng vấn gợi ý theo từng JD.
      </p>
      <EmptyState
        icon={MessageSquare}
        title="Chưa chọn JD để chuẩn bị"
        description="Mở một JD trong Inbox và chọn 'Chuẩn bị PV' để tạo câu hỏi."
      />
    </div>
  );
}
