import { KanbanSquare, RefreshCw, Table2 } from "lucide-react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/EmptyState";
import { ApplicationTable } from "@/components/tracker/ApplicationTable";
import { FunnelStrip } from "@/components/tracker/FunnelStrip";
import { KanbanBoard } from "@/components/tracker/KanbanBoard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApplications, useMoveApplication } from "@/hooks/useApplications";
import { useTrackerView } from "@/hooks/useTrackerView";
import { parseTrackerView, STALE_AFTER_DAYS } from "@/lib/tracker";
import type { ApplicationStatus } from "@/types/application";

function LoadingTable() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true">
      <span className="sr-only">Đang tải đơn ứng tuyển…</span>
      {Array.from({ length: 5 }, (_, row) => (
        <Skeleton key={row} className="h-11 w-full" />
      ))}
    </div>
  );
}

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
  const [view, setView] = useTrackerView();
  const onMove = (id: number, status: ApplicationStatus) => move.mutate({ id, status });

  // Skeleton đúng hình (ui-spec 3): theo kiểu hiển thị đã nhớ, không luôn là Kanban.
  if (query.isPending) return view === "table" ? <LoadingTable /> : <LoadingBoard />;

  if (query.isError) {
    return (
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
  }

  if (query.data.length === 0) {
    return (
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
  }

  return (
    // Phễu + toggle chỉ hiện khi đã có đơn: với 0 đơn, phễu toàn số 0 chỉ là nhiễu cạnh empty state.
    <div className="flex h-full flex-col gap-4">
      <FunnelStrip />
      <Tabs
        value={view}
        onValueChange={(value) => setView(parseTrackerView(value))}
        className="flex-1"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-sm text-muted-foreground">
            {view === "kanban" ? (
              <>
                {/* Kéo thả HTML5 không chạy trên màn hình cảm ứng → mobile hướng dẫn dùng ô chọn. */}
                <span className="hidden md:inline">Kéo thẻ sang cột khác để đổi trạng thái.</span>
                <span className="md:hidden">
                  Vuốt ngang để xem các cột; đổi trạng thái bằng ô chọn trên thẻ.
                </span>{" "}
              </>
            ) : null}
            {view === "kanban" ? "Thẻ viền đỏ" : "Số ngày màu đỏ"}: quá {STALE_AFTER_DAYS} ngày
            chưa cập nhật.
          </p>
          {/* Mobile: tab cao ≥ 40px cho dễ chạm. */}
          <TabsList aria-label="Kiểu hiển thị" className="h-12 sm:h-10 [&>*]:h-10 sm:[&>*]:h-auto">
            <TabsTrigger value="kanban">
              <KanbanSquare className="h-4 w-4" aria-hidden="true" />
              Kanban
            </TabsTrigger>
            <TabsTrigger value="table">
              <Table2 className="h-4 w-4" aria-hidden="true" />
              Bảng
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="kanban" className="flex flex-1 flex-col">
          <KanbanBoard applications={query.data} onMove={onMove} />
        </TabsContent>
        <TabsContent value="table">
          <ApplicationTable applications={query.data} onMove={onMove} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
