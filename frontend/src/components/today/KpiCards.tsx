import { CalendarCheck, Inbox, RefreshCw, Send, Star, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTodaySummary } from "@/hooks/useToday";

const LIST_LABEL = "Chỉ số hôm nay";
const GRID = "grid grid-cols-2 gap-4 lg:grid-cols-4";

interface KpiCardProps {
  to: string;
  icon: LucideIcon;
  value: ReactNode;
  label: string;
  children?: ReactNode;
}

function KpiCard({ to, icon: Icon, value, label, children }: KpiCardProps) {
  return (
    <li className="min-w-0">
      <Link
        to={to}
        className="flex h-full flex-col gap-2 rounded-lg border border-border bg-card p-4 transition-colors duration-150 ease-out hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-[2rem] font-semibold leading-none tabular-nums">{value}</span>
          <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </div>
        <span className="text-sm text-muted-foreground">{label}</span>
        {children}
      </Link>
    </li>
  );
}

/** 4 thẻ KPI đầu trang Hôm nay (ui-spec 4.1); click → trang tương ứng đã lọc sẵn. */
export function KpiCards() {
  const summary = useTodaySummary();

  if (summary.isPending) {
    return (
      <ul aria-label={LIST_LABEL} aria-busy="true" className={GRID}>
        {Array.from({ length: 4 }, (_, i) => (
          <li key={i} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
            <Skeleton className="h-8 w-14" />
            <Skeleton className="h-4 w-28" />
          </li>
        ))}
      </ul>
    );
  }
  if (summary.isError) {
    return (
      <ul aria-label={LIST_LABEL} className={GRID}>
        <li
          role="alert"
          className="col-span-full flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"
        >
          <span>Không tải được chỉ số hôm nay.</span>
          <Button variant="outline" size="sm" className="h-10 sm:h-9" onClick={() => void summary.refetch()}>
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Thử lại
          </Button>
        </li>
      </ul>
    );
  }

  const data = summary.data;
  const progress = Math.min(1, data.applied_this_week / data.apply_target_week);
  return (
    <ul aria-label={LIST_LABEL} className={GRID}>
      <KpiCard to="/jobs?new=1" icon={Inbox} value={data.new_since_yesterday} label="JD mới từ hôm qua" />
      <KpiCard
        to="/jobs?min_score=80&new=1&sort=-final_score"
        icon={Star}
        value={data.very_good}
        label="rất hợp (≥ 80)"
      />
      {/* Tracker chưa có bộ lọc theo trạng thái trong URL → mở bảng Kanban, cột Phỏng vấn tự thấy. */}
      <KpiCard to="/tracker" icon={CalendarCheck} value={data.upcoming_interviews} label="PV sắp tới" />
      <KpiCard
        to="/tracker"
        icon={Send}
        value={`${data.applied_this_week}/${data.apply_target_week}`}
        label="apply tuần này"
      >
        {/* Thanh tiến độ chỉ minh hoạ thêm; con số "5/10" ở trên mới là thông tin chính. */}
        <span className="mt-auto h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${progress * 100}%` }} />
        </span>
      </KpiCard>
    </ul>
  );
}
