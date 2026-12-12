import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/EmptyState";
import { JobSalary } from "@/components/inbox/JobSalary";
import { jobTitle, labelOf, WORK_MODE_LABELS } from "@/components/inbox/labels";
import { ScoreBadge } from "@/components/inbox/ScoreBadge";
import { ChartCard } from "@/components/market/ChartCard";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/useProfile";
import { useShell } from "@/hooks/useShell";
import { useTodayTriage, useTopJobs } from "@/hooks/useToday";
import { missingSkills } from "@/lib/today";
import type { JobSummary } from "@/types/job";
import type { SkillLevel } from "@/types/profile";

const MAX_MISSING = 3;
const ACTION = "h-10 sm:h-8";

function Missing({ job, owned }: { job: JobSummary; owned: SkillLevel[] }) {
  // Hồ sơ chưa có kỹ năng nào thì mọi kỹ năng đều "thiếu" — dòng đó chỉ gây nhiễu.
  if (owned.length === 0) return null;
  const missing = missingSkills(job.skills_required, owned);
  if (missing.length === 0) return null;
  const extra = missing.length - MAX_MISSING;
  return (
    <p className="truncate text-xs">
      <span className="text-muted-foreground">Thiếu: </span>
      {missing.slice(0, MAX_MISSING).join(", ")}
      {extra > 0 ? <span className="text-muted-foreground"> +{extra}</span> : null}
    </p>
  );
}

function JobRow({
  job,
  owned,
  busy,
  onTriage,
}: {
  job: JobSummary;
  owned: SkillLevel[];
  busy: boolean;
  onTriage: (status: "saved" | "ignored") => void;
}) {
  const title = jobTitle(job);
  const meta = [labelOf(WORK_MODE_LABELS, job.work_mode), job.location].filter(
    (part): part is string => Boolean(part) && part !== "—",
  );
  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 gap-3">
        <ScoreBadge score={job.final_score} className="shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {/* Mobile: cho xuống 2 dòng để không cắt mất tên công ty — thông tin chính khi quyết định. */}
          <p className="line-clamp-2 sm:line-clamp-none sm:truncate">
            <Link
              to={`/jobs/${job.id}`}
              className="rounded-sm font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {title}
            </Link>
            {job.company ? <span className="text-muted-foreground"> · {job.company}</span> : null}
          </p>
          <p className="truncate text-sm text-muted-foreground tabular-nums">
            <JobSalary job={job} short />
            {meta.map((part) => (
              <span key={part}> · {part}</span>
            ))}
          </p>
          <Missing job={job} owned={owned} />
        </div>
      </div>
      <div className="flex shrink-0 gap-2 pl-[3.25rem] sm:pl-0">
        <Button asChild variant="ghost" size="sm" className={ACTION}>
          <Link to={`/jobs/${job.id}`} aria-label={`Xem ${title}`}>
            Xem
          </Link>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className={ACTION}
          disabled={busy}
          aria-label={`Lưu ${title}`}
          onClick={() => onTriage("saved")}
        >
          Lưu
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className={ACTION}
          disabled={busy}
          aria-label={`Bỏ qua ${title}`}
          onClick={() => onTriage("ignored")}
        >
          Bỏ qua
        </Button>
      </div>
    </li>
  );
}

/** "Nên xem hôm nay" (ui-spec 4.1): 5 JD chưa xử lý điểm cao nhất, Lưu/Bỏ qua ngay tại chỗ. */
export function TopJobs({ className }: { className?: string }) {
  const jobs = useTopJobs();
  // Hồ sơ lỗi/đang tải không chặn danh sách: chỉ chưa hiện được dòng "Thiếu: …".
  const owned = useProfile().data?.skills ?? [];
  const { triage, pendingId } = useTodayTriage();
  const shell = useShell();

  let body: ReactNode = null;
  if (jobs.isSuccess && jobs.data.items.length === 0) {
    body = (
      <EmptyState
        icon={Inbox}
        title="Không còn JD mới cần xem"
        description="JD mới thêm vào sẽ hiện ở đây, xếp theo điểm phù hợp."
        actionLabel={shell ? "Thêm JD" : undefined}
        onAction={shell?.openAddJob}
      />
    );
  } else if (jobs.isSuccess) {
    body = (
      <ul className="flex flex-col divide-y divide-border">
        {jobs.data.items.map((job) => (
          <JobRow
            key={job.id}
            job={job}
            owned={owned}
            busy={pendingId === job.id}
            onTriage={(status) => triage(job.id, status)}
          />
        ))}
      </ul>
    );
  }

  return (
    <ChartCard
      title="Nên xem hôm nay"
      description="JD chưa xử lý, điểm cao nhất trước (chưa có điểm → mới nhất)"
      state={jobs}
      errorMessage="Không tải được danh sách JD."
      // Cao xấp xỉ 5 dòng JD để không nhảy layout khi dữ liệu về.
      skeletonClassName="h-80"
      className={className}
    >
      {body}
    </ChartCard>
  );
}
