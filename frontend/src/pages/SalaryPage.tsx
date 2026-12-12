import { RefreshCw, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/EmptyState";
import { ChartCard } from "@/components/market/ChartCard";
import { MyMarketRateCard } from "@/components/salary/MyMarketRateCard";
import { SalaryLevelChart } from "@/components/salary/SalaryLevelChart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/hooks/useProfile";
import { useMyMarketRate, useSalaryFilters, useSalaryStats } from "@/hooks/useSalaryStats";

const SKILL_DEBOUNCE_MS = 400;

function SkillFilter({ value, onChange }: { value: string; onChange: (skill: string) => void }) {
  // Giống ô vai trò ở Thị trường: giữ bản nháp, chỉ đẩy vào URL khi ngừng gõ.
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (draft.trim() === value) return;
    const timer = setTimeout(() => onChange(draft), SKILL_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft, value, onChange]);
  // URL đổi từ nơi khác (nút "Xoá bộ lọc kỹ năng", back/forward) → ô nhập theo.
  useEffect(() => {
    setDraft((d) => (d.trim() === value ? d : value));
  }, [value]);

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Kỹ năng</span>
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="vd. python, react"
        maxLength={100}
        className="h-10 w-48 sm:h-9"
      />
    </label>
  );
}

export function SalaryPage() {
  const { filters, setFilters } = useSalaryFilters();
  const salary = useSalaryStats(filters.skill);
  const rate = useMyMarketRate(filters.level);
  const profile = useProfile();
  // Ổn định tham chiếu: SkillFilter đặt hàm này vào deps của effect debounce.
  const setSkill = useCallback((skill: string) => setFilters({ skill }), [setFilters]);
  // Profile lỗi không chặn trang: chỉ mất vạch/so sánh lương mong muốn.
  const expect = profile.data?.salary_expect_min ?? null;

  let chart;
  if (salary.isPending) {
    chart = (
      <div
        aria-busy="true"
        className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 lg:col-span-2"
      >
        <span className="sr-only">Đang tải số liệu lương…</span>
        <Skeleton className="h-5 w-32" />
        {/* Cùng hình với các hàng level (nhãn + bar + dòng số) để không nhảy layout khi có dữ liệu. */}
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-48" />
          </div>
        ))}
      </div>
    );
  } else if (salary.isError) {
    chart = (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-6 py-12 text-center lg:col-span-2"
      >
        <p className="font-medium">Không tải được số liệu lương</p>
        <p className="text-sm text-muted-foreground">{salary.error.message}</p>
        <Button variant="outline" onClick={() => void salary.refetch()}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  } else if (salary.data.overall.n === 0) {
    chart = (
      <div className="flex lg:col-span-2">
        {filters.skill ? (
          <EmptyState
            icon={Wallet}
            title={`Không có JD có lương nào yêu cầu “${filters.skill}”`}
            description="Thử kỹ năng khác hoặc xem lương của mọi JD."
            actionLabel="Xoá bộ lọc kỹ năng"
            onAction={() => setFilters({ skill: "" })}
          />
        ) : (
          <EmptyState
            icon={Wallet}
            title="Chưa đủ dữ liệu lương"
            description="Thêm JD có ghi lương vào Inbox — khoảng lương theo level sẽ tự tổng hợp ở đây."
            action={
              <Button asChild>
                <Link to="/jobs">Mở Inbox</Link>
              </Button>
            }
          />
        )}
      </div>
    );
  } else {
    const data = salary.data;
    chart = (
      <ChartCard
        title="Lương theo level"
        description={`Triệu VND/tháng · chỉ JD có lương cụ thể${data.skill ? ` · yêu cầu ${data.skill}` : ""}`}
        state={salary}
        className="lg:col-span-2"
      >
        <SalaryLevelChart bands={[data.overall, ...data.levels]} expect={expect} />
      </ChartCard>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SkillFilter value={filters.skill} onChange={setSkill} />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {chart}
        <MyMarketRateCard
          level={filters.level}
          onLevelChange={(level) => setFilters({ level })}
          state={rate}
          expect={expect}
        />
      </div>
    </div>
  );
}
