// Red/green flag là chuỗi do AI viết, theo prompt "mỗi flag kèm trích dẫn ngắn" (extract_jd_v1),
// vd. `OT thường xuyên: "sẵn sàng OT vào thứ 7"`. Backend lưu nguyên chuỗi (text[]), nên tách
// ở đây: nhãn ngắn để đọc lướt, trích dẫn để hiện khi hover (ui-spec 4.4).

export interface FlagParts {
  label: string;
  quotes: string[];
}

// Ngoặc kép thẳng hoặc cong — LLM dùng lẫn lộn. Không bắt ngoặc đơn vì hay gặp trong
// chữ thường ("team's", "it's").
const QUOTE_RE = /"([^"]+)"|“([^”]+)”/g;
// Thứ còn lại sau khi bỏ trích dẫn ở đuôi: chỉ dấu nối/ngoặc/khoảng trắng.
const SEPARATORS_ONLY = /^[\s:;,()\-–—]*$/u;

export function splitFlagQuotes(flag: string): FlagParts {
  const matches = [...flag.matchAll(QUOTE_RE)];
  const quotes = matches.map((m) => (m[1] ?? m[2] ?? "").trim()).filter(Boolean);
  const first = matches[0]?.index;
  if (first === undefined || quotes.length === 0) return { label: flag.trim(), quotes: [] };

  // Chỉ cắt khi trích dẫn nằm ở ĐUÔI ("Nhãn: «trích»"). Trích dẫn giữa câu là một phần ý
  // của câu ("JD ghi «…» nên …") — cắt đi thì nhãn mất nghĩa, nên giữ nguyên câu.
  const tail = flag.slice(first).replace(QUOTE_RE, "");
  if (!SEPARATORS_ONLY.test(tail)) return { label: flag.trim(), quotes };

  const label = flag
    .slice(0, first)
    .replace(/[\s:;,(\-–—]+$/u, "")
    .trim();
  return { label: label || (quotes[0] ?? flag.trim()), quotes };
}
