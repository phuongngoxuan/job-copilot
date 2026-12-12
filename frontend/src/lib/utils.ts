import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// Helper chuẩn của shadcn/ui: gộp class Tailwind, class sau thắng class trước.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

// Input/Textarea của shadcn không tự đổi màu khi aria-invalid → thêm class này ở chỗ dùng.
export const INVALID_FIELD =
  "aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive";
