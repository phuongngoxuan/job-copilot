import { AlertTriangle } from "lucide-react";

import type { JobListProps } from "@/components/inbox/JobTable";
import { jobTitle } from "@/components/inbox/labels";
import { ScoreBadge } from "@/components/inbox/ScoreBadge";
import { SkillTags } from "@/components/inbox/SkillTags";
import { Checkbox } from "@/components/ui/checkbox";
import { formatSalary } from "@/lib/format";
import { cn } from "@/lib/utils";

// Mobile (< 768px, ui-spec 4.2): bảng 9 cột không đọc nổi → thẻ gồm điểm, tiêu đề, công ty,
// lương, 3 tag. Hành động Lưu/Bỏ qua nằm trong panel chi tiết để thẻ gọn.
export function JobCardList({ jobs, activeId, selected, onToggle, onOpen }: JobListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {jobs.map((job) => {
        const flags = job.red_flags?.length ?? 0;
        return (
          <li key={job.id}>
            <div
              aria-current={job.id === activeId ? "true" : undefined}
              className={cn(
                "flex gap-3 rounded-lg border border-border bg-card p-3",
                job.id === activeId && "border-primary",
                selected.has(job.id) && "bg-muted",
              )}
            >
              <div className="flex flex-col items-center gap-2">
                <ScoreBadge score={job.final_score} />
                <Checkbox
                  aria-label={`Chọn ${jobTitle(job)}`}
                  checked={selected.has(job.id)}
                  onCheckedChange={() => onToggle(job.id)}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpen(job.id)}
                  className="flex min-w-0 flex-col gap-1 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="w-full truncate font-medium">{jobTitle(job)}</span>
                  <span className="w-full truncate text-sm text-muted-foreground">
                    {job.company ?? "—"}
                  </span>
                  <span className="flex items-center gap-2 text-sm tabular-nums">
                    {formatSalary(
                      job.salary_min,
                      job.salary_max,
                      job.salary_raw,
                      job.salary_currency,
                    )}
                    {flags > 0 ? (
                      <span className="inline-flex items-center gap-1 text-destructive">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        {flags}
                        <span className="sr-only">red flag</span>
                      </span>
                    ) : null}
                  </span>
                </button>
                {/* Tag nằm ngoài <button>: Badge là <div>, không được lồng trong button. */}
                <SkillTags skills={job.skills_required} max={3} />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
