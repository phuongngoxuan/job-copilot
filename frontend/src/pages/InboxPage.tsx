import { ChevronLeft, ChevronRight, Inbox as InboxIcon, RefreshCw, SearchX } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { EmptyState } from "@/components/EmptyState";
import { JobCardList } from "@/components/inbox/JobCardList";
import { JobFilterBar } from "@/components/inbox/JobFilterBar";
import { JobPanel } from "@/components/inbox/JobPanel";
import { JobTable } from "@/components/inbox/JobTable";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DEFAULT_FILTERS,
  filtersToSearchParams,
  PAGE_SIZE,
  useJobFilters,
} from "@/hooks/useJobFilters";
import { useInboxShortcuts } from "@/hooks/useInboxShortcuts";
import { useJob, useJobs, useReanalyzeJobs, useSetJobStatus } from "@/hooks/useJobs";
import { useShell } from "@/hooks/useShell";
import type {
  InboxLocationState,
  JobDetailLocationState,
  JobStatus,
  JobSummary,
} from "@/types/job";

// Nút nhỏ (32px) đủ cho chuột, nhưng trên mobile cần vùng chạm ≥ 40px.
const TAP = "h-10 md:h-8";

function LoadingRows() {
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3"
      aria-busy="true"
    >
      <span className="sr-only">Đang tải danh sách JD…</span>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex h-11 items-center gap-3">
          <Skeleton className="h-7 w-10" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="hidden h-4 w-20 md:block" />
          <Skeleton className="hidden h-4 w-32 lg:block" />
        </div>
      ))}
    </div>
  );
}

export function InboxPage() {
  const { filters, setFilters, reset } = useJobFilters();
  const jobsQuery = useJobs(filters);
  const setStatus = useSetJobStatus();
  const reanalyze = useReanalyzeJobs();

  const jobs = useMemo(() => jobsQuery.data?.items ?? [], [jobsQuery.data]);
  const total = jobsQuery.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const [activeId, setActiveId] = useState<number | null>(null);
  const [panelId, setPanelId] = useState<number | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  // JD được dialog Thêm JD yêu cầu mở (JD mới, hoặc JD cũ khi trùng). Có thể KHÔNG nằm ở trang
  // hiện tại (JD cũ thêm từ lâu) → tải riêng theo id. Query này nằm dưới JOBS_KEY nên Lưu/Bỏ qua/
  // Phân tích lại trong panel làm nó tải lại cùng danh sách, panel không hiện dữ liệu cũ.
  const [pinnedId, setPinnedId] = useState<number | null>(null);
  const [pinnedPreview, setPinnedPreview] = useState<JobSummary | null>(null);
  const pinnedQuery = useJob(pinnedId);
  const pinnedJob: JobSummary | null =
    pinnedQuery.data ?? (pinnedPreview?.id === pinnedId ? pinnedPreview : null);
  const shell = useShell();
  const location = useLocation();
  const navigate = useNavigate();

  // Chỉ tính các dòng đang hiển thị: đổi bộ lọc/trang không được để hành động hàng loạt
  // chạm vào JD mà người dùng không còn nhìn thấy.
  const selectedIds = jobs.filter((j) => selected.has(j.id)).map((j) => j.id);
  // Có trong danh sách thì ưu tiên bản của danh sách (cùng nguồn với bảng).
  const panelJob =
    jobs.find((j) => j.id === panelId) ?? (pinnedJob?.id === panelId ? pinnedJob : null);

  useEffect(() => {
    const state = location.state as InboxLocationState | null;
    const id = state?.openJobId;
    if (id === undefined) return;
    setPinnedId(id);
    setPinnedPreview(state?.openJob ?? null);
    setPanelId(id);
    setActiveId(id);
    // Xoá state khỏi history: reload hay Back/Forward không được tự bật lại panel.
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
  }, [location, navigate]);
  // Sắp xếp không phải "lọc": đổi sort mà rỗng vẫn là Inbox trống thật.
  const hasFilters =
    filtersToSearchParams({
      ...filters,
      page: DEFAULT_FILTERS.page,
      sort: DEFAULT_FILTERS.sort,
    }).toString() !== "";

  const changeStatus = useCallback(
    (ids: number[], status: JobStatus) => {
      if (ids.length > 0) setStatus.mutate({ ids, status });
    },
    [setStatus],
  );

  const moveActive = (step: 1 | -1) => {
    if (jobs.length === 0) return;
    const index = jobs.findIndex((j) => j.id === activeId);
    // Chưa chọn dòng nào: phím đầu tiên chọn dòng 1 (dù là J hay K).
    const next = index === -1 ? 0 : Math.min(jobs.length - 1, Math.max(0, index + step));
    setActiveId(jobs[next]?.id ?? null);
  };

  // S/X rồi tự sang dòng kế (kiểu Gmail): lọc "chỉ chưa xử lý" làm dòng vừa xử lý biến mất,
  // nếu giữ activeId cũ thì J tiếp theo nhảy về dòng 1.
  const triageActive = (status: JobStatus) => {
    const index = jobs.findIndex((j) => j.id === activeId);
    // -1: JD đang chọn đã rời danh sách (vd. vừa Lưu trong panel) — không được đổi trạng thái
    // một JD người dùng không còn nhìn thấy.
    if (activeId === null || index === -1) return;
    const neighbour = jobs[index + 1] ?? jobs[index - 1];
    changeStatus([activeId], status);
    if (neighbour) setActiveId(neighbour.id);
  };

  useInboxShortcuts(
    {
      next: () => moveActive(1),
      prev: () => moveActive(-1),
      save: () => triageActive("saved"),
      ignore: () => triageActive("ignored"),
      // ui-spec 4.2: click dòng → panel xem nhanh; Enter → trang chi tiết đầy đủ (T-017).
      open: () => {
        if (activeId === null || !jobs.some((j) => j.id === activeId)) return;
        const state: JobDetailLocationState = { inboxSearch: location.search };
        navigate(`/jobs/${activeId}`, { state });
      },
    },
    // Panel đang mở thì phím thuộc về panel (Esc đóng, Tab trong panel) — tránh J/K chạy ngầm.
    // Dựa vào panelJob chứ không phải panelId: JD có thể rời danh sách (lọc "chưa xử lý" rồi
    // bấm Lưu) → panel tự đóng mà panelId vẫn còn, phím tắt sẽ tắt vĩnh viễn.
    panelJob === null && jobs.length > 0,
  );

  useEffect(() => {
    // Dọn panelId "mồ côi" (xem trên), để JD đó không tự bật lại panel nếu sau này quay lại list.
    // Ngoại lệ: JD được ghim (từ dialog Thêm JD) đang tải theo id — chưa phải "mồ côi".
    const pinnedLoading = pinnedId === panelId && pinnedQuery.isPending;
    if (panelId !== null && jobsQuery.isSuccess && panelJob === null && !pinnedLoading) {
      setPanelId(null);
    }
  }, [panelId, panelJob, jobsQuery.isSuccess, pinnedId, pinnedQuery.isPending]);

  useEffect(() => {
    // Tương tự cho dòng đang chọn: JD rời danh sách thì bỏ chọn, J tiếp theo bắt đầu từ dòng 1.
    if (activeId !== null && jobsQuery.isSuccess && !jobs.some((j) => j.id === activeId)) {
      setActiveId(null);
    }
  }, [activeId, jobs, jobsQuery.isSuccess]);

  useEffect(() => {
    // Trang vượt quá cuối (vừa xử lý hết JD trang cuối, hoặc link cũ ?page=9) → về trang cuối,
    // thay vì báo "không có JD" và giấu luôn nút phân trang.
    if (jobsQuery.isSuccess && jobs.length === 0 && total > 0 && filters.page > pageCount) {
      setFilters({ page: pageCount });
    }
  }, [jobsQuery.isSuccess, jobs.length, total, filters.page, pageCount, setFilters]);

  useEffect(() => {
    // J/K đi quá mép màn hình thì cuộn theo, nếu không người dùng mất dấu dòng đang chọn.
    document.querySelector("tr[aria-current='true']")?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected(selectedIds.length === jobs.length ? new Set() : new Set(jobs.map((j) => j.id)));

  const runBulk = (status: JobStatus) =>
    setStatus.mutate({ ids: selectedIds, status }, { onSuccess: () => setSelected(new Set()) });

  const openJob = (id: number) => {
    setActiveId(id);
    setPanelId(id);
  };

  const listProps = {
    jobs,
    activeId,
    selected,
    onToggle: toggle,
    onOpen: openJob,
    onSetStatus: (id: number, status: JobStatus) => changeStatus([id], status),
  };

  let body;
  if (jobsQuery.isPending) {
    body = <LoadingRows />;
  } else if (jobsQuery.isError) {
    body = (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
      >
        <p className="font-medium">Không tải được danh sách JD</p>
        <p className="text-sm text-muted-foreground">
          Máy chủ gặp lỗi hoặc mất kết nối. Thử lại sau ít phút.
        </p>
        {/* Thông báo gốc của backend có thể rất kỹ thuật → giấu sau "Chi tiết" để vẫn debug được. */}
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Chi tiết</summary>
          {jobsQuery.error.message}
        </details>
        <Button variant="outline" onClick={() => void jobsQuery.refetch()}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  } else if (jobs.length === 0) {
    body = hasFilters ? (
      <EmptyState
        icon={SearchX}
        title="Không có JD khớp bộ lọc"
        description="Thử nới điều kiện lọc, hoặc xoá lọc để xem toàn bộ Inbox."
        actionLabel="Xoá lọc"
        onAction={reset}
      />
    ) : (
      <EmptyState
        icon={InboxIcon}
        title="Inbox đang trống"
        description="Thêm JD đầu tiên (dán text, URL, hoặc ảnh) để bắt đầu."
        actionLabel="Thêm JD"
        onAction={() => shell?.openAddJob()}
      />
    );
  } else {
    body = (
      <>
        <div className="hidden md:block">
          <JobTable {...listProps} onToggleAll={toggleAll} />
        </div>
        <div className="md:hidden">
          <JobCardList {...listProps} />
        </div>
        <nav className="flex items-center justify-between text-sm" aria-label="Phân trang">
          <span className="text-muted-foreground tabular-nums">
            {total.toLocaleString("vi-VN")} JD · trang {filters.page}/{pageCount}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className={TAP}
              disabled={filters.page <= 1}
              onClick={() => setFilters({ page: filters.page - 1 })}
            >
              <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
              Trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={TAP}
              disabled={filters.page >= pageCount}
              onClick={() => setFilters({ page: filters.page + 1 })}
            >
              Sau
              <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </nav>
      </>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <p className="hidden text-sm text-muted-foreground md:block">
        Phím tắt: <kbd className="font-mono">J</kbd>/<kbd className="font-mono">K</kbd> di chuyển ·{" "}
        <kbd className="font-mono">Enter</kbd> mở chi tiết · <kbd className="font-mono">S</kbd> lưu ·{" "}
        <kbd className="font-mono">X</kbd> bỏ qua
      </p>
      <JobFilterBar
        filters={filters}
        hasFilters={hasFilters}
        onChange={setFilters}
        onReset={reset}
      />

      {selectedIds.length > 0 ? (
        <div
          role="toolbar"
          aria-label="Hành động hàng loạt"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2"
        >
          <span className="mr-auto text-sm font-medium tabular-nums">
            Đã chọn {selectedIds.length} JD
          </span>
          <Button
            size="sm"
            className={TAP}
            disabled={setStatus.isPending}
            onClick={() => runBulk("saved")}
          >
            Lưu tất cả
          </Button>
          <Button
            size="sm"
            className={TAP}
            variant="outline"
            disabled={setStatus.isPending}
            onClick={() => runBulk("ignored")}
          >
            Bỏ qua tất cả
          </Button>
          <Button
            size="sm"
            className={TAP}
            variant="outline"
            disabled={reanalyze.isPending}
            onClick={() =>
              reanalyze.mutate(selectedIds, { onSuccess: () => setSelected(new Set()) })
            }
          >
            {reanalyze.isPending ? "Đang phân tích…" : "Phân tích lại"}
          </Button>
        </div>
      ) : null}

      {body}

      <JobPanel
        job={panelJob}
        onClose={() => {
          setPanelId(null);
          setPinnedId(null);
          setPinnedPreview(null);
        }}
        onSetStatus={(id, status) => changeStatus([id], status)}
        onReanalyze={(id) => reanalyze.mutate([id])}
        busy={setStatus.isPending || reanalyze.isPending}
      />
    </div>
  );
}
