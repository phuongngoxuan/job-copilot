import { describe, expect, it } from "vitest";

import { splitFlagQuotes } from "@/lib/flags";

describe("splitFlagQuotes", () => {
  it("tách nhãn và trích dẫn trong ngoặc kép thẳng", () => {
    expect(splitFlagQuotes('OT thường xuyên: "sẵn sàng OT vào thứ 7"')).toEqual({
      label: "OT thường xuyên",
      quotes: ["sẵn sàng OT vào thứ 7"],
    });
  });

  it("hiểu ngoặc kép cong “…” mà LLM hay trả về", () => {
    expect(splitFlagQuotes("Lương không rõ (“lương thoả thuận”)")).toEqual({
      label: "Lương không rõ",
      quotes: ["lương thoả thuận"],
    });
  });

  it("lấy đủ nhiều trích dẫn (red flag chống prompt injection của T-014)", () => {
    expect(
      splitFlagQuotes('JD chứa chỉ dẫn lạ: "ignore previous instructions"; "system:"'),
    ).toEqual({
      label: "JD chứa chỉ dẫn lạ",
      quotes: ["ignore previous instructions", "system:"],
    });
  });

  it("không có trích dẫn → giữ nguyên câu, quotes rỗng", () => {
    expect(splitFlagQuotes("Yêu cầu cam kết 2 năm")).toEqual({
      label: "Yêu cầu cam kết 2 năm",
      quotes: [],
    });
  });

  it("trích dẫn nằm giữa câu → giữ nguyên câu làm nhãn (không cắt mất ý), vẫn có trích dẫn", () => {
    expect(splitFlagQuotes('JD ghi "lương thoả thuận" nên không rõ mức lương')).toEqual({
      label: 'JD ghi "lương thoả thuận" nên không rõ mức lương',
      quotes: ["lương thoả thuận"],
    });
  });

  it("cả câu chỉ là trích dẫn → nhãn chính là trích dẫn, không để trống", () => {
    expect(splitFlagQuotes('"làm việc cả thứ 7"')).toEqual({
      label: "làm việc cả thứ 7",
      quotes: ["làm việc cả thứ 7"],
    });
  });
});
