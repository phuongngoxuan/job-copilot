import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  RefreshCw,
} from "lucide-react";
import type { ReactNode } from "react";

import { JobSalary } from "@/components/inbox/JobSalary";
import { jobTitle, labelOf, LEVEL_LABELS, WORK_MODE_LABELS } from "@/components/inbox/labels";
import { ScoreBadge } from "@/components/inbox/ScoreBadge";
import { SkillTags } from "@/components/inbox/SkillTags";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { formatFullDate, scoreBand } from "@/lib/format";
import type { JobStatus, JobSummary } from "@/types/job";

interface Props {
  job: JobSummary | null;
  onClose: () => void;
  onSetStatus: (id: number, status: JobStatus) => void;
  onReanalyze: (id: number) => void;
  busy: boolean;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function FlagList({ items, tone }: { items: string[]; tone: "red" | "green" }) {
  const Icon = tone === "red" ? AlertTriangle : CheckCircle2;
  const color = tone === "red" ? "text-destructive" : "text-success";
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {items.map((item, i) => (
        // LLM có thể trả 2 flag trùng chữ → key kèm vị trí.
        <li key={`${i}-${item}`} className="flex gap-2">
          <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

// Panel chi tiết bên phải (ui-spec 4.2: Sheet 560px) — xem nhanh mà không rời Inbox.
// Trang chi tiết đầy đủ /jobs/:id là T-017.
export function JobPanel({ job, onClose, onSetStatus, onReanalyze, busy }: Props) {
  return (
    <Sheet open={job !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col overflow-y-auto sm:w-[560px] sm:max-w-[560px]"
        aria-describedby={undefined}
      >
        {job ? (
          <div className="flex flex-col gap-6 p-6">
            <header className="flex items-start gap-4 pr-6">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <SheetTitle asChild>
                  <h2 className="text-xl font-semibold leading-tight">{jobTitle(job)}</h2>
                </SheetTitle>
                <p className="text-sm text-muted-foreground">
                  {[
                    job.company,
                    job.location,
                    labelOf(WORK_MODE_LABELS, job.work_mode),
                    labelOf(LEVEL_LABELS, job.level),
                  ]
                    .filter((part) => part && part !== "—")
                    .join(" · ")}
                </p>
                <p className="text-sm tabular-nums">
                  <JobSalary job={job} />
                  <span className="text-muted-foreground">
                    {" "}
                    · Thêm {formatFullDate(job.created_at)}
                  </span>
                </p>
              </div>
              <div className="flex flex-col items-center gap-1">
                <ScoreBadge score={job.final_score} className="h-12 min-w-14 text-xl" />
                <span className="text-xs text-muted-foreground">
                  {scoreBand(job.final_score).label}
                </span>
              </div>
            </header>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={busy || job.status === "saved"}
                onClick={() => onSetStatus(job.id, "saved")}
              >
                <Bookmark className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {job.status === "saved" ? "Đã lưu" : "Lưu"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || job.status === "ignored"}
                onClick={() => onSetStatus(job.id, "ignored")}
              >
                <EyeOff className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {job.status === "ignored" ? "Đã bỏ qua" : "Bỏ qua"}
              </Button>
              {job.ingest_status === "failed" ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => onReanalyze(job.id)}
                >
                  <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Phân tích lại
                </Button>
              ) : null}
              {job.source_url ? (
                <Button size="sm" variant="ghost" asChild>
                  <a href={job.source_url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    JD gốc
                  </a>
                </Button>
              ) : null}
            </div>

            {job.ingest_status === "failed" ? (
              <p className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">
                AI chưa phân tích được JD này. Bấm “Phân tích lại” để thử lần nữa.
              </p>
            ) : null}

            {job.summary_vi ? (
              <Section title="Tóm tắt (AI)">
                <p className="text-sm leading-relaxed">{job.summary_vi}</p>
              </Section>
            ) : null}

            <Section title="Kỹ năng yêu cầu">
              <SkillTags skills={job.skills_required} max={20} />
            </Section>
            {job.skills_nice && job.skills_nice.length > 0 ? (
              <Section title="Kỹ năng ưu tiên">
                <SkillTags skills={job.skills_nice} max={20} />
              </Section>
            ) : null}
            {job.green_flags && job.green_flags.length > 0 ? (
              <Section title="Green flags">
                <FlagList items={job.green_flags} tone="green" />
              </Section>
            ) : null}
            {job.red_flags && job.red_flags.length > 0 ? (
              <Section title="Red flags">
                <FlagList items={job.red_flags} tone="red" />
              </Section>
            ) : null}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
