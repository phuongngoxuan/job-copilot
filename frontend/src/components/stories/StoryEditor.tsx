import { AlertCircle, AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TagInput } from "@/components/settings/TagInput";
import { StoryReviewPanel } from "@/components/stories/StoryReviewPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useDeleteStory, useSaveStory } from "@/hooks/useStories";
import {
  countStarWords,
  draftFromStory,
  draftToInput,
  fieldErrorsFromApi,
  validateDraft,
  WORD_LIMIT,
  type ListField,
  type StarField,
  type StoryDraft,
  type StoryErrors,
} from "@/lib/storyForm";
import { cn, INVALID_FIELD } from "@/lib/utils";
import type { Story } from "@/types/story";

const STAR_SECTIONS: { key: StarField; label: string; hint: string }[] = [
  { key: "situation", label: "Situation", hint: "Bối cảnh: dự án, team, vấn đề gặp phải." },
  { key: "task", label: "Task", hint: "Bạn chịu trách nhiệm việc gì." },
  { key: "action", label: "Action", hint: "Bạn đã tự làm gì — kể bằng “tôi”, không chỉ “team”." },
  { key: "result", label: "Result", hint: "Kết quả đo được, càng có số càng tốt." },
];

interface Props {
  open: boolean;
  /** null = story mới (chưa lưu). */
  story: Story | null;
  onClose: () => void;
  onCreated: (id: number) => void;
}

// Editor STAR trong Sheet bên phải (ui-spec 4.8). Trang đặt key mới mỗi lần mở → draft sạch.
export function StoryEditor({ open, story: liveStory, onClose, onCreated }: Props) {
  const save = useSaveStory();
  const remove = useDeleteStory();
  // Xoá xong cache bỏ story ngay, trước khi Sheet trượt ra → giữ bản cuối để tiêu đề/nút
  // không nháy thành "Câu chuyện mới" trong lúc đóng (mẫu "lưu giá trị render trước" của React).
  const [lastStory, setLastStory] = useState(liveStory);
  if (liveStory !== null && liveStory !== lastStory) setLastStory(liveStory);
  const story = liveStory ?? lastStory;
  const [draft, setDraft] = useState<StoryDraft>(() => draftFromStory(story));
  const [errors, setErrors] = useState<StoryErrors>({});
  const [confirm, setConfirm] = useState<"delete" | "discard" | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // So bản gửi đi để "abc" và "abc " không bị coi là đã sửa.
  const dirty =
    JSON.stringify(draftToInput(draft)) !== JSON.stringify(draftToInput(draftFromStory(story)));
  const words = countStarWords(draft);

  // Sửa ô nào thì bỏ lỗi của ô đó; lỗi chung cũng bỏ vì người dùng đang xử lý.
  const setField = (key: Exclude<keyof StoryDraft, "tagText">, value: string | string[]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const requestClose = () => {
    // Story dài viết mất công: đóng nhầm (Esc, bấm nền) không được âm thầm mất nội dung.
    if (dirty) setConfirm("discard");
    else onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = validateDraft(draft);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`story-${first}`)?.focus();
      return;
    }
    save.mutate(
      { id: story?.id ?? null, input: draftToInput(draft) },
      {
        onSuccess: (saved) => {
          toast.success("Đã lưu câu chuyện");
          // Draft về đúng bản server đã normalize (tag chữ thường, tech chuẩn hoá).
          setDraft(draftFromStory(saved));
          if (story === null) onCreated(saved.id);
        },
        onError: (error) => setErrors(fieldErrorsFromApi(error)),
      },
    );
  };

  const deleteStory = () => {
    if (!story) return;
    remove.mutate(story.id, {
      onSuccess: () => {
        toast.success("Đã xoá câu chuyện");
        setConfirm(null);
        onClose();
      },
      onError: (error) => toast.error(`Không xoá được: ${error.message}`),
    });
  };

  const hint = (key: keyof StoryErrors, text?: string) =>
    errors[key] || text ? (
      <p
        id={`story-${key}-hint`}
        className={cn("text-xs", errors[key] ? "text-destructive" : "text-muted-foreground")}
      >
        {errors[key] ?? text}
      </p>
    ) : null;
  const fieldProps = (key: keyof StoryErrors, text?: string) => ({
    id: `story-${key}`,
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] || text ? `story-${key}-hint` : undefined,
  });
  const tagProps = (key: ListField) => ({
    id: `story-${key}`,
    values: draft[key],
    onChange: (values: string[]) => setField(key, values),
    text: draft.tagText[key],
    onTextChange: (text: string) => {
      setDraft((prev) => ({ ...prev, tagText: { ...prev.tagText, [key]: text } }));
      setErrors((prev) => ({ ...prev, [key]: undefined, form: undefined }));
    },
    error: errors[key],
  });

  return (
    <Sheet open={open} onOpenChange={(next) => !next && requestClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col sm:w-[640px] sm:max-w-[640px]"
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          // Radix focus ô đầu tiên VÀ bôi đen chữ → gõ nhầm một phím là mất tên dự án.
          // Story có sẵn: focus tiêu đề Sheet; story mới: để Radix focus ô "Dự án" cho gõ ngay.
          if (story === null) return;
          event.preventDefault();
          headingRef.current?.focus();
        }}
      >
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          {/* Khoá ô nhập khi đang lưu: response về sẽ thay draft bằng bản server, chữ gõ thêm
              trong lúc chờ sẽ mất mà không báo. */}
          <fieldset
            disabled={save.isPending}
            className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto p-4 md:p-6"
          >
            <SheetTitle asChild>
              <h2 ref={headingRef} tabIndex={-1} className="pr-8 text-xl font-semibold outline-none">
                {story ? "Sửa câu chuyện" : "Câu chuyện mới"}
              </h2>
            </SheetTitle>

            <div className="grid gap-4 md:grid-cols-2">
              {(["project", "title"] as const).map((key) => (
                <div key={key} className="flex flex-col gap-1.5">
                  <label htmlFor={`story-${key}`} className="text-sm font-medium">
                    {key === "project" ? "Dự án" : "Tiêu đề"}
                  </label>
                  <Input
                    {...fieldProps(key)}
                    value={draft[key]}
                    onChange={(event) => setField(key, event.target.value)}
                    placeholder={key === "project" ? "vd. Job Copilot" : "vd. Giảm p95 API 60%"}
                    className={cn("h-10 md:h-9", INVALID_FIELD)}
                  />
                  {hint(key)}
                </div>
              ))}
            </div>

            {STAR_SECTIONS.map(({ key, label, hint: text }) => (
              <div key={key} className="flex flex-col gap-1.5">
                <label htmlFor={`story-${key}`} className="text-sm font-medium">
                  {label}
                </label>
                <Textarea
                  {...fieldProps(key, text)}
                  value={draft[key]}
                  onChange={(event) => setField(key, event.target.value)}
                  className={cn("min-h-24 resize-y", INVALID_FIELD)}
                />
                {hint(key, text)}
              </div>
            ))}

            {/* Quá dài: chữ vẫn màu foreground (chữ 12px màu warning trên nền sáng < 4.5:1),
                chỉ icon mang màu cảnh báo. */}
            <p
              className={cn(
                "flex items-center gap-1.5 text-xs tabular-nums",
                words > WORD_LIMIT ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              {words > WORD_LIMIT ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              ) : null}
              Độ dài STAR: {words}/{WORD_LIMIT} từ (khoảng 2 phút nói)
            </p>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="story-metrics" className="text-sm font-medium">
                Số liệu
              </label>
              <Input
                {...fieldProps("metrics")}
                value={draft.metrics}
                onChange={(event) => setField("metrics", event.target.value)}
                placeholder="vd. p95 1,2s → 450ms; 2.000 người dùng/ngày"
                className={cn("h-10 md:h-9", INVALID_FIELD)}
              />
              {hint("metrics")}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <TagInput label="Công nghệ" placeholder="vd. PostgreSQL" {...tagProps("tech")} />
              <TagInput label="Tags" placeholder="vd. leadership" {...tagProps("tags")} />
            </div>

            <div className="border-t border-border pt-5">
              <StoryReviewPanel storyId={story?.id ?? null} dirty={dirty} />
            </div>
          </fieldset>

          <div className="flex items-center gap-2 border-t border-border p-4 md:px-6">
            <div className="min-w-0 flex-1">
              {errors.form ? (
                <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {errors.form}
                </p>
              ) : story ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-10 text-destructive hover:text-destructive md:h-9"
                  onClick={() => setConfirm("delete")}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Xoá
                </Button>
              ) : null}
            </div>
            <Button type="button" variant="outline" className="h-10 md:h-9" onClick={requestClose}>
              Đóng
            </Button>
            <Button type="submit" className="h-10 md:h-9" disabled={save.isPending}>
              {save.isPending ? (
                <Loader2
                  className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : null}
              Lưu
            </Button>
          </div>
        </form>

        <ConfirmDialog
          open={confirm === "delete"}
          onOpenChange={(next) => !next && setConfirm(null)}
          title="Xoá câu chuyện này?"
          description={`“${story?.title ?? ""}” sẽ bị xoá vĩnh viễn và không dùng được khi chuẩn bị phỏng vấn.`}
          confirmLabel="Xoá vĩnh viễn"
          busy={remove.isPending}
          onConfirm={deleteStory}
        />
        <ConfirmDialog
          open={confirm === "discard"}
          onOpenChange={(next) => !next && setConfirm(null)}
          title="Bỏ các thay đổi chưa lưu?"
          description="Nội dung vừa sửa sẽ mất. Bấm Huỷ để quay lại và lưu."
          confirmLabel="Bỏ thay đổi"
          onConfirm={() => {
            setConfirm(null);
            onClose();
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
