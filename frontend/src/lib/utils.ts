import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// Helper chuẩn của shadcn/ui: gộp class Tailwind, class sau thắng class trước.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
