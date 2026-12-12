import { apiRequest } from "@/api/http";
import type { Profile, ProfileInput } from "@/types/profile";

// Hàm gọi /api/profile (T-020a). Component dùng hook trong src/hooks/useProfile.ts.

export function fetchProfile(signal?: AbortSignal): Promise<Profile> {
  return apiRequest<Profile>("/api/profile", { signal });
}

/** 422 khi validate lỗi (lương ≤ 0, mức kỹ năng ngoài 1–5…) → ApiError với body FastAPI. */
export function saveProfile(input: ProfileInput): Promise<Profile> {
  return apiRequest<Profile>("/api/profile", { method: "PUT", body: JSON.stringify(input) });
}

export function fetchSkillOptions(signal?: AbortSignal): Promise<string[]> {
  return apiRequest<string[]>("/api/profile/skill-options", { signal });
}
