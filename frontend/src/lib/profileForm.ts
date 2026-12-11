import { ApiError } from "@/api/http";
import type { Profile, ProfileInput, SkillLevel } from "@/types/profile";

// Logic thuần của form Hồ sơ (T-020b), tách khỏi component để test bằng vitest.

/** Giới hạn khớp backend (schemas/profile.py) — chặn sớm để khỏi đợi round trip 422. */
export const MAX_CV_CHARS = 50_000;
export const MAX_SALARY = 10_000;
export const DEFAULT_SKILL_LEVEL = 3;

export type TagField =
  "target_roles" | "preferred_locations" | "preferred_company_types" | "dealbreakers";

/**
 * Trạng thái form: lương/CV giữ dạng chuỗi như người dùng gõ, chỉ đổi kiểu khi gửi.
 * Chữ đang gõ dở trong ô "Thêm kỹ năng"/"Thêm địa điểm"… cũng nằm ở đây: bấm Lưu khi chưa
 * Enter vẫn được lưu, "Hoàn tác" xoá luôn, và tính là "có thay đổi chưa lưu".
 */
export interface ProfileDraft extends Record<TagField, string[]> {
  cv: string;
  salary: string;
  skills: SkillLevel[];
  newSkill: SkillLevel;
  tagText: Record<TagField, string>;
}

export type ProfileErrorKey = "salary_expect_min" | "full_cv_text" | "skills" | TagField | "form";
export type ProfileErrors = Partial<Record<ProfileErrorKey, string>>;

export function draftFromProfile(profile: Profile): ProfileDraft {
  return {
    cv: profile.full_cv_text ?? "",
    salary: profile.salary_expect_min === null ? "" : String(profile.salary_expect_min),
    skills: profile.skills,
    target_roles: profile.target_roles,
    preferred_locations: profile.preferred_locations,
    preferred_company_types: profile.preferred_company_types,
    dealbreakers: profile.dealbreakers,
    newSkill: { name: "", level: DEFAULT_SKILL_LEVEL },
    tagText: {
      target_roles: "",
      preferred_locations: "",
      preferred_company_types: "",
      dealbreakers: "",
    },
  };
}

/** Body cho PUT: gộp cả chữ đang gõ dở (chưa Enter) vào danh sách tương ứng. */
export function draftToInput(draft: ProfileDraft): ProfileInput {
  const salary = draft.salary.trim();
  const tags = (field: TagField) => addTag(draft[field], draft.tagText[field]);
  return {
    full_cv_text: draft.cv.trim() === "" ? null : draft.cv,
    skills: addSkill(draft.skills, draft.newSkill.name, draft.newSkill.level),
    target_roles: tags("target_roles"),
    salary_expect_min: salary === "" ? null : Number(salary),
    preferred_locations: tags("preferred_locations"),
    preferred_company_types: tags("preferred_company_types"),
    dealbreakers: tags("dealbreakers"),
  };
}

const SALARY_MESSAGE = `Lương phải là số nguyên lớn hơn 0 và không quá ${MAX_SALARY.toLocaleString("vi-VN")} (triệu VND/tháng).`;
const CV_MESSAGE = `CV quá dài — tối đa ${MAX_CV_CHARS.toLocaleString("vi-VN")} ký tự.`;
const SKILLS_MESSAGE = "Kỹ năng không hợp lệ: tên tối đa 60 ký tự, mức 1–5, tối đa 50 kỹ năng.";
const TAG_MESSAGE = "Mỗi mục tối đa 120 ký tự, tối đa 50 mục.";

export function validateDraft(draft: ProfileDraft): ProfileErrors {
  const errors: ProfileErrors = {};
  const salary = draft.salary.trim();
  // Regex thay vì Number(): Number("12.5") / Number("1e3") vẫn ra số nhưng backend cần int.
  if (
    salary !== "" &&
    (!/^\d+$/.test(salary) || Number(salary) <= 0 || Number(salary) > MAX_SALARY)
  ) {
    errors.salary_expect_min = SALARY_MESSAGE;
  }
  if (draft.cv.length > MAX_CV_CHARS) errors.full_cv_text = CV_MESSAGE;
  return errors;
}

const FIELD_MESSAGES: Record<Exclude<ProfileErrorKey, "form">, string> = {
  salary_expect_min: SALARY_MESSAGE,
  full_cv_text: CV_MESSAGE,
  skills: SKILLS_MESSAGE,
  target_roles: TAG_MESSAGE,
  preferred_locations: TAG_MESSAGE,
  preferred_company_types: TAG_MESSAGE,
  dealbreakers: TAG_MESSAGE,
};

function isFieldKey(value: unknown): value is keyof typeof FIELD_MESSAGES {
  return typeof value === "string" && value in FIELD_MESSAGES;
}

/**
 * Lỗi khi lưu → lỗi theo từng ô. 422 của FastAPI có `detail: [{loc: ["body", field, ...]}]`;
 * thông báo gốc tiếng Anh nên thay bằng câu tiếng Việt theo field.
 */
export function fieldErrorsFromApi(error: unknown): ProfileErrors {
  if (error instanceof ApiError && error.status === 422) {
    const detail = (error.body as { detail?: unknown } | null)?.detail;
    const errors: ProfileErrors = {};
    if (Array.isArray(detail)) {
      for (const item of detail) {
        const field = (item as { loc?: unknown[] }).loc?.[1];
        if (isFieldKey(field)) errors[field] = FIELD_MESSAGES[field];
      }
    }
    if (Object.keys(errors).length > 0) return errors;
  }
  const message = error instanceof Error ? error.message : String(error);
  return { form: `Không lưu được hồ sơ: ${message}` };
}

function clean(value: string): string {
  return value.split(/\s+/).filter(Boolean).join(" ");
}

/**
 * Thêm tag, bỏ trống và trùng (không phân biệt hoa thường) — giống backend để form khỏi "nhảy"
 * sau khi lưu. Tách theo dấu phẩy: dán "Hà Nội, Remote" thành 2 tag, không thành 1 tag lạ
 * mà chấm điểm không khớp được.
 */
export function addTag(tags: string[], raw: string): string[] {
  let result = tags;
  for (const part of raw.split(",")) {
    const value = clean(part);
    const key = value.toLocaleLowerCase();
    if (value && !result.some((tag) => tag.toLocaleLowerCase() === key)) {
      result = [...result, value];
    }
  }
  return result;
}

/** Kỹ năng đã có (không phân biệt hoa thường) → đổi mức thay vì thêm dòng trùng. */
export function addSkill(skills: SkillLevel[], raw: string, level: number): SkillLevel[] {
  const name = clean(raw);
  if (!name) return skills;
  const key = name.toLocaleLowerCase();
  if (skills.some((s) => s.name.toLocaleLowerCase() === key)) {
    return skills.map((s) => (s.name.toLocaleLowerCase() === key ? { ...s, level } : s));
  }
  return [...skills, { name, level }];
}
