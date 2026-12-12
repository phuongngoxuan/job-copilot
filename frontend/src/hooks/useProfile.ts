import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchProfile, fetchSkillOptions, saveProfile } from "@/api/profile";

export const PROFILE_KEY = ["profile"] as const;

export function useProfile() {
  return useQuery({
    queryKey: PROFILE_KEY,
    queryFn: ({ signal }) => fetchProfile(signal),
    // Form đang sửa dở không được bị ghi đè khi người dùng quay lại tab trình duyệt.
    refetchOnWindowFocus: false,
  });
}

/** Danh sách kỹ năng chuẩn cho autocomplete; gần như không đổi nên cache lâu. */
export function useSkillOptions() {
  return useQuery({
    queryKey: [...PROFILE_KEY, "skill-options"],
    queryFn: ({ signal }) => fetchSkillOptions(signal),
    staleTime: Infinity,
  });
}

export function useSaveProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: saveProfile,
    // Server trả hồ sơ đã normalize (alias → tên chuẩn, gộp trùng) → đặt thẳng vào cache
    // để form hiện đúng cái đã lưu mà không cần GET thêm.
    // Thống kê phụ thuộc kỹ năng của profile (`owned` ở Thị trường, "Giá của bạn" ở Lương)
    // → làm cũ để lần mở trang sau tính lại theo hồ sơ mới.
    onSuccess: (saved) => {
      client.setQueryData(PROFILE_KEY, saved);
      void client.invalidateQueries({ queryKey: ["stats"] });
    },
  });
}
