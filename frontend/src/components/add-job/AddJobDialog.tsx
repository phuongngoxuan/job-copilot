import { AlertCircle, Check, Circle, ExternalLink, Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import {
  describeAddJobError,
  validateJobUrl,
  type AddJobErrorView,
  type AddJobSource,
} from "@/components/add-job/addJobErrors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useCreateJob, useJob } from "@/hooks/useJobs";
import { useStepProgress } from "@/hooks/useStepProgress";
import { formatFullDate } from "@/lib/format";
import type { InboxLocationState, JobSummary } from "@/types/job";

// Dialog Thêm JD (ui-spec 4.3). Tab Ảnh để disabled "sắp có" (T-044).

type TabValue = AddJobSource | "image";
const TAB_VALUES: readonly string[] = ["text", "url", "image"] satisfies TabValue[];
const isTabValue = (value: string): value is TabValue => TAB_VALUES.includes(value);
const TAB_CLASS = "h-10 flex-1 sm:flex-none md:h-auto";

// Backend trả 413 khi > 30k ký tự (T-013) → chặn sớm ở client cho khỏi chờ.
const MAX_TEXT = 30_000;
const STEPS: Record<AddJobSource, string[]> = {
  text: ["Đang đọc JD…", "Đang phân tích bằng AI…", "Đang lưu kết quả…"],
  url: ["Đang tải trang…", "Đang đọc JD…", "Đang phân tích bằng AI…"],
};
// Mốc ước lượng (một lần trích xuất bằng Haiku mất khoảng 3–8 giây).
const STEP_AT_MS = [1500, 4000] as const;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function StepList({ steps, current }: { steps: string[]; current: number }) {
  return (
    // role=status ở div bọc ngoài: đặt thẳng lên <ol> sẽ làm mất ngữ nghĩa danh sách.
    <div role="status" aria-live="polite">
      <ol className="flex flex-col gap-2 rounded-md border border-border bg-muted/40 p-3 text-sm">
        {steps.map((label, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li key={label} className="flex items-center gap-2">
              {done ? (
                <Check className="h-4 w-4 text-success" aria-hidden="true" />
              ) : active ? (
                <Loader2
                  className="h-4 w-4 animate-spin text-primary motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              )}
              <span className={active ? "font-medium" : done ? "" : "text-muted-foreground"}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
      <div className="flex flex-1 flex-col items-start gap-2">{children}</div>
    </div>
  );
}

export function AddJobDialog({ open, onOpenChange }: Props) {
  const navigate = useNavigate();
  const create = useCreateJob();

  const [tab, setTab] = useState<TabValue>("text");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [urlProblem, setUrlProblem] = useState<string | null>(null);
  const [error, setError] = useState<AddJobErrorView | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  // Request có thể xong SAU khi người dùng đã đóng dialog (không chặn UI): khi đó không được
  // tự điều hướng làm họ mất chỗ đang xem — chỉ báo toast kèm nút mở.
  const openRef = useRef(open);
  openRef.current = open;

  const source: AddJobSource = tab === "url" ? "url" : "text";
  const step = useStepProgress(create.isPending, STEP_AT_MS);
  const existing = useJob(error?.kind === "duplicate" ? error.existingId : null);

  const tooLong = text.length > MAX_TEXT;
  const canSubmit =
    !create.isPending && (source === "text" ? text.trim() !== "" && !tooLong : url.trim() !== "");

  // `preview` chỉ để panel hiện ngay; Inbox tự tải bản mới nhất theo id.
  const goToJob = (id: number, preview?: JobSummary) => {
    onOpenChange(false);
    const state: InboxLocationState = { openJobId: id, openJob: preview };
    navigate("/jobs", { state });
  };

  const changeOpen = (next: boolean) => {
    // Giữ bản nháp text/URL khi đóng (lỡ tay bấm Esc), chỉ bỏ thông báo lỗi cũ.
    if (!next) {
      setError(null);
      setUrlProblem(null);
    }
    onOpenChange(next);
  };

  const changeTab = (next: string) => {
    if (!isTabValue(next)) return;
    setTab(next);
    setError(null);
    setUrlProblem(null);
  };

  const switchToText = () => {
    changeTab("text");
    // Textarea chỉ được render sau khi đổi tab → đợi frame kế để focus.
    requestAnimationFrame(() => textRef.current?.focus());
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSubmit) return;
    setError(null);
    if (source === "url") {
      const problem = validateJobUrl(url);
      setUrlProblem(problem);
      if (problem) {
        urlRef.current?.focus();
        return;
      }
    }
    const input = source === "url" ? { url: url.trim() } : { text };
    create.mutate(input, {
      onSuccess: ({ job, message }) => {
        setText("");
        setUrl("");
        const stillOpen = openRef.current;
        const action = stillOpen
          ? undefined
          : { label: "Xem", onClick: () => goToJob(job.id, job) };
        if (message) {
          // 202: JD đã lưu nhưng AI lỗi → vẫn mở JD, panel có nút "Phân tích lại".
          // ui-spec 3: toast lỗi/cảnh báo giữ đến khi người dùng đóng.
          toast.warning("Đã lưu JD nhưng AI chưa phân tích được", {
            description: message,
            action,
            duration: Infinity,
          });
        } else {
          // Góc dưới: panel JD vừa mở nằm bên phải-trên, toast góc trên sẽ che tiêu đề/điểm.
          toast.success("Đã thêm JD", { action, position: "bottom-right" });
        }
        if (stillOpen) goToJob(job.id, job);
      },
      onError: (err) => {
        const view = describeAddJobError(err, source);
        if (openRef.current) setError(view);
        else if (view.kind === "duplicate") {
          const existingId = view.existingId;
          toast.error("JD này đã có trong Inbox", {
            action: { label: "Mở", onClick: () => goToJob(existingId) },
            duration: Infinity,
          });
        } else {
          // Dialog đã đóng (người dùng đi làm việc khác) → toast phải ở lại tới khi họ đọc.
          toast.error("Không thêm được JD", { description: view.message, duration: Infinity });
        }
      },
    });
  };

  const submitOnCtrlEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) submit();
  };

  let errorBox = null;
  if (error?.kind === "duplicate") {
    const existingId = error.existingId;
    // Ngày thêm chỉ là thông tin phụ: tải lỗi vẫn cho mở JD cũ (Inbox tự tải lại theo id).
    let when = "";
    if (existing.data) when = ` (đã thêm ${formatFullDate(existing.data.created_at)})`;
    else if (existing.isPending) when = " (đang tải ngày thêm…)";
    errorBox = (
      <ErrorBox>
        <p>JD này đã có{when}.</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-10 md:h-8"
          onClick={() => goToJob(existingId, existing.data)}
        >
          <ExternalLink className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Mở JD cũ
        </Button>
      </ErrorBox>
    );
  } else if (error?.kind === "url") {
    errorBox = (
      <ErrorBox>
        <p>{error.message}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-10 md:h-8"
          onClick={switchToText}
        >
          Chuyển sang dán text
        </Button>
      </ErrorBox>
    );
  } else if (error) {
    errorBox = (
      <ErrorBox>
        <p>{error.message}</p>
      </ErrorBox>
    );
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        className="md:max-w-2xl"
        onOpenAutoFocus={(event) => {
          // Mặc định Radix focus tab đầu tiên; người dùng mở dialog là để dán ngay.
          event.preventDefault();
          (source === "url" ? urlRef : textRef).current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Thêm JD</DialogTitle>
          <DialogDescription>
            AI sẽ trích xuất vị trí, lương, kỹ năng và red flag từ tin tuyển dụng.
          </DialogDescription>
        </DialogHeader>

        {/* noValidate: bong bóng lỗi mặc định của type="url" chặn submit và không dịch được;
            validateJobUrl báo lỗi tiếng Việt ngay dưới ô. */}
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Tabs value={tab} onValueChange={changeTab}>
            {/* self-start: Tabs là flex-col nên không có nó thanh tab bị kéo giãn hết chiều ngang.
                h-12/h-10 trên mobile: mỗi tab đủ 40px vùng chạm. */}
            <TabsList
              aria-label="Nguồn JD"
              className="h-12 w-full justify-start sm:w-auto sm:self-start md:h-10"
            >
              <TabsTrigger value="text" className={TAB_CLASS}>
                Dán text
              </TabsTrigger>
              <TabsTrigger value="url" className={TAB_CLASS}>
                URL
              </TabsTrigger>
              <TabsTrigger value="image" disabled className={TAB_CLASS}>
                Ảnh
                <span className="rounded-full border border-border px-1.5 text-xs font-normal">
                  sắp có
                </span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="text" className="flex flex-col gap-1.5">
              <label htmlFor="add-job-text" className="text-sm font-medium">
                Nội dung JD
              </label>
              <Textarea
                id="add-job-text"
                ref={textRef}
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={submitOnCtrlEnter}
                disabled={create.isPending}
                placeholder="Dán toàn bộ tin tuyển dụng: vị trí, công ty, mô tả, yêu cầu, quyền lợi…"
                aria-describedby="add-job-text-hint"
                aria-invalid={tooLong}
                className="h-48 resize-y md:h-64"
              />
              <p
                id="add-job-text-hint"
                className={`flex justify-between gap-2 text-xs ${tooLong ? "text-destructive" : "text-muted-foreground"}`}
              >
                <span>{tooLong ? "JD quá dài — bỏ bớt phần không liên quan." : "Ctrl+Enter để phân tích"}</span>
                <span className="tabular-nums">
                  {text.length.toLocaleString("vi-VN")}/{MAX_TEXT.toLocaleString("vi-VN")} ký tự
                </span>
              </p>
            </TabsContent>

            <TabsContent value="url" className="flex flex-col gap-1.5">
              <label htmlFor="add-job-url" className="text-sm font-medium">
                Link JD
              </label>
              <Input
                id="add-job-url"
                ref={urlRef}
                type="url"
                inputMode="url"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setUrlProblem(null);
                }}
                disabled={create.isPending}
                placeholder="https://itviec.com/it-jobs/…"
                aria-invalid={urlProblem !== null}
                aria-describedby="add-job-url-hint"
              />
              <p
                id="add-job-url-hint"
                className={`text-xs ${urlProblem ? "text-destructive" : "text-muted-foreground"}`}
              >
                {urlProblem ??
                  "Trang tuyển dụng công khai. Trang cần đăng nhập (LinkedIn, Facebook) thì hãy dán text."}
              </p>
            </TabsContent>
          </Tabs>

          {create.isPending ? <StepList steps={STEPS[source]} current={step} /> : errorBox}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onClick={() => changeOpen(false)}
            >
              {create.isPending ? "Đóng (vẫn chạy nền)" : "Huỷ"}
            </Button>
            <Button type="submit" className="h-10" disabled={!canSubmit}>
              {create.isPending ? (
                <>
                  <Loader2
                    className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  Đang phân tích…
                </>
              ) : (
                "Phân tích"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
