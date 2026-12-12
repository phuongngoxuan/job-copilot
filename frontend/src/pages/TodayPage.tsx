import { LearnNextList } from "@/components/market/LearnNextList";
import { ChartCard } from "@/components/market/ChartCard";
import { KpiCards } from "@/components/today/KpiCards";
import { TodoList } from "@/components/today/TodoList";
import { TopJobs } from "@/components/today/TopJobs";
import { useLearnNext } from "@/hooks/useMarketStats";
import { DEFAULT_WEEKS } from "@/lib/market";
import { dayHeading, greeting, vnNow } from "@/lib/today";

// Hằng số ngoài component: object mới mỗi render sẽ làm đổi query key của useLearnNext.
const LEARN_NEXT_FILTERS = { weeks: DEFAULT_WEEKS, role: "" };

/** Hôm nay (ui-spec 4.1): "hôm nay có gì đáng apply" trong 3 giây — KPI, JD nên xem, việc cần làm. */
export function TodayPage() {
  const now = vnNow();
  const learnNext = useLearnNext(LEARN_NEXT_FILTERS);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-2xl font-semibold">
          {greeting(now.hour)} <span aria-hidden="true">👋</span>
        </h2>
        <p className="text-sm text-muted-foreground">{dayHeading(now.date)}</p>
      </div>
      <KpiCards />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <TopJobs className="lg:col-span-2" />
        <div className="flex min-w-0 flex-col gap-4">
          <TodoList today={now.date} />
          <ChartCard
            title="Kỹ năng thiếu hay gặp"
            description={`Trong JD ${DEFAULT_WEEKS} tuần gần nhất mà hồ sơ chưa có`}
            state={learnNext}
            errorMessage="Không tải được kỹ năng thiếu."
            skeletonClassName="h-32"
          >
            {learnNext.data ? <LearnNextList data={learnNext.data} /> : null}
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
