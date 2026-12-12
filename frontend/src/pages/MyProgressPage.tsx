import { RefreshCw } from "lucide-react";

import { KpiCard } from "@/components/progress/KpiCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useKpis } from "@/hooks/useKpis";
import { shortDate } from "@/lib/tracker";

const LIST_LABEL = "Chỉ số của tôi";
const GRID = "grid gap-4 md:grid-cols-2 xl:grid-cols-3";
const KPI_COUNT = 12;

/** Tiến độ của tôi (ui-spec 4.11): app có thật sự giúp tìm việc không — 12 KPI của design.md mục 16. */
export function MyProgressPage() {
  const kpis = useKpis();

  let content;
  if (kpis.isPending) {
    content = (
      <ul aria-label={LIST_LABEL} aria-busy="true" className={GRID}>
        {Array.from({ length: KPI_COUNT }, (_, i) => (
          <li key={i} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
            <Skeleton className="h-4 w-40" />
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-9 w-24" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-8 w-[120px]" />
          </li>
        ))}
      </ul>
    );
  } else if (kpis.isError) {
    content = (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
      >
        <p className="font-medium">Không tải được chỉ số tiến độ</p>
        <p className="text-sm text-muted-foreground">{kpis.error.message}</p>
        <Button variant="outline" onClick={() => void kpis.refetch()}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  } else {
    const { weeks, items } = kpis.data;
    content = (
      <>
        {weeks.length > 0 ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            Sparkline: {weeks.length} tuần, từ tuần {shortDate(weeks[0] ?? "")} đến tuần{" "}
            {shortDate(weeks[weeks.length - 1] ?? "")}.
          </p>
        ) : null}
        <ul aria-label={LIST_LABEL} className={GRID}>
          {items.map((item) => (
            <KpiCard key={item.key} item={item} weeks={weeks} />
          ))}
        </ul>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Mỗi tuần, app giúp bạn quyết định apply nhanh hơn, đúng hơn và phỏng vấn tốt hơn tuần trước.
        “Chưa đủ dữ liệu” nghĩa là chưa có đủ mẫu để tin con số; “Chưa đo được” nghĩa là app chưa có
        tính năng thu thập số đó.
      </p>
      {content}
    </div>
  );
}
