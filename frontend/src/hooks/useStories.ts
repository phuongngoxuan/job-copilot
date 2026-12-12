import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { createStory, deleteStory, fetchStories, reviewStory, updateStory } from "@/api/stories";
import type { Story, StoryInput } from "@/types/story";

export const STORIES_KEY = ["stories"] as const;

export function useStories() {
  return useQuery({
    queryKey: STORIES_KEY,
    queryFn: ({ signal }) => fetchStories(signal),
    // Editor đang mở có bản sao riêng của story; refetch khi quay lại tab không có lợi gì.
    refetchOnWindowFocus: false,
  });
}

/** Tạo (id = null) hoặc ghi đè story. Server trả bản đã normalize → đặt thẳng vào cache. */
export function useSaveStory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number | null; input: StoryInput }) =>
      id === null ? createStory(input) : updateStory(id, input),
    onSuccess: (saved) => {
      // Danh sách sắp theo "sửa gần nhất" (giống backend) → đưa story vừa lưu lên đầu.
      client.setQueryData<Story[]>(STORIES_KEY, (old = []) => [
        saved,
        ...old.filter((story) => story.id !== saved.id),
      ]);
    },
  });
}

export function useDeleteStory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deleteStory,
    onSuccess: (_, id) => {
      client.setQueryData<Story[]>(STORIES_KEY, (old = []) => old.filter((s) => s.id !== id));
    },
  });
}

/** Không cache: kết quả gắn với đúng nội dung lúc bấm, sửa story xong là cũ. */
export function useReviewStory() {
  return useMutation({ mutationFn: reviewStory });
}
