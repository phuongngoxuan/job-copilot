import { RotateCcw, Search } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { LEVEL_LABELS, SOURCE_LABELS, WORK_MODE_LABELS } from "@/components/inbox/labels";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import type { JobFilters, JobSort } from "@/types/job";

// Radix Select không cho item có value "" → dùng "all" làm giá trị "không lọc".
const ALL = "all";

const SORT_LABELS: Record<JobSort, string> = {
  "-created_at": "Mới nhất",
  created_at: "Cũ nhất",
  "-final_score": "Điểm cao nhất",
  final_score: "Điểm thấp nhất",
  "-salary_max": "Lương cao nhất",
  salary_max: "Lương thấp nhất",
};

// Mobile cần vùng chạm ≥ 40px; desktop giữ 36px cho thanh lọc gọn.
const CONTROL_H = "h-10 md:h-9";

interface Props {
  filters: JobFilters;
  hasFilters: boolean;
  onChange: (patch: Partial<JobFilters>) => void;
  onReset: () => void;
}

function FilterSelect({
  label,
  value,
  options,
  onValueChange,
  allLabel,
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  onValueChange: (value: string) => void;
  allLabel?: string;
}) {
  return (
    <Select value={value || ALL} onValueChange={(v) => onValueChange(v === ALL ? "" : v)}>
      <SelectTrigger aria-label={label} className={cn(CONTROL_H, "w-full sm:w-36")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {allLabel ? <SelectItem value={ALL}>{allLabel}</SelectItem> : null}
        {Object.entries(options).map(([key, text]) => (
          <SelectItem key={key} value={key}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function JobFilterBar({ filters, hasFilters, onChange, onReset }: Props) {
  const ids = { q: useId(), skill: useId(), score: useId(), onlyNew: useId() };
  // Ô text và slider giữ giá trị tạm trong state; chỉ ghi vào URL khi người dùng dừng gõ /
  // nhấn Enter / thả slider — tránh mỗi ký tự là một lần gọi API.
  const [q, setQ] = useState(filters.q);
  const [skill, setSkill] = useState(filters.skill);
  const [minScore, setMinScore] = useState(filters.minScore);

  // URL đổi từ bên ngoài (Back, "Xoá lọc") → đồng bộ lại ô nhập.
  useEffect(() => setQ(filters.q), [filters.q]);
  useEffect(() => setSkill(filters.skill), [filters.skill]);
  useEffect(() => setMinScore(filters.minScore), [filters.minScore]);

  useEffect(() => {
    if (q.trim() === filters.q) return undefined;
    const timer = window.setTimeout(() => onChange({ q: q.trim() }), 300);
    return () => window.clearTimeout(timer);
  }, [q, filters.q, onChange]);

  const commitSkill = () => {
    const value = skill.trim().toLowerCase();
    if (value !== filters.skill) onChange({ skill: value });
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 lg:flex-row lg:flex-wrap lg:items-center">
      <div className="relative w-full lg:w-60">
        <label htmlFor={ids.q} className="sr-only">
          Tìm kiếm
        </label>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={ids.q}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm vị trí, công ty…"
          className={cn(CONTROL_H, "pl-9")}
        />
      </div>

      <div className="flex w-full items-center gap-2 lg:w-40">
        <label htmlFor={ids.skill} className="shrink-0 text-sm font-medium text-muted-foreground">
          Kỹ năng
        </label>
        <Input
          id={ids.skill}
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
          onBlur={commitSkill}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitSkill();
          }}
          placeholder="python"
          className={CONTROL_H}
        />
      </div>

      <div className="flex w-full items-center gap-3 lg:w-52">
        <span id={ids.score} className="shrink-0 text-sm font-medium text-muted-foreground">
          Điểm ≥ <span className="tabular-nums text-foreground">{minScore}</span>
        </span>
        <Slider
          aria-labelledby={ids.score}
          min={0}
          max={100}
          step={5}
          value={[minScore]}
          onValueChange={([v]) => setMinScore(v ?? 0)}
          onValueCommit={([v]) => onChange({ minScore: v ?? 0 })}
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <FilterSelect
          label="Level"
          value={filters.level}
          options={LEVEL_LABELS}
          allLabel="Mọi level"
          onValueChange={(level) => onChange({ level })}
        />
        <FilterSelect
          label="Hình thức"
          value={filters.workMode}
          options={WORK_MODE_LABELS}
          allLabel="Mọi hình thức"
          onValueChange={(workMode) => onChange({ workMode })}
        />
        <FilterSelect
          label="Nguồn"
          value={filters.source}
          options={SOURCE_LABELS}
          allLabel="Mọi nguồn"
          onValueChange={(source) => onChange({ source })}
        />
        <FilterSelect
          label="Sắp xếp"
          value={filters.sort}
          options={SORT_LABELS}
          onValueChange={(sort) => onChange({ sort: (sort || "-created_at") as JobSort })}
        />
      </div>

      <div className="flex items-center justify-between gap-3 lg:ml-auto">
        <div className="flex items-center gap-2">
          <Checkbox
            id={ids.onlyNew}
            checked={filters.onlyNew}
            onCheckedChange={(checked) => onChange({ onlyNew: checked === true })}
          />
          <label htmlFor={ids.onlyNew} className="text-sm">
            Chỉ chưa xử lý
          </label>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-10 md:h-8"
          disabled={!hasFilters}
          onClick={onReset}
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Xoá lọc
        </Button>
      </div>
    </div>
  );
}
