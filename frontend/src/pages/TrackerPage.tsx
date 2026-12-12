import { KanbanSquare, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/EmptyState";
import { KanbanBoard } from "@/components/tracker/KanbanBoard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApplications, useMoveApplication } from "@/hooks/useApplications";
import { STALE_AFTER_DAYS } from "@/lib/tracker";

function LoadingBoard() {
  return (
    <div className="flex gap-4 overflow-hidden" aria-busy="true">
      <span className="sr-only">Đang tải đơn ứng tuyển…</span>
      {Array.from({ length: 4 }, (_, col) => (
        <div
          key={col}
          className="flex w-[85vw] shrink-0 flex-col gap-2 rounded-lg border border-border p-2 sm:w-60"
        >
          <Skeleton className="h-5 w-24" />
          {Array.from({ length: 2 }, (_, row) => (
            <Skeleton key={row} className="h-32 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function TrackerPage() {
  const query = useApplications();
  const move = useMoveApplication();

  let body;
  if (query.isPending) {
    body = <LoadingBoard />;
  } else if (query.isError) {
    body = (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
      >
        <p className="font-medium">Không tải được đơn ứng tuyển</p>
        <p className="text-sm text-muted-foreground">
          Máy chủ gặp lỗi hoặc mất kết nối. Thử lại sau ít phút.
        </p>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Chi tiết</summary>
          {query.error.message}
        </details>
        <Button variant="outline" onClick={() => void query.refetch()}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon={KanbanSquare}
        title="Chưa có đơn ứng tuyển nào"
        description="Đơn ứng tuyển sẽ hiện ở đây khi bạn bắt đầu theo dõi một JD. Xem Inbox để chọn JD đáng apply."
        action={
          <Button asChild>
            <Link to="/jobs">Mở Inbox</Link>
          </Button>
        }
      />
    );
  } else {
    body = (
      <KanbanBoard applications={query.data} onMove={(id, status) => move.mutate({ id, status })} />
    );
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {/* Kéo thả HTML5 không chạy trên màn hình cảm ứng → mobile hướng dẫn dùng ô chọn. */}
        <span className="hidden md:inline">Kéo thẻ sang cột khác để đổi trạng thái.</span>
        <span className="md:hidden">
          Vuốt ngang để xem các cột; đổi trạng thái bằng ô chọn trên thẻ.
        </span>{" "}
        Thẻ viền đỏ: quá {STALE_AFTER_DAYS} ngày chưa cập nhật.
      </p>
      {body}
    </div>
  );
}
