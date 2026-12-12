import { AlertTriangle, CheckCircle2 } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { splitFlagQuotes } from "@/lib/flags";

// Danh sách red/green flag. ui-spec 4.4: "Red flag hiển thị trích dẫn nguyên văn từ JD khi
// hover" — để người dùng tự kiểm AI có bịa không, thay vì tin nhãn tóm tắt.
// Thiết bị có chuột: tooltip (hover, hoặc focus bằng Tab). Màn cảm ứng (điện thoại, tablet)
// không hover được → trích dẫn in ngay dưới nhãn. Chia theo media `hover` chứ không theo độ
// rộng, vì iPad dọc rộng ≥ 768px nhưng vẫn không có hover.
const INLINE_ON_TOUCH = "[@media(hover:hover)]:hidden";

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
        // Flag chỉ gồm đúng một trích dẫn: nhãn đã là trích dẫn, tooltip sẽ lặp y nguyên.
        const hasExtraQuote = quotes.length > 0 && !(quotes.length === 1 && quotes[0] === label);
        return (
          // LLM có thể trả 2 flag trùng chữ → key kèm vị trí.
          <li key={`${i}-${item}`} className="flex gap-2">
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />
            {hasExtraQuote ? (
              <div className="flex min-w-0 flex-col gap-0.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    {/* span focus được: người dùng bàn phím cũng mở được tooltip. */}
                    <span
                      tabIndex={0}
                      className="w-fit rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:cursor-help [@media(hover:hover)]:underline [@media(hover:hover)]:decoration-muted-foreground [@media(hover:hover)]:decoration-dotted [@media(hover:hover)]:underline-offset-4"
                    >
                      {label}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="start" className="max-w-xs text-sm">
                    <p className="mb-1 text-xs text-muted-foreground">Trích từ JD:</p>
                    <QuoteText quotes={quotes} />
                  </TooltipContent>
                </Tooltip>
                {/* display:none khi có hover → trình đọc màn hình không đọc lặp với tooltip. */}
                <span className={`text-xs text-muted-foreground ${INLINE_ON_TOUCH}`}>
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
