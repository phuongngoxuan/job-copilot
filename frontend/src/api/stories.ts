import { apiRequest } from "@/api/http";
import type { Story, StoryInput, StoryReview } from "@/types/story";

// Hàm gọi /api/stories (T-030a). Component dùng hook trong src/hooks/useStories.ts.

export function fetchStories(signal?: AbortSignal): Promise<Story[]> {
  return apiRequest<Story[]>("/api/stories", { signal });
}

export function createStory(input: StoryInput): Promise<Story> {
  return apiRequest<Story>("/api/stories", { method: "POST", body: JSON.stringify(input) });
}

/** PUT ghi đè toàn bộ story → luôn gửi đủ mọi trường. */
export function updateStory(id: number, input: StoryInput): Promise<Story> {
  return apiRequest<Story>(`/api/stories/${id}`, { method: "PUT", body: JSON.stringify(input) });
}

export function deleteStory(id: number): Promise<void> {
  return apiRequest<void>(`/api/stories/${id}`, { method: "DELETE" });
}

/** 503 khi AI lỗi/hết ngân sách → ApiError.message là câu tiếng Việt của server. */
export function reviewStory(id: number): Promise<StoryReview> {
  return apiRequest<StoryReview>(`/api/stories/${id}/review`, { method: "POST" });
}
