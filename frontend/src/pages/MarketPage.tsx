import { RefreshCw, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/EmptyState";
import { ChartCard } from "@/components/market/ChartCard";
import { LearnNextList } from "@/components/market/LearnNextList";
import { ShareBars } from "@/components/market/ShareBars";
import { SkillTrendChart } from "@/components/market/SkillTrendChart";
import { WorkModeDonut } from "@/components/market/WorkModeDonut";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCategoryStats,
  useLearnNext,
  useMarketFilters,
  useSkillStats,
  useSkillTrend,
} from "@/hooks/useMarketStats";
import {
  COMPANY_TYPE_LABELS,
  defaultTrendSlots,
  parseWeeks,
  toggleTrendSkill,
  WEEK_OPTIONS,
  type TrendSlots,
} from "@/lib/market";
import type { MarketFilters } from "@/types/stats";

const ROLE_DEBOUNCE_MS = 400;

function FilterBar({
  filters,
  setFilters,
}: {
  filters: MarketFilters;
  setFilters: (patch: Partial<MarketFilters>) => void;
}) {
  // Gõ vai trò không gọi API mỗi ký tự: giữ bản nháp, chỉ đẩy vào URL khi ngừng gõ.
  const [role, setRole] = useState(filters.role);
  useEffect(() => {
    if (role.trim() === filters.role) return;
    const timer = setTimeout(() => setFilters({ role }), ROLE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [role, filters.role, setFilters]);
  // URL đổi từ nơi khác (nút "Xoá bộ lọc vai trò", back/forward) → ô nhập theo, không thì
  // bản nháp cũ sẽ ghi đè lại URL sau 400ms.
  useEffect(() => {
    setRole((draft) => (draft.trim() === filters.role ? draft : filters.role));
  }, [filters.role]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Tabs value={String(filters.weeks)} onValueChange={(v) => setFilters({ weeks: parseWeeks(v) })}>
        <TabsList aria-label="Khoảng thời gian">
          {WEEK_OPTIONS.map((w) => (
            <TabsTrigger key={w} value={String(w)}>
              {w} tuần
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Vai trò</span>
        <Input
          value={role}
          onChange={(e) => setRole(e.target.value)}
          placeholder="vd. backend, python"
          maxLength={100}
          className="h-10 w-48 sm:h-9"
        />
      </label>
    </div>
  );
}

function LoadingGrid() {
  return (
    <div className="grid gap-4 lg:grid-cols-3" aria-busy="true">
      <span className="sr-only">Đang tải số liệu thị trường…</span>
      <Skeleton className="h-96 lg:col-span-2 lg:row-span-2" />
      <Skeleton className="h-44" />
      <Skeleton className="h-44" />
    </div>
  );
}

export function MarketPage() {
  const { filters, setFilters } = useMarketFilters();
  const skills = useSkillStats(filters);
  const workMode = useCategoryStats("work-mode", filters);
  const companyType = useCategoryStats("company-type", filters);
  const learnNext = useLearnNext(filters);

  const topSkills = skills.data?.skills.map((s) => s.skill) ?? [];
  const [picked, setPicked] = useState<TrendSlots | null>(null);
  // Chưa tự chọn thì theo top 5 của bộ lọc hiện tại. Đã tự chọn thì giữ nguyên khi đổi bộ lọc:
  // người dùng đang theo dõi các kỹ năng đó và muốn so sánh chúng qua các khoảng thời gian/vai trò.
  const slots = picked ?? defaultTrendSlots(topSkills);
  const trend = useSkillTrend(
    filters,
    slots.filter((s): s is string => s !== null),
  );

  let content;
  if (skills.isPending) {
    content = <LoadingGrid />;
  } else if (skills.isError) {
    content = (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
      >
        <p className="font-medium">Không tải được số liệu thị trường</p>
        <p className="text-sm text-muted-foreground">{skills.error.message}</p>
        <Button variant="outline" onClick={() => void skills.refetch()}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  } else if (skills.data.total_jobs === 0) {
    content = filters.role ? (
      <EmptyState
        icon={TrendingUp}
        title="Không có JD nào khớp bộ lọc"
        description={`Chưa có JD nào có “${filters.role}” trong tiêu đề trong ${filters.weeks} tuần qua.`}
        actionLabel="Xoá bộ lọc vai trò"
        onAction={() => setFilters({ role: "" })}
      />
    ) : (
      <EmptyState
        icon={TrendingUp}
        title="Chưa đủ dữ liệu thị trường"
        description="Thêm JD vào Inbox — số liệu kỹ năng và hình thức làm việc sẽ tự tổng hợp ở đây."
        action={
          <Button asChild>
            <Link to="/jobs">Mở Inbox</Link>
          </Button>
        }
      />
    );
  } else {
    const data = skills.data;
    content = (
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          title="Top kỹ năng được yêu cầu"
          description={`${data.total_jobs} JD trong ${data.weeks} tuần · % JD có yêu cầu kỹ năng`}
          state={skills}
          className="lg:col-span-2 lg:row-span-2"
        >
          <ShareBars
            label="Top kỹ năng được yêu cầu"
            items={data.skills.map((s) => ({
              key: s.skill,
              label: s.skill,
              count: s.count,
              share: s.share,
              note: s.owned ? "Đã có" : undefined,
              barClassName: s.owned ? "bg-chart-3" : "bg-chart-1",
            }))}
          />
        </ChartCard>
        <ChartCard title="Nên học tiếp" description="Kỹ năng thiếu hay gặp nhất" state={learnNext}>
          {learnNext.data ? <LearnNextList data={learnNext.data} /> : null}
        </ChartCard>
        <ChartCard title="Hình thức làm việc" state={workMode} skeletonClassName="h-32">
          {workMode.data ? <WorkModeDonut data={workMode.data} /> : null}
        </ChartCard>
        <ChartCard
          title="Xu hướng theo tuần"
          description="% JD mỗi tuần yêu cầu kỹ năng, chọn tối đa 5"
          // Chưa chọn kỹ năng nào thì query bị tắt (luôn pending) — không phải đang tải.
          state={{ ...trend, isPending: trend.isPending && trend.fetchStatus !== "idle" }}
          className="lg:col-span-2"
        >
          <SkillTrendChart
            options={topSkills}
            slots={slots}
            onToggle={(skill) => setPicked(toggleTrendSkill(slots, skill))}
            data={trend.data}
          />
        </ChartCard>
        <ChartCard title="Loại công ty" state={companyType}>
          {companyType.data ? (
            <ShareBars
              label="Loại công ty"
              scale="whole"
              items={companyType.data.items.map((i) => ({
                key: i.value,
                label: COMPANY_TYPE_LABELS[i.value] ?? i.value,
                count: i.count,
                share: i.share,
                // Màu trung tính: loại công ty không mang nghĩa "đã có/chưa có" như top kỹ năng.
                barClassName: "bg-muted-foreground/60",
              }))}
            />
          ) : null}
        </ChartCard>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <FilterBar filters={filters} setFilters={setFilters} />
      {content}
    </div>
  );
}
