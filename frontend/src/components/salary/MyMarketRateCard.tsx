import { AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";

import { ChartCard } from "@/components/market/ChartCard";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  bandLabel,
  compareExpectation,
  formatMillions,
  formatRange,
  RATE_LEVELS,
  type Expectation,
  type RateLevel,
} from "@/lib/salary";
import type { MyMarketRate } from "@/types/stats";

const LOW_CONFIDENCE_N = 15; // khớp LOW_CONFIDENCE_N ở backend salary_stats_service

const EXPECTATION_TEXT: Record<Expectation, string> = {
  below: "thấp hơn P25 thị trường — bạn có thể đòi cao hơn.",
  within: "nằm trong khoảng thị trường.",
  above: "cao hơn P75 — cần lý do mạnh (kỹ năng hiếm, kinh nghiệm) khi đàm phán.",
};

interface MyMarketRateCardProps {
  level: RateLevel;
  onLevelChange: (level: RateLevel) => void;
  state: {
    data: MyMarketRate | undefined;
    isPending: boolean;
    isError: boolean;
    refetch: () => unknown;
  };
  /** salary_expect_min của profile; null = chưa đặt. */
  expect: number | null;
}

function RateBody({ rate, expect }: { rate: MyMarketRate; expect: number | null }) {
  if (rate.profile_skills === 0) {
    return (
      <div className="flex flex-col items-start gap-2 text-sm">
        <p className="text-muted-foreground">
          Hồ sơ chưa có kỹ năng nào, nên chưa lọc được JD hợp với bạn.
        </p>
        <Button asChild size="sm" variant="outline">
          <Link to="/settings">Thêm kỹ năng</Link>
        </Button>
      </div>
    );
  }
  if (rate.n === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Chưa có JD {bandLabel(rate.level)} nào có lương mà bạn có ≥{" "}
        {Math.round(rate.min_skill_match * 100)}% kỹ năng yêu cầu. Thử level khác.
      </p>
    );
  }
  const comparison = compareExpectation(expect, rate);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-3xl font-semibold tabular-nums">{formatRange(rate)}</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          P50 {formatMillions(rate.p50)} · căn cứ {rate.n} JD
        </p>
      </div>
      {rate.low_confidence ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span>
            Ít dữ liệu: chỉ {rate.n} JD (cần ≥ {LOW_CONFIDENCE_N}) — coi đây là ước lượng thô.
          </span>
        </p>
      ) : null}
      {expect === null ? (
        <p className="text-sm text-muted-foreground">
          <Link to="/settings" className="text-primary underline-offset-4 hover:underline">
            Đặt lương mong muốn
          </Link>{" "}
          để so với thị trường.
        </p>
      ) : comparison ? (
        <p className="text-sm">
          Lương mong muốn <span className="font-medium tabular-nums">{formatMillions(expect)}</span>{" "}
          {EXPECTATION_TEXT[comparison]}
        </p>
      ) : null}
    </div>
  );
}

/** Thẻ "Giá thị trường của bạn" (ui-spec 4.7): JD cùng level, khớp ≥ 50% kỹ năng của profile. */
export function MyMarketRateCard({ level, onLevelChange, state, expect }: MyMarketRateCardProps) {
  return (
    <ChartCard
      title="Giá thị trường của bạn"
      description="JD cùng level mà bạn có ≥ 50% kỹ năng yêu cầu"
      state={state}
      skeletonClassName="h-28"
      // Mobile: thẻ của riêng bạn lên đầu — đó là câu trả lời chính của trang (ui-spec 1.1).
      className="order-first lg:order-none"
    >
      <div className="flex flex-col gap-4">
        <Select
          value={level}
          onValueChange={(value) => {
            const next = RATE_LEVELS.find((l) => l === value);
            if (next) onLevelChange(next);
          }}
        >
          <SelectTrigger className="h-10 w-40 sm:h-9" aria-label="Level của bạn">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RATE_LEVELS.map((l) => (
              <SelectItem key={l} value={l}>
                {bandLabel(l)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {state.data ? <RateBody rate={state.data} expect={expect} /> : null}
      </div>
    </ChartCard>
  );
}
