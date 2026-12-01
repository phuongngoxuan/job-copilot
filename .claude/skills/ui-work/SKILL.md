---
name: ui-work
description: Quy trình làm giao diện cho Job Copilot theo design system trong docs/ui-spec.md — dùng shadcn/ui, design tokens, đủ trạng thái loading/empty/error, responsive, dark mode, và tự kiểm tra bằng screenshot Playwright. Dùng cho mọi task có thay đổi trong frontend/src.
---

# Làm UI

1. Đọc `docs/ui-spec.md`: mục 2 (tokens), mục 3 (quy tắc chung), và mục của màn hình đang làm.
2. Component: ưu tiên `src/components/ui/*` (shadcn). Thiếu thì `npx shadcn@latest add <tên>`. Không tự viết lại button, input, dialog, dropdown, tabs, toast, table.
3. Màu/khoảng cách/bo góc: chỉ dùng class Tailwind ánh xạ tới token (`bg-background`, `text-muted-foreground`, `border-border`, `bg-primary`...). Không viết mã màu hex trong `.tsx`.
4. Mỗi màn hình có dữ liệu phải có đủ 3 trạng thái:
   - Loading: `Skeleton` đúng hình dạng nội dung (không dùng spinner toàn trang).
   - Empty: icon + 1 câu giải thích + nút hành động chính.
   - Error: thông báo dễ hiểu + nút "Thử lại" (gọi `refetch`).
5. Dữ liệu qua TanStack Query hook trong `src/api/` (`useJobs`, `useJob`...). Mutation dùng optimistic update khi hợp lý (đổi trạng thái tracker).
6. Responsive: thiết kế cho 1280px, kiểm tra 375px. Bảng → danh sách thẻ trên mobile.
7. Accessibility: label cho mọi input, `aria-label` cho nút chỉ có icon, điều hướng được bằng bàn phím.
8. Viết/ cập nhật test Playwright trong `frontend/tests/visual/<page>.spec.ts`: chụp 4 ảnh (1280/375 × light/dark) vào `test-results/screens/`.
9. Gọi subagent `ui-reviewer`. Sửa đến khi APPROVE (tối đa 2 vòng).
10. Đính 2 ảnh (1280 light, 375 dark) vào PR (đường dẫn artifact CI hoặc ảnh commit trong `docs/screens/`).
