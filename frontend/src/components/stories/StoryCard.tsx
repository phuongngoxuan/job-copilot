import { Badge } from "@/components/ui/badge";
import { formatFullDate, formatRelativeDate } from "@/lib/format";
import { storyPreview } from "@/lib/storyForm";
import type { Story } from "@/types/story";

const MAX_TAGS = 4;

// Thẻ trong lưới story (ui-spec 4.8). Cả thẻ là một nút → Tab/Enter mở editor.
export function StoryCard({ story, onOpen }: { story: Story; onOpen: (id: number) => void }) {
  const preview = storyPreview(story);
  // Set: cùng một chữ có thể vừa là tag vừa là tech (vd. "react") — hiện một lần.
  const labels = [...new Set([...story.tags, ...story.tech])];
  const hidden = labels.length - MAX_TAGS;
  return (
    <button
      type="button"
      onClick={() => onOpen(story.id)}
      className="flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-4 text-left transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
    >
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">{story.project}</span>
        <span className="line-clamp-2 font-semibold leading-snug">{story.title}</span>
      </div>
      {preview ? (
        <p className="line-clamp-2 text-sm text-muted-foreground">{preview}</p>
      ) : (
        <p className="text-sm italic text-muted-foreground">Chưa viết nội dung STAR</p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        {labels.slice(0, MAX_TAGS).map((label) => (
          <Badge key={label} variant="secondary" className="font-normal">
            {label}
          </Badge>
        ))}
        {hidden > 0 ? <span className="text-xs text-muted-foreground">+{hidden}</span> : null}
        <span
          className="ml-auto text-xs text-muted-foreground"
          title={formatFullDate(story.updated_at)}
        >
          Sửa {formatRelativeDate(story.updated_at)}
        </span>
      </div>
    </button>
  );
}
