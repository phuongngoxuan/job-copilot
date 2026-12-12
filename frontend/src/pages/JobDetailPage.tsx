import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  ExternalLink,
  EyeOff,
  FileQuestion,
  RefreshCw,
  Undo2,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";

import { ApiError } from "@/api/http";
import { EmptyState } from "@/components/EmptyState";
import { JobSalary } from "@/components/inbox/JobSalary";
import {
  jobTitle,
  labelOf,
  LEVEL_LABELS,
  SOURCE_LABELS,
  WORK_MODE_LABELS,
} from "@/components/inbox/labels";
import { ScoreBadge } from "@/components/inbox/ScoreBadge";
import { SkillTags } from "@/components/inbox/SkillTags";
import { FlagList } from "@/components/job-detail/FlagList";
import { RawJobText } from "@/components/job-detail/RawJobText";
import { ScoreCard } from "@/components/job-detail/ScoreCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useJobDetailShortcuts } from "@/hooks/useJobDetailShortcuts";
import { useJob, useReanalyzeJobs, useSetJobStatus } from "@/hooks/useJobs";
import { formatFullDate, formatRelativeDate } from "@/lib/format";
import type { JobDetail, JobDetailLocationState, JobStatus } from "@/types/job";

// Trang chi tiết JD đầy đủ (ui-spec 4.4). Panel ở Inbox là bản xem nhanh; trang này có link
// riêng (gửi/bookmark được), JD gốc, điểm thành phần, và là nơi các task sau gắn thêm
// "Phân tích phù hợp" (T-023), "Chuẩn bị PV" (T-033)…

// Nút nhỏ (32px) đủ cho chuột, nhưng trên mobile cần vùng chạm ≥ 40px.
const TAP = "h-10 md:h-8";
// Cột trái nội dung, cột phải điểm (ui-spec 4.4). Dưới lg xếp dọc, điểm xuống cuối.
const COLUMNS = "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]";

const STATUS_LABELS: Record<JobStatus, string> = {
  new: "Mới",
  saved: "Đã lưu",
  ignored: "Đã bỏ qua",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** id trong URL phải là số nguyên dương; "/jobs/abc" → coi như không tìm thấy, không gọi API. */
function parseJobId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return id > 0 ? id : null;
}

/** "← Inbox" quay về đúng bộ lọc lúc rời Inbox (nếu đến từ Inbox), không thì Inbox trơn. */
function BackToInbox() {
  const state = useLocation().state as JobDetailLocationState | null;
  return (
    <Link
      to={{ pathname: "/jobs", search: state?.inboxSearch ?? "" }}
      className="flex w-fit items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Inbox
    </Link>
  );
}

function LoadingDetail() {
  // Cùng khung với trang thật (header, hàng nút, 2 cột) để khi dữ liệu về nội dung không nhảy.
  return (
    <div className={COLUMNS} aria-busy="true">
      <span className="sr-only">Đang tải JD…</span>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-2/3 max-w-md" />
          <Skeleton className="h-4 w-1/2 max-w-sm" />
          <Skeleton className="h-4 w-1/3 max-w-xs" />
        </div>
        <div className="flex gap-2">
          <Skeleton className={`${TAP} w-20`} />
          <Skeleton className={`${TAP} w-24`} />
        </div>
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-4/6" />
        </div>
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

function NotFound() {
  return (
    <EmptyState
      icon={FileQuestion}
      title="Không tìm thấy JD"
      description="JD này có thể đã bị xoá, hoặc đường dẫn không đúng."
      action={
        // Link thật (không phải onAction) để mở được trong tab mới.
        <Button variant="outline" asChild>
          <Link to="/jobs">
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Về Inbox
          </Link>
        </Button>
      }
    />
  );
}

function StatusButtons({ job }: { job: JobDetail }) {
  const setStatus = useSetJobStatus();
  const reanalyze = useReanalyzeJobs();
  const busy = setStatus.isPending || reanalyze.isPending;

  const change = (status: JobStatus) => {
    // Bấm lại trạng thái hiện tại (vd. S khi đã lưu) không gửi PATCH thừa, không toast thừa.
    if (busy || job.status === status) return;
    setStatus.mutate({ ids: [job.id], status });
  };
  useJobDetailShortcuts({ save: () => change("saved"), ignore: () => change("ignored") }, true);

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Trạng thái JD">
      <Button
        size="sm"
        className={TAP}
        disabled={busy || job.status === "saved"}
        aria-keyshortcuts="S"
        title="Lưu (S)"
        onClick={() => change("saved")}
      >
        <Bookmark className="mr-1.5 h-4 w-4" aria-hidden="true" />
        {job.status === "saved" ? "Đã lưu" : "Lưu"}
      </Button>
      <Button
        size="sm"
        variant="outline"
        className={TAP}
        disabled={busy || job.status === "ignored"}
        aria-keyshortcuts="X"
        title="Bỏ qua (X)"
        onClick={() => change("ignored")}
      >
        <EyeOff className="mr-1.5 h-4 w-4" aria-hidden="true" />
        {job.status === "ignored" ? "Đã bỏ qua" : "Bỏ qua"}
      </Button>
      {job.status !== "new" ? (
        <Button size="sm" variant="ghost" className={TAP} disabled={busy} onClick={() => change("new")}>
          <Undo2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Về Mới
        </Button>
      ) : null}
      {job.ingest_status === "failed" ? (
        <Button
          size="sm"
          variant="outline"
          className={TAP}
          disabled={busy}
          onClick={() => reanalyze.mutate([job.id])}
        >
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {reanalyze.isPending ? "Đang phân tích…" : "Phân tích lại"}
        </Button>
      ) : null}
      {job.source_url ? (
        <Button size="sm" variant="ghost" className={TAP} asChild>
          <a href={job.source_url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Trang gốc
          </a>
        </Button>
      ) : null}
    </div>
  );
}

function DetailView({ job }: { job: JobDetail }) {
  const title = jobTitle(job);
  useEffect(() => {
    // Tên JD trên tab trình duyệt: phân biệt được khi mở nhiều JD / bookmark.
    const previous = document.title;
    document.title = `${title} · Job Copilot`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  const meta = [
    job.company,
    job.location,
    labelOf(WORK_MODE_LABELS, job.work_mode),
    labelOf(LEVEL_LABELS, job.level),
  ].filter((part) => part && part !== "—");
  const addedAt = job.posted_at ?? job.created_at;
  const hasFlags = (job.green_flags?.length ?? 0) > 0 || (job.red_flags?.length ?? 0) > 0;

  return (
    <div className="flex flex-col gap-4">
      <BackToInbox />
      <div className={COLUMNS}>
        <div className="flex min-w-0 flex-col gap-6">
          <header className="flex items-start gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className="text-2xl font-semibold leading-tight">{title}</h2>
              {meta.length > 0 ? (
                <p className="text-sm text-muted-foreground">{meta.join(" · ")}</p>
              ) : null}
              <p className="text-sm tabular-nums">
                <span className="font-medium">
                  <JobSalary job={job} />
                </span>
                <span className="text-muted-foreground">
                  {" · "}
                  <span title={formatFullDate(addedAt)}>
                    {job.posted_at ? "Đăng" : "Thêm"} {formatRelativeDate(addedAt)}
                  </span>
                  {" · "}
                  {labelOf(SOURCE_LABELS, job.source)}
                </span>
              </p>
            </div>
            {/* Desktop: điểm lớn ở cột phải (ScoreCard). Dưới lg cột phải xuống cuối trang,
                nên hiện badge ngay cạnh tiêu đề để vẫn "thấy điểm trước". */}
            <ScoreBadge score={job.final_score} className="h-10 min-w-12 text-lg lg:hidden" />
          </header>

          <StatusButtons job={job} />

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
            <SkillTags skills={job.skills_required} max={30} />
          </Section>
          {job.skills_nice && job.skills_nice.length > 0 ? (
            <Section title="Kỹ năng ưu tiên">
              <SkillTags skills={job.skills_nice} max={30} />
            </Section>
          ) : null}

          {hasFlags ? (
            <div className="grid gap-6 sm:grid-cols-2">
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

          <RawJobText text={job.raw_text} />
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-0" aria-label="Điểm và trạng thái">
          <ScoreCard score={job.final_score} />
          <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Trạng thái
            </h3>
            {/* Lịch sử chuyển trạng thái đầy đủ cần bảng applications (Tracker, T-024).
                Hiện có: ngày thêm + trạng thái hiện tại. */}
            <ol className="flex flex-col gap-1.5 text-sm">
              <li className="flex justify-between gap-2">
                <span>Thêm vào Inbox</span>
                <span
                  className="text-muted-foreground tabular-nums"
                  title={formatFullDate(job.created_at)}
                >
                  {formatRelativeDate(job.created_at)}
                </span>
              </li>
              <li className="flex justify-between gap-2">
                <span>Hiện tại</span>
                <span className="font-medium">{STATUS_LABELS[job.status]}</span>
              </li>
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}

export function JobDetailPage() {
  const params = useParams();
  const id = parseJobId(params.id);
  const query = useJob(id);

  if (id === null) return <NotFound />;
  if (query.isPending) return <LoadingDetail />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404) return <NotFound />;
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
      >
        <AlertCircle className="h-10 w-10 text-destructive" aria-hidden="true" />
        <p className="font-medium">Không tải được JD</p>
        <p className="text-sm text-muted-foreground">
          Máy chủ gặp lỗi hoặc mất kết nối. Thử lại sau ít phút.
        </p>
        {/* Thông báo gốc của backend có thể rất kỹ thuật → giấu sau "Chi tiết" để vẫn debug được. */}
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Chi tiết</summary>
          {query.error.message}
        </details>
        <Button variant="outline" onClick={() => void query.refetch()}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  }
  return <DetailView job={query.data} />;
}
