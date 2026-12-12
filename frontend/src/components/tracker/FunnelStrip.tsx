import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApplicationFunnel } from "@/hooks/useApplications";
import { formatConversion, STATUS_DOT, STATUS_LABEL } from "@/lib/tracker";
import { cn } from "@/lib/utils";

const VI_NUMBER = new Intl.NumberFormat("vi-VN");

/**
 * Phễu mini Saved → Offer (ui-spec 4.5). Số lấy nguyên từ API, không đếm lại từ danh sách thẻ:
 * backend đếm "bước xa nhất từng đạt" theo lịch sử event, thứ client không có.
 * Lỗi phễu không chặn bảng bên dưới — chỉ báo gọn trong chỗ của phễu.
 */
export function FunnelStrip() {
  const query = useApplicationFunnel();

  if (query.isPending) {
    return (
      <div className="flex shrink-0 gap-2 overflow-hidden sm:grid sm:grid-cols-5" aria-busy="true">
        <span className="sr-only">Đang tải phễu ứng tuyển…</span>
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-[76px] w-24 shrink-0 sm:w-auto" />
        ))}
      </div>
    );
  }

  if (query.isError) {
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
      >
        <span>Không tải được phễu ứng tuyển.</span>
        <Button variant="ghost" size="sm" onClick={() => void query.refetch()}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  }

  return (
    // < 640px: 5 ô chia đều chỉ còn ~60px, nhãn "Phỏng vấn" bị cắt → cuộn ngang, ô rộng cố định
    // 96px để ở 375px ô thứ 4 lộ một phần — báo hiệu còn bước phía sau.
    // tabIndex: vùng cuộn không có phần tử focus được bên trong → phải tự nhận focus thì
    // người dùng bàn phím mới cuộn tới ô "Offer" được (axe scrollable-region-focusable).
    <ol
      aria-label="Phễu ứng tuyển"
      tabIndex={0}
      // shrink-0: trang là flex cột; vùng cuộn có min-height 0 nên bị ép dẹt khi danh sách dài.
      className="-mx-4 flex shrink-0 snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:mx-0 sm:grid sm:grid-cols-5 sm:px-0 sm:pb-0"
    >
      {query.data.stages.map((stage) => {
        const rate = formatConversion(stage.conversion_rate);
        return (
          <li
            key={stage.status}
            // relative: span sr-only (absolute) phải bám vào ô; không thì ô đang khuất trong vùng
            // cuộn ngang đẩy nó ra ngoài, làm cả trang cuộn ngang trên mobile.
            className="relative flex w-24 min-w-0 shrink-0 snap-start flex-col gap-1 rounded-lg border border-border bg-card p-3 sm:w-auto"
          >
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT[stage.status])}
                aria-hidden="true"
              />
              <span className="truncate">{STATUS_LABEL[stage.status]}</span>
            </span>
            <span className="text-xl font-semibold leading-none tabular-nums">
              {VI_NUMBER.format(stage.reached)}
            </span>
            <span className="truncate text-xs text-muted-foreground tabular-nums">
              {rate === null ? (
                // Giữ chiều cao bằng các ô khác; bước đầu không có bước trước để so.
                <span aria-hidden="true">&nbsp;</span>
              ) : (
                <>
                  {rate}
                  <span className="hidden lg:inline"> từ bước trước</span>
                  <span className="sr-only lg:hidden"> từ bước trước</span>
                </>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
