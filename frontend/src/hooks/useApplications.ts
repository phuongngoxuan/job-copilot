import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { fetchApplications, fetchFunnel, patchApplicationStatus } from "@/api/applications";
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

// Key con của APPLICATIONS_KEY: invalidate sau mỗi lần đổi trạng thái (khớp theo tiền tố)
// tự tải lại cả phễu, không phải nhớ gọi riêng.
const FUNNEL_KEY = [...APPLICATIONS_KEY, "funnel"] as const;

export function useApplicationFunnel() {
  return useQuery({
    queryKey: FUNNEL_KEY,
    queryFn: ({ signal }) => fetchFunnel(signal),
  });
}

interface MoveVars {
  id: number;
  status: ApplicationStatus;
  /** Có = lần chuyển do bấm "Hoàn tác": gửi kèm applied_at cũ, không hiện toast hoàn tác lồng nhau. */
  undoAppliedAt?: string | null;
}

interface MoveContext {
  /** Bản của riêng thẻ này trước khi kéo — để rollback/hoàn tác chỉ đụng đúng thẻ đó. */
  before: Application | undefined;
}

/**
 * Đổi trạng thái kiểu lạc quan (ui-spec 4.5): thẻ sang cột mới ngay khi thả, PATCH chạy nền;
 * lỗi thì trả thẻ về chỗ cũ. Thành công → toast có nút "Hoàn tác" (PATCH ngược lại).
 */
export function useMoveApplication() {
  const client = useQueryClient();
  const current = (id: number) =>
    client.getQueryData<Application[]>(APPLICATIONS_KEY)?.find((a) => a.id === id);

  const mutation = useMutation<Application, Error, MoveVars, MoveContext>({
    mutationKey: MOVE_KEY,
    mutationFn: ({ id, status, undoAppliedAt }) =>
      patchApplicationStatus(
        id,
        undoAppliedAt === undefined ? { status } : { status, applied_at: undoAppliedAt },
      ),
    onMutate: async ({ id, status }) => {
      // Huỷ GET đang chạy: nếu nó về sau, nó sẽ ghi đè bản lạc quan bằng dữ liệu cũ.
      await client.cancelQueries({ queryKey: APPLICATIONS_KEY, exact: true });
      const list = client.getQueryData<Application[]>(APPLICATIONS_KEY);
      if (list) client.setQueryData(APPLICATIONS_KEY, withStatus(list, id, status));
      return { before: list?.find((a) => a.id === id) };
    },
    onError: (error, { id }, context) => {
      // Chỉ trả lại đúng thẻ này: các thẻ khác có thể đang được kéo, không được xoá bản lạc quan của chúng.
      const before = context?.before;
      if (before) {
        client.setQueryData<Application[]>(APPLICATIONS_KEY, (list) =>
          list?.map((a) => (a.id === id ? before : a)),
        );
      }
      // Lỗi giữ đến khi đóng (ui-spec 3): thẻ đã nhảy về cột cũ, người dùng cần đọc được lý do.
      toast.error("Không đổi được trạng thái", { description: error.message, duration: Infinity });
    },
    onSuccess: (_data, { id, status, undoAppliedAt }, context) => {
      const before = context.before;
      if (undoAppliedAt !== undefined || before === undefined) return;
      toast.success(`Đã chuyển sang “${STATUS_LABEL[status]}”`, {
        // Một toast cho mỗi thẻ: lần chuyển mới thay toast cũ, không để nút hoàn tác lỗi thời.
        id: `application-move-${id}`,
        duration: 3000,
        action: {
          label: "Hoàn tác",
          onClick: () => {
            // Thẻ đã đổi tiếp sang trạng thái khác thì "hoàn tác" lần cũ sẽ nhảy cóc — bỏ qua.
            if (current(id)?.status !== status) {
              toast.info("Thẻ đã đổi sang trạng thái khác, không hoàn tác được");
              return;
            }
            mutation.mutate({ id, status: before.status, undoAppliedAt: before.applied_at });
          },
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
