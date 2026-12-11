import { AlertTriangle, Bookmark, EyeOff } from "lucide-react";

import { JobSalary } from "@/components/inbox/JobSalary";
import { jobTitle, labelOf, LEVEL_LABELS, WORK_MODE_LABELS } from "@/components/inbox/labels";
import { ScoreBadge } from "@/components/inbox/ScoreBadge";
import { SkillTags } from "@/components/inbox/SkillTags";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatFullDate, formatRelativeDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { JobStatus, JobSummary } from "@/types/job";

export interface JobListProps {
  jobs: JobSummary[];
  activeId: number | null;
  selected: ReadonlySet<number>;
  onToggle: (id: number) => void;
  onOpen: (id: number) => void;
  onSetStatus: (id: number, status: JobStatus) => void;
}

interface TableProps extends JobListProps {
  onToggleAll: () => void;
}

// px-2 (không phải px-4 mặc định của shadcn): 1280px trừ sidebar chỉ còn ~1000px cho 9 cột.
const CELL = "whitespace-nowrap px-2 py-1.5 first:pl-3 last:pr-3";

export function JobTable({
  jobs,
  activeId,
  selected,
  onToggle,
  onToggleAll,
  onOpen,
  onSetStatus,
}: TableProps) {
  const allChecked = jobs.length > 0 && jobs.every((j) => selected.has(j.id));
  const someChecked = !allChecked && jobs.some((j) => selected.has(j.id));

  return (
    <div className="rounded-lg border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={cn(CELL, "w-10")}>
              <Checkbox
                aria-label="Chọn tất cả"
                checked={allChecked ? true : someChecked ? "indeterminate" : false}
                onCheckedChange={onToggleAll}
              />
            </TableHead>
            <TableHead className={cn(CELL, "w-16")}>Điểm</TableHead>
            <TableHead className={CELL}>Vị trí</TableHead>
            <TableHead className={cn(CELL, "text-right")}>Lương</TableHead>
            {/* Màn < 1536px không đủ chỗ cho 10 cột → Level/Hình thức gộp vào dòng phụ dưới tiêu đề. */}
            <TableHead className={cn(CELL, "hidden 2xl:table-cell")}>Level</TableHead>
            <TableHead className={cn(CELL, "hidden 2xl:table-cell")}>Hình thức</TableHead>
            <TableHead className={cn(CELL, "hidden lg:table-cell")}>Kỹ năng</TableHead>
            <TableHead className={cn(CELL, "w-12")}>
              <span className="sr-only">Red flag</span>
            </TableHead>
            <TableHead className={CELL}>Ngày</TableHead>
            <TableHead className={CELL}>
              <span className="sr-only">Hành động</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {jobs.map((job) => {
            const flags = job.red_flags?.length ?? 0;
            const isActive = job.id === activeId;
            return (
              <TableRow
                key={job.id}
                aria-current={isActive ? "true" : undefined}
                data-state={selected.has(job.id) ? "selected" : undefined}
                onClick={() => onOpen(job.id)}
                className={cn(
                  "h-11 cursor-pointer",
                  isActive && "bg-muted/60 shadow-[inset_2px_0_0_hsl(var(--primary))]",
                  job.status !== "new" && "text-muted-foreground",
                )}
              >
                <TableCell className={CELL} onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    aria-label={`Chọn ${jobTitle(job)}`}
                    checked={selected.has(job.id)}
                    onCheckedChange={() => onToggle(job.id)}
                  />
                </TableCell>
                <TableCell className={CELL}>
                  <ScoreBadge score={job.final_score} />
                </TableCell>
                <TableCell className={cn(CELL, "max-w-60")}>
                  <div className="truncate font-medium text-foreground">{jobTitle(job)}</div>
                  <div className="truncate text-xs leading-tight text-muted-foreground">
                    {job.company ?? "Chưa rõ công ty"}
                    <span className="2xl:hidden">
                      {[labelOf(LEVEL_LABELS, job.level), labelOf(WORK_MODE_LABELS, job.work_mode)]
                        .filter((part) => part !== "—")
                        .map((part) => ` · ${part}`)
                        .join("")}
                    </span>
                    {job.status === "saved" ? " · Đã lưu" : ""}
                    {job.status === "ignored" ? " · Đã bỏ qua" : ""}
                  </div>
                </TableCell>
                <TableCell className={cn(CELL, "text-right tabular-nums")}>
                  <JobSalary job={job} short />
                </TableCell>
                <TableCell className={cn(CELL, "hidden 2xl:table-cell")}>
                  {labelOf(LEVEL_LABELS, job.level)}
                </TableCell>
                <TableCell className={cn(CELL, "hidden 2xl:table-cell")}>
                  {labelOf(WORK_MODE_LABELS, job.work_mode)}
                </TableCell>
                <TableCell className={cn(CELL, "hidden lg:table-cell")}>
                  <SkillTags skills={job.skills_required} max={4} wrap={false} />
                </TableCell>
                <TableCell className={CELL}>
                  {flags > 0 ? (
                    <span
                      className="inline-flex items-center gap-1 text-destructive"
                      title={job.red_flags?.join("\n")}
                      aria-label={`${flags} red flag`}
                    >
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      <span className="tabular-nums">{flags}</span>
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className={cn(CELL, "whitespace-nowrap text-muted-foreground")}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <time dateTime={job.created_at}>{formatRelativeDate(job.created_at)}</time>
                    </TooltipTrigger>
                    <TooltipContent>{formatFullDate(job.created_at)}</TooltipContent>
                  </Tooltip>
                </TableCell>
                <TableCell className={CELL} onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-1">
                    {/* Nút bật/tắt (aria-pressed): bấm lại khi đã lưu/bỏ qua → trả về "Mới". */}
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn("h-8 w-8", job.status === "saved" && "text-primary")}
                      aria-label={`Lưu ${jobTitle(job)}`}
                      aria-pressed={job.status === "saved"}
                      onClick={() => onSetStatus(job.id, job.status === "saved" ? "new" : "saved")}
                    >
                      <Bookmark
                        className={cn("h-4 w-4", job.status === "saved" && "fill-current")}
                        aria-hidden="true"
                      />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(
                        "h-8 w-8",
                        job.status === "ignored" && "bg-muted text-foreground",
                      )}
                      aria-label={`Bỏ qua ${jobTitle(job)}`}
                      aria-pressed={job.status === "ignored"}
                      onClick={() =>
                        onSetStatus(job.id, job.status === "ignored" ? "new" : "ignored")
                      }
                    >
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
