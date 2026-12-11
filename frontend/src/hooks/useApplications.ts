import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { fetchApplications, patchApplicationStatus } from "@/api/applications";
import { STATUS_LABEL, withStatus } from "@/lib/tracker";
import type { Application, ApplicationStatus } from "@/types/application";

export const APPLICATIONS_KEY = ["applications"] as const;
const MOVE_KEY = [...APPLICATIONS_KEY, "move"] as const;

export function useApplications() {
  return useQuery({
    queryKey: APPLICATIONS_KEY,
    queryFn: ({ signal }) => fetchApplications(signal),
  });
}

interface MoveVars {
  id: number;
  status: ApplicationStatus;
  /** Lần chuyển do bấm "Hoàn tác" — không hiện thêm toast hoàn tác lồng nhau. */
  isUndo?: boolean;
}

interface MoveContext {
  previous: Application[] | undefined;
  from: ApplicationStatus | undefined;
}

/**
 * Đổi trạng thái kiểu lạc quan (ui-spec 4.5): thẻ sang cột mới ngay khi thả, PATCH chạy nền;
 * lỗi thì trả thẻ về chỗ cũ. Thành công → toast có nút "Hoàn tác" (PATCH ngược lại).
 */
export function useMoveApplication() {
  const client = useQueryClient();
  const mutation = useMutation<Application, Error, MoveVars, MoveContext>({
    mutationKey: MOVE_KEY,
    mutationFn: ({ id, status }) => patchApplicationStatus(id, status),
    onMutate: async ({ id, status }) => {
      // Huỷ GET đang chạy: nếu nó về sau, nó sẽ ghi đè bản lạc quan bằng dữ liệu cũ.
      await client.cancelQueries({ queryKey: APPLICATIONS_KEY, exact: true });
      const previous = client.getQueryData<Application[]>(APPLICATIONS_KEY);
      const from = previous?.find((a) => a.id === id)?.status;
      if (previous) client.setQueryData(APPLICATIONS_KEY, withStatus(previous, id, status));
      return { previous, from };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) client.setQueryData(APPLICATIONS_KEY, context.previous);
      toast.error(`Không đổi được trạng thái: ${error.message}`);
    },
    onSuccess: (_data, { id, status, isUndo }, context) => {
      const from = context.from;
      if (isUndo || from === undefined) return;
      toast.success(`Đã chuyển sang “${STATUS_LABEL[status]}”`, {
        action: {
          label: "Hoàn tác",
          onClick: () => mutation.mutate({ id, status: from, isUndo: true }),
        },
      });
    },
    onSettled: () => {
      // Kéo liên tiếp nhiều thẻ: chỉ tải lại khi PATCH cuối cùng xong, tránh GET giữa chừng
      // trả về bản chưa có các lần kéo sau làm thẻ nhảy qua lại.
      if (client.isMutating({ mutationKey: MOVE_KEY }) <= 1) {
        void client.invalidateQueries({ queryKey: APPLICATIONS_KEY });
      }
    },
  });
  return mutation;
}
