import { BookOpen, Plus, RefreshCw } from "lucide-react";
import { useState, type ReactNode } from "react";

import { EmptyState } from "@/components/EmptyState";
import { StoryCard } from "@/components/stories/StoryCard";
import { StoryEditor } from "@/components/stories/StoryEditor";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStories } from "@/hooks/useStories";

// Câu chuyện (ui-spec 4.8): lưới thẻ story + editor STAR trong Sheet.
// Chưa có: số lần story được dùng khi chuẩn bị PV (cần T-033), đính kèm ảnh/ghi âm.

const GRID = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3";

interface EditorState {
  open: boolean;
  /** null = story mới. Sau khi tạo xong đổi sang id thật để đánh giá được ngay. */
  storyId: number | null;
  /** Tăng mỗi lần mở → editor dựng lại với draft sạch, không mang dữ liệu lần trước. */
  session: number;
}

export function StoriesPage() {
  const query = useStories();
  const [editor, setEditor] = useState<EditorState>({ open: false, storyId: null, session: 0 });
  const openEditor = (storyId: number | null) =>
    setEditor((prev) => ({ open: true, storyId, session: prev.session + 1 }));
  const story = query.data?.find((s) => s.id === editor.storyId) ?? null;

  let content: ReactNode;
  if (query.isPending) {
    content = (
      <div className={GRID} aria-busy="true">
        <span className="sr-only">Đang tải câu chuyện…</span>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-40 w-full rounded-xl" />
        ))}
      </div>
    );
  } else if (query.isError) {
    content = (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
      >
        <p className="font-medium">Không tải được câu chuyện</p>
        <p className="text-sm text-muted-foreground">
          Máy chủ gặp lỗi hoặc mất kết nối. Thử lại sau ít phút.
        </p>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Chi tiết</summary>
          {query.error.message}
        </details>
        <Button variant="outline" className="h-10 md:h-9" onClick={() => void query.refetch()}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  } else if (query.data.length === 0) {
    content = (
      <EmptyState
        icon={BookOpen}
        title="Chưa có câu chuyện nào"
        description="Viết câu chuyện STAR đầu tiên (Situation, Task, Action, Result) để dùng khi chuẩn bị phỏng vấn."
        actionLabel="Viết câu chuyện"
        onAction={() => openEditor(null)}
      />
    );
  } else {
    content = (
      <ul className={GRID} aria-label="Câu chuyện">
        {query.data.map((item) => (
          <li key={item.id}>
            <StoryCard story={item} onOpen={openEditor} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4">
      {/* min-h = chiều cao nút: nút chỉ hiện khi đã có story, không để dòng này nhảy. */}
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-3 md:min-h-9">
        <p className="text-sm text-muted-foreground">
          Câu chuyện STAR dùng để chuẩn bị phỏng vấn.
        </p>
        {query.data && query.data.length > 0 ? (
          <Button className="h-10 md:h-9" onClick={() => openEditor(null)}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Viết câu chuyện
          </Button>
        ) : null}
      </div>
      {content}
      <StoryEditor
        key={editor.session}
        open={editor.open}
        story={story}
        onClose={() => setEditor((prev) => ({ ...prev, open: false }))}
        onCreated={(id) => setEditor((prev) => ({ ...prev, storyId: id }))}
      />
    </div>
  );
}
