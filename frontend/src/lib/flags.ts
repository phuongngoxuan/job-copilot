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

export function splitFlagQuotes(flag: string): FlagParts {
  const quotes: string[] = [];
  for (const match of flag.matchAll(QUOTE_RE)) {
    const quote = (match[1] ?? match[2] ?? "").trim();
    if (quote) quotes.push(quote);
  }
  // Bỏ trích dẫn và dấu nối còn sót (":", ";", "-", ngoặc rỗng) ở cuối nhãn.
  const label = flag
    .replace(QUOTE_RE, "")
    .replace(/\(\s*\)/g, "")
    .replace(/[\s:;,\-–—]+$/u, "")
    .trim();
  return { label: label || quotes[0] || flag.trim(), quotes };
}
