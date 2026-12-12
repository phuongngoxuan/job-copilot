import { RefreshCw } from "lucide-react";
import { useId, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface ChartCardProps {
  title: string;
  description?: ReactNode;
  /** Trạng thái của query riêng thẻ này: một biểu đồ lỗi không làm hỏng cả trang. */
  state: { isPending: boolean; isError: boolean; refetch: () => unknown };
  skeletonClassName?: string;
  className?: string;
  /** Điều khiển cạnh tiêu đề (vd. chọn level): vẫn hiện khi thẻ đang tải/lỗi để đổi được lựa chọn. */
  action?: ReactNode;
  /** Thẻ không phải biểu đồ (danh sách ở trang Hôm nay) thì nói đúng thứ không tải được. */
  errorMessage?: string;
  children: ReactNode;
}

export function ChartCard({
  title,
  description,
  state,
  skeletonClassName = "h-48",
  className,
  action,
  errorMessage = "Không tải được biểu đồ này.",
  children,
}: ChartCardProps) {
  const titleId = useId();
  let body: ReactNode = children;
  if (state.isPending) {
    body = (
      <div aria-busy="true">
        <span className="sr-only">Đang tải…</span>
        <Skeleton className={cn("w-full", skeletonClassName)} />
      </div>
    );
  } else if (state.isError) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        <span>{errorMessage}</span>
        <Button
          variant="outline"
          size="sm"
          className="h-10 sm:h-9"
          onClick={() => void state.refetch()}
        >
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  }
  return (
    <section
      aria-labelledby={titleId}
      className={cn("flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4", className)}
    >
      <div>
        <h2 id={titleId} className="text-base font-semibold">
          {title}
        </h2>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      </div>
      {action}
      {body}
    </section>
  );
}
