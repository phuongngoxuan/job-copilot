import { QueryClient } from "@tanstack/react-query";

// Cấu hình chung cho mọi hook trong src/api — các task sau sẽ thêm hook cụ thể
// (useJobs, useJob, ...) nhưng đều dùng client này, không gọi fetch trực tiếp
// trong component (CLAUDE.md: gọi API qua TanStack Query).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});
