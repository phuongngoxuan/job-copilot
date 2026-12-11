import { describe, expect, it } from "vitest";

import { ApiError } from "@/api/http";
import { describeAddJobError, validateJobUrl } from "@/components/add-job/addJobErrors";

describe("describeAddJobError", () => {
  it("409 → duplicate kèm existing_id", () => {
    const error = new ApiError(409, "JD này đã có trong hệ thống.", {
      detail: "JD này đã có trong hệ thống.",
      existing_id: 7,
    });
    expect(describeAddJobError(error, "text")).toEqual({ kind: "duplicate", existingId: 7 });
  });

  it("409 thiếu existing_id → lỗi thường, không crash", () => {
    const error = new ApiError(409, "trùng", { detail: "trùng" });
    expect(describeAddJobError(error, "text").kind).toBe("other");
  });

  it("422 ở tab URL → gợi ý dán text, giữ thông báo của backend", () => {
    const detail = "Trang yêu cầu đăng nhập. Hãy dán nội dung JD.";
    // Đúng dạng body backend trả (api/jobs.py `_fetch_failed`).
    const error = new ApiError(422, detail, { detail });
    expect(describeAddJobError(error, "url")).toEqual({
      kind: "url",
      message: "Trang yêu cầu đăng nhập. Hãy dán nội dung JD.",
    });
  });

  it("422 không có detail chuỗi (lỗi validate) ở tab URL → câu chung dễ hiểu", () => {
    const error = new ApiError(422, "Lỗi máy chủ (422)", { detail: [{ msg: "x" }] });
    const described = describeAddJobError(error, "url");
    expect(described.kind).toBe("url");
    expect(described.kind === "url" && described.message).toMatch(/dán nội dung JD/);
  });

  it("413 → báo JD quá dài", () => {
    const error = new ApiError(413, "too large", {});
    const described = describeAddJobError(error, "text");
    expect(described.kind === "other" && described.message).toMatch(/quá dài/);
  });

  it("4xx khác có detail chuỗi → hiện đúng lý do của backend, không đổ cho máy chủ", () => {
    const error = new ApiError(422, "send exactly one of 'text' or 'url'", {
      detail: "send exactly one of 'text' or 'url'",
    });
    expect(describeAddJobError(error, "text")).toEqual({
      kind: "other",
      message: "send exactly one of 'text' or 'url'",
    });
  });

  it("4xx không có detail chuỗi → thông báo chung", () => {
    const error = new ApiError(422, "Lỗi máy chủ (422)", { detail: [{ msg: "x" }] });
    const described = describeAddJobError(error, "text");
    expect(described.kind === "other" && described.message).toMatch(/Không thêm được JD/);
  });

  it("lỗi mạng/500 → thông báo chung", () => {
    const described = describeAddJobError(new TypeError("Failed to fetch"), "text");
    expect(described.kind === "other" && described.message).toMatch(/Không thêm được JD/);
  });
});

describe("validateJobUrl", () => {
  it.each([
    ["https://itviec.com/it-jobs/backend-123", null],
    ["  http://example.com/jd  ", null],
    ["itviec.com/jobs", "Link phải bắt đầu bằng http:// hoặc https://"],
    ["ftp://example.com/jd", "Link phải bắt đầu bằng http:// hoặc https://"],
    ["https://", "Link không hợp lệ"],
  ])("%s → %s", (url, expected) => {
    expect(validateJobUrl(url)).toBe(expected);
  });
});
