import { Mic } from "lucide-react";

import { EmptyState } from "@/components/EmptyState";

export function MockInterviewPage() {
  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Luyện trả lời phỏng vấn bằng giọng nói.
      </p>
      <EmptyState
        icon={Mic}
        title="Chưa có buổi luyện tập nào"
        description="Chuẩn bị phỏng vấn cho một JD trước, sau đó bắt đầu mock interview."
      />
    </div>
  );
}
