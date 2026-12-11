import { AlertCircle, Info, Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { SkillEditor } from "@/components/settings/SkillEditor";
import { TagInput } from "@/components/settings/TagInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSaveProfile, useSkillOptions } from "@/hooks/useProfile";
import { formatFullDate, formatRelativeDate } from "@/lib/format";
import {
  draftFromProfile,
  draftToInput,
  fieldErrorsFromApi,
  MAX_CV_CHARS,
  validateDraft,
  type ProfileDraft,
  type ProfileErrors,
  type TagField,
} from "@/lib/profileForm";
import { cn, INVALID_FIELD } from "@/lib/utils";
import type { Profile } from "@/types/profile";

// Form Hồ sơ (ui-spec 4.12). PUT là ghi đè toàn bộ → form luôn gửi đủ mọi trường.
// Trang đặt key={updated_at}: lưu xong form dựng lại từ bản server đã normalize.

// Giá trị company_type mà bước trích xuất JD dùng (prompts/extract_jd_v1.md) — chọn đúng
// các giá trị này thì chấm điểm (T-021) so khớp trực tiếp được.
const COMPANY_TYPES = ["product", "outsource", "startup", "bank"];

function Field({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-1.5">{children}</div>;
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const save = useSaveProfile();
  const skillOptions = useSkillOptions();
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFromProfile(profile));
  const [errors, setErrors] = useState<ProfileErrors>({});
  const salaryRef = useRef<HTMLInputElement>(null);
  const cvRef = useRef<HTMLTextAreaElement>(null);

  // So bản gửi đi (không so draft) để "35" và " 35 " không bị coi là đã sửa.
  const dirty =
    JSON.stringify(draftToInput(draft)) !== JSON.stringify(draftToInput(draftFromProfile(profile)));

  const update = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    // Sửa ô nào thì bỏ lỗi của ô đó; lỗi chung cũng bỏ vì người dùng đang xử lý.
    const errorKey = key === "salary" ? "salary_expect_min" : key === "cv" ? "full_cv_text" : key;
    setErrors((prev) => ({ ...prev, [errorKey]: undefined, form: undefined }));
  };

  const tagProps = (field: TagField) => ({
    values: draft[field],
    onChange: (values: string[]) => update(field, values),
    text: draft.tagText[field],
    onTextChange: (text: string) => setDraft((prev) => ({ ...prev, tagText: { ...prev.tagText, [field]: text } })),
    error: errors[field],
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = validateDraft(draft);
    setErrors(found);
    if (found.salary_expect_min) {
      salaryRef.current?.focus();
      return;
    }
    if (found.full_cv_text) {
      cvRef.current?.focus();
      return;
    }
    save.mutate(draftToInput(draft), {
      onSuccess: () => toast.success("Đã lưu hồ sơ"),
      onError: (error) => setErrors(fieldErrorsFromApi(error)),
    });
  };

  const cvTooLong = draft.cv.length > MAX_CV_CHARS;

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="profile-heading"
      className="flex flex-col rounded-xl border border-border bg-card"
    >
      <div className="flex flex-col gap-6 p-4 md:p-6">
        <header className="flex flex-col gap-1">
          <h2 id="profile-heading" className="text-xl font-semibold">
            Hồ sơ
          </h2>
          <p className="text-sm text-muted-foreground">
            Dùng để chấm điểm mức phù hợp của JD và gợi ý khi chuẩn bị phỏng vấn.
          </p>
        </header>

        {profile.updated_at === null ? (
          <div className="flex gap-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="font-medium">Chưa có hồ sơ</p>
              <p className="text-muted-foreground">
                Thêm kỹ năng, lương mong muốn và địa điểm rồi bấm “Lưu hồ sơ” để bắt đầu chấm điểm JD.
              </p>
            </div>
          </div>
        ) : null}

        <SkillEditor
          skills={draft.skills}
          onChange={(skills) => update("skills", skills)}
          pending={draft.newSkill}
          onPendingChange={(newSkill) => setDraft((prev) => ({ ...prev, newSkill }))}
          options={skillOptions.data ?? []}
          error={errors.skills}
        />

        <div className="grid gap-6 md:grid-cols-2">
          <Field>
            <label htmlFor="profile-salary" className="text-sm font-medium">
              Lương mong muốn tối thiểu
            </label>
            <div className="relative">
              <Input
                id="profile-salary"
                ref={salaryRef}
                inputMode="numeric"
                value={draft.salary}
                onChange={(event) => update("salary", event.target.value)}
                placeholder="vd. 30"
                aria-invalid={errors.salary_expect_min ? true : undefined}
                aria-describedby="profile-salary-hint"
                className={cn("h-10 pr-24 tabular-nums md:h-9", INVALID_FIELD)}
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
                triệu/tháng
              </span>
            </div>
            <p
              id="profile-salary-hint"
              className={cn(
                "text-xs",
                errors.salary_expect_min ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {errors.salary_expect_min ?? "Triệu VND mỗi tháng. Để trống nếu chưa muốn đặt."}
            </p>
          </Field>
          <TagInput
            label="Vị trí mục tiêu"
            inputLabel="Thêm vị trí mục tiêu"
            placeholder="vd. Backend Engineer"
            {...tagProps("target_roles")}
          />
          <TagInput
            label="Địa điểm"
            inputLabel="Thêm địa điểm"
            placeholder="vd. Hà Nội, Remote"
            {...tagProps("preferred_locations")}
          />
          <TagInput
            label="Loại công ty"
            inputLabel="Thêm loại công ty"
            placeholder="product, outsource, startup, bank"
            suggestions={COMPANY_TYPES}
            {...tagProps("preferred_company_types")}
          />
        </div>

        <TagInput
          label="Dealbreakers"
          inputLabel="Thêm dealbreaker"
          placeholder="vd. OT cuối tuần, onsite 100%"
          {...tagProps("dealbreakers")}
        />

        <Field>
          <label htmlFor="profile-cv" className="text-sm font-medium">
            CV (dán text)
          </label>
          <Textarea
            id="profile-cv"
            ref={cvRef}
            value={draft.cv}
            onChange={(event) => update("cv", event.target.value)}
            placeholder="Dán nội dung CV: kinh nghiệm, dự án, kỹ năng…"
            aria-invalid={cvTooLong || errors.full_cv_text ? true : undefined}
            aria-describedby="profile-cv-hint"
            className={cn("h-48 resize-y", INVALID_FIELD)}
          />
          <p
            id="profile-cv-hint"
            className={cn(
              "flex justify-between gap-2 text-xs",
              cvTooLong || errors.full_cv_text ? "text-destructive" : "text-muted-foreground",
            )}
          >
            <span>{errors.full_cv_text ?? (cvTooLong ? "CV quá dài." : "Dán text thuần, không cần định dạng.")}</span>
            <span className="tabular-nums">
              {draft.cv.length.toLocaleString("vi-VN")}/{MAX_CV_CHARS.toLocaleString("vi-VN")} ký tự
            </span>
          </p>
        </Field>
      </div>

      {/* Form dài → thanh lưu dính đáy để không phải cuộn xuống cuối mới bấm được.
          Bottom âm = padding của <main> (p-4 / md:p-6 trong AppShell): sticky tính theo mép
          trong padding, để bottom-0 thì nội dung lọt qua khe 16–24px bên dưới thanh. */}
      <div className="sticky -bottom-4 flex items-center gap-3 rounded-b-xl border-t border-border bg-card p-4 md:-bottom-6 md:px-6">
        <div className="min-w-0 flex-1 text-xs text-muted-foreground">
          {errors.form ? (
            <p role="alert" className="flex items-center gap-1.5 text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {errors.form}
            </p>
          ) : profile.updated_at ? (
            <span title={formatFullDate(profile.updated_at)}>
              Lưu lần cuối {formatRelativeDate(profile.updated_at)}
              {dirty ? " · có thay đổi chưa lưu" : ""}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 gap-2">
          {dirty ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 md:h-9"
              disabled={save.isPending}
              onClick={() => {
                setDraft(draftFromProfile(profile));
                setErrors({});
              }}
            >
              Hoàn tác
            </Button>
          ) : null}
          <Button type="submit" className="h-10 md:h-9" disabled={save.isPending}>
            {save.isPending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : null}
            Lưu hồ sơ
          </Button>
        </div>
      </div>
    </form>
  );
}
