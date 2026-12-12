import { ChevronRight } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// "▸ JD gốc (thu gọn)" — ui-spec 4.4. Thu gọn mặc định: bản tóm tắt AI ở trên đã đủ để quyết
// định, JD gốc chỉ mở khi cần đối chiếu. raw_text là dữ liệu không tin cậy nhưng React in
// nó dạng text (không dangerouslySetInnerHTML), nên không chạy được HTML/script trong JD.
export function RawJobText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  return (
    <section className="flex flex-col gap-2">
      <Button
        variant="ghost"
        size="sm"
        className="h-10 w-fit px-2 md:h-8"
        aria-expanded={open}
        aria-controls={open ? regionId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronRight
          className={cn(
            "mr-1 h-4 w-4 transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
          aria-hidden="true"
        />
        JD gốc
      </Button>
      {open ? (
        <pre
          id={regionId}
          className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 p-4 font-sans text-sm leading-relaxed"
        >
          {text.trim() || "(JD trống)"}
        </pre>
      ) : null}
    </section>
  );
}
