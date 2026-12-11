import { AlertTriangle, CheckCircle2 } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { splitFlagQuotes } from "@/lib/flags";

// Danh sách red/green flag. ui-spec 4.4: "Red flag hiển thị trích dẫn nguyên văn từ JD khi
// hover" — để người dùng tự kiểm AI có bịa không, thay vì tin nhãn tóm tắt.
// Desktop: tooltip (hover hoặc focus bằng Tab). Mobile không có hover → trích dẫn in ngay dưới.

function QuoteText({ quotes }: { quotes: string[] }) {
  return (
    <>
      {quotes.map((quote, i) => (
        <q key={`${i}-${quote}`} className="block italic">
          {quote}
        </q>
      ))}
    </>
  );
}

export function FlagList({ items, tone }: { items: string[]; tone: "red" | "green" }) {
  const Icon = tone === "red" ? AlertTriangle : CheckCircle2;
  const color = tone === "red" ? "text-destructive" : "text-success";
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {items.map((item, i) => {
        const { label, quotes } = splitFlagQuotes(item);
        return (
          // LLM có thể trả 2 flag trùng chữ → key kèm vị trí.
          <li key={`${i}-${item}`} className="flex gap-2">
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />
            {quotes.length > 0 ? (
              <div className="flex min-w-0 flex-col gap-0.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    {/* span focus được: người dùng bàn phím cũng mở được tooltip. */}
                    <span
                      tabIndex={0}
                      className="w-fit cursor-help rounded-sm underline decoration-dotted decoration-muted-foreground underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {label}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="start" className="max-w-xs text-sm">
                    <p className="mb-1 text-xs text-muted-foreground">Trích từ JD:</p>
                    <QuoteText quotes={quotes} />
                  </TooltipContent>
                </Tooltip>
                {/* Ẩn bằng CSS trên desktop nên trình đọc màn hình không đọc lặp với tooltip. */}
                <span className="text-xs text-muted-foreground md:hidden">
                  <QuoteText quotes={quotes} />
                </span>
              </div>
            ) : (
              <span>{label}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
