import { AlertCircle, RefreshCw } from "lucide-react";

import { ProfileForm } from "@/components/settings/ProfileForm";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/hooks/useProfile";

// Cài đặt (ui-spec 4.12). Hiện có phần Hồ sơ (T-020b); trọng số, nguồn dữ liệu, AI, giọng nói
// thuộc các task sau.

function LoadingProfile() {
  // Cùng khung với form (tiêu đề, danh sách kỹ năng, lưới 2 cột, CV) để nội dung không nhảy.
  return (
    <div
      className="flex flex-col gap-6 rounded-xl border border-border p-4 md:p-6"
      aria-busy="true"
    >
      <span className="sr-only">Đang tải hồ sơ…</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-4 w-2/3 max-w-md" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-28 w-full" />
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

export function SettingsPage() {
  const query = useProfile();

  let content;
  if (query.isPending) content = <LoadingProfile />;
  else if (query.isError) {
    content = (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-12 text-center"
      >
        <AlertCircle className="h-10 w-10 text-destructive" aria-hidden="true" />
        <p className="font-medium">Không tải được hồ sơ</p>
        <p className="text-sm text-muted-foreground">
          Máy chủ gặp lỗi hoặc mất kết nối. Thử lại sau ít phút.
        </p>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Chi tiết</summary>
          {query.error.message}
        </details>
        <Button variant="outline" className="h-10 md:h-9" onClick={() => void query.refetch()}>
          <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thử lại
        </Button>
      </div>
    );
  } else {
    // key: lưu xong updated_at đổi → form dựng lại từ bản server (đã normalize kỹ năng).
    content = <ProfileForm key={query.data.updated_at ?? "new"} profile={query.data} />;
  }

  return <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">{content}</div>;
}
