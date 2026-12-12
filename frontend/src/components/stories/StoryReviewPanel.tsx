import { AlertTriangle, CheckCircle2, Lightbulb, Loader2, Sparkles } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { useReviewStory } from "@/hooks/useStories";

interface Props {
  storyId: number | null;
  /** Có thay đổi chưa lưu: server chỉ đánh giá bản đã lưu, nên phải lưu trước. */
  dirty: boolean;
}

// "Đánh giá story" (ui-spec 4.8): chỉ hiện gợi ý, không tự sửa nội dung.
export function StoryReviewPanel({ storyId, dirty }: Props) {
  const review = useReviewStory();
  const { reset } = review;
  // Bắt đầu sửa → kết quả cũ không còn đúng với nội dung; xoá đi thay vì để nó trông như
  // nhận xét về bản mới sau khi lưu.
  useEffect(() => {
    if (dirty) reset();
  }, [dirty, reset]);
  const blockedReason =
    storyId === null
      ? "Lưu story trước rồi mới đánh giá được."
      : dirty
        ? "Có thay đổi chưa lưu — lưu trước để AI đánh giá đúng bản mới."
        : null;

  return (
    <section aria-labelledby="story-review-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="story-review-heading" className="text-sm font-medium">
          Đánh giá bằng AI
        </h3>
        <Button
          type="button"
          variant="outline"
          className="h-10 md:h-9"
          disabled={blockedReason !== null || review.isPending}
          aria-describedby={blockedReason ? "story-review-blocked" : undefined}
          onClick={() => storyId !== null && review.mutate(storyId)}
        >
          {review.isPending ? (
            <Loader2
              className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <Sparkles className="mr-1.5 h-4 w-4" aria-hidden="true" />
          )}
          {review.isPending ? "Đang đánh giá…" : "Đánh giá story"}
        </Button>
      </div>

      {blockedReason ? (
        <p id="story-review-blocked" className="text-xs text-muted-foreground">
          {blockedReason}
        </p>
      ) : null}

      <div aria-live="polite" className="flex flex-col gap-3">
        {review.isError ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
          >
            {review.error.message}
          </p>
        ) : null}

        {review.data ? (
          <>
            {review.data.issues.length === 0 ? (
              <p className="flex gap-2 rounded-md border border-success/30 bg-success/10 p-3 text-sm">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                Không thấy vấn đề lớn: có số liệu, rõ vai trò của bạn, độ dài vừa phải.
              </p>
            ) : (
              <ul className="flex flex-col gap-2" aria-label="Vấn đề">
                {review.data.issues.map((issue) => (
                  <li
                    key={issue.kind}
                    className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                      aria-hidden="true"
                    />
                    {issue.message}
                  </li>
                ))}
              </ul>
            )}
            {review.data.suggestions.length > 0 ? (
              <ul className="flex flex-col gap-2 text-sm" aria-label="Gợi ý">
                {/* key = vị trí: LLM có thể trả 2 gợi ý trùng chữ; danh sách chỉ để đọc. */}
                {review.data.suggestions.map((suggestion, index) => (
                  <li key={index} className="flex gap-2">
                    <Lightbulb
                      className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    {suggestion}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-xs text-muted-foreground tabular-nums">
              Độ dài khi đánh giá: {review.data.word_count}/{review.data.word_limit} từ.
            </p>
          </>
        ) : null}
      </div>
    </section>
  );
}
