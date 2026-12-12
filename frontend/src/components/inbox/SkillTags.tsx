import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Hiện tối đa `max` kỹ năng, phần còn lại gộp thành "+n" (ui-spec 4.2) để dòng không bị vỡ.
export function SkillTags({
  skills,
  max,
  wrap = true,
}: {
  skills: string[] | null;
  max: number;
  // Trong bảng: không xuống dòng để giữ hàng 44px (ui-spec 1.4).
  wrap?: boolean;
}) {
  if (!skills || skills.length === 0) return <span className="text-muted-foreground">—</span>;
  const shown = skills.slice(0, max);
  const rest = skills.length - shown.length;
  return (
    <div className={cn("flex gap-1", wrap ? "flex-wrap" : "flex-nowrap")}>
      {shown.map((skill) => (
        <Badge key={skill} variant="secondary" className="font-normal">
          {skill}
        </Badge>
      ))}
      {rest > 0 ? (
        <Badge variant="outline" className="font-normal" title={skills.slice(max).join(", ")}>
          +{rest}
        </Badge>
      ) : null}
    </div>
  );
}
