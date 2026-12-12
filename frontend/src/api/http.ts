// Nơi DUY NHẤT gọi fetch (T-006b: fetch chỉ được nằm trong src/api/**).

export class ApiError extends Error {
  // Khai báo field tường minh: tsconfig bật erasableSyntaxOnly nên không dùng parameter property.
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

function detailOf(body: unknown): string | null {
  if (body && typeof body === "object" && "detail" in body) {
    const { detail } = body as { detail: unknown };
    if (typeof detail === "string") return detail;
  }
  return null;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  if (response.status === 204) return undefined as T;
  // Lỗi proxy/500 có thể trả HTML, nên không giả định body luôn là JSON.
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      response.status,
      detailOf(body) ?? `Lỗi máy chủ (${response.status})`,
      body,
    );
  }
  return body as T;
}
