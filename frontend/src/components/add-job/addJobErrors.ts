import { ApiError } from "@/api/http";

// Chuyển lỗi của POST /api/jobs thành thứ dialog hiển thị được. Tách khỏi component để test
// từng mã lỗi mà không cần render.

export type AddJobSource = "text" | "url";

export type AddJobErrorView =
  | { kind: "duplicate"; existingId: number }
  | { kind: "url"; message: string }
  | { kind: "other"; message: string };

const PASTE_HINT = "Không lấy được nội dung từ link này. Hãy dán nội dung JD vào tab “Dán text”.";

function existingIdOf(body: unknown): number | null {
  if (body && typeof body === "object" && "existing_id" in body) {
    const { existing_id: id } = body as { existing_id: unknown };
    if (typeof id === "number") return id;
  }
  return null;
}

/** `detail` khi là chuỗi; lỗi validate của FastAPI có `detail` là mảng → null. */
function stringDetailOf(body: unknown): string | null {
  if (body && typeof body === "object" && "detail" in body) {
    const { detail } = body as { detail: unknown };
    if (typeof detail === "string") return detail;
  }
  return null;
}

export function describeAddJobError(error: unknown, source: AddJobSource): AddJobErrorView {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      const existingId = existingIdOf(error.body);
      if (existingId !== null) return { kind: "duplicate", existingId };
    }
    if (error.status === 413) {
      return {
        kind: "other",
        message: "JD quá dài (tối đa 30.000 ký tự). Hãy bỏ bớt phần không liên quan.",
      };
    }
    const detail = stringDetailOf(error.body);
    if (error.status === 422 && source === "url") {
      // Lỗi tải trang (FetchError) có detail tiếng Việt viết sẵn cho người dùng → giữ nguyên.
      return { kind: "url", message: detail ?? PASTE_HINT };
    }
    // Lỗi 4xx khác có detail chuỗi (vd. 409 thiếu existing_id) là lỗi của dữ liệu gửi lên, không
    // phải "máy chủ hỏng" → hiện đúng lý do.
    if (error.status < 500 && detail !== null) {
      return { kind: "other", message: detail };
    }
  }
  return {
    kind: "other",
    message: "Không thêm được JD. Máy chủ gặp lỗi hoặc mất kết nối — thử lại sau ít phút.",
  };
}

/** Kiểm link ở client để báo ngay, khỏi chờ round-trip. null = hợp lệ. */
export function validateJobUrl(raw: string): string | null {
  const value = raw.trim();
  if (!/^https?:\/\//i.test(value)) return "Link phải bắt đầu bằng http:// hoặc https://";
  try {
    const url = new URL(value);
    if (!url.hostname) return "Link không hợp lệ";
  } catch {
    return "Link không hợp lệ";
  }
  return null;
}
