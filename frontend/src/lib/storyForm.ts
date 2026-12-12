import { ApiError } from "@/api/http";
import { addTag } from "@/lib/profileForm";
import type { Story, StoryInput } from "@/types/story";

// Logic thuần của editor STAR (T-030b), tách khỏi component để test bằng vitest.

/** Giới hạn khớp backend (schemas/story.py, services/story_service.py). */
export const MAX_HEADING_CHARS = 200;
export const MAX_SECTION_CHARS = 5_000;
export const MAX_METRICS_CHARS = 500;
export const MAX_LIST_ITEMS = 30;
export const MAX_LABEL_CHARS = 60;
/** ~2 phút nói; backend dùng cùng số này để báo "quá dài". */
export const WORD_LIMIT = 350;

export const STAR_FIELDS = ["situation", "task", "action", "result"] as const;
export type StarField = (typeof STAR_FIELDS)[number];
export type ListField = "tech" | "tags";
type TextField = "project" | "title" | StarField | "metrics";

/**
 * Trạng thái form: mọi ô văn bản là chuỗi (null → ""), chỉ đổi lại null khi gửi.
 * Chữ đang gõ dở ở ô Tech/Tags nằm trong `tagText` để bấm Lưu khi chưa Enter vẫn được lưu.
 */
export interface StoryDraft extends Record<TextField, string>, Record<ListField, string[]> {
  tagText: Record<ListField, string>;
}

export type StoryErrorKey = TextField | ListField | "form";
export type StoryErrors = Partial<Record<StoryErrorKey, string>>;

export function draftFromStory(story: Story | null): StoryDraft {
  return {
    project: story?.project ?? "",
    title: story?.title ?? "",
    situation: story?.situation ?? "",
    task: story?.task ?? "",
    action: story?.action ?? "",
    result: story?.result ?? "",
    metrics: story?.metrics ?? "",
    tech: story?.tech ?? [],
    tags: story?.tags ?? [],
    tagText: { tech: "", tags: "" },
  };
}

function orNull(value: string): string | null {
  // Backend cũng đổi "" thành NULL; làm ở đây để so "có thay đổi chưa lưu" cho đúng.
  return value.trim() === "" ? null : value;
}

export function draftToInput(draft: StoryDraft): StoryInput {
  return {
    project: draft.project.trim(),
    title: draft.title.trim(),
    situation: orNull(draft.situation),
    task: orNull(draft.task),
    action: orNull(draft.action),
    result: orNull(draft.result),
    metrics: orNull(draft.metrics),
    tech: addTag(draft.tech, draft.tagText.tech),
    tags: addTag(draft.tags, draft.tagText.tags),
  };
}

const n = (value: number) => value.toLocaleString("vi-VN");
const MESSAGES: Record<Exclude<StoryErrorKey, "form">, string> = {
  project: `Cần tên dự án (tối đa ${n(MAX_HEADING_CHARS)} ký tự).`,
  title: `Cần tiêu đề (tối đa ${n(MAX_HEADING_CHARS)} ký tự).`,
  situation: `Tối đa ${n(MAX_SECTION_CHARS)} ký tự.`,
  task: `Tối đa ${n(MAX_SECTION_CHARS)} ký tự.`,
  action: `Tối đa ${n(MAX_SECTION_CHARS)} ký tự.`,
  result: `Tối đa ${n(MAX_SECTION_CHARS)} ký tự.`,
  metrics: `Tối đa ${n(MAX_METRICS_CHARS)} ký tự.`,
  tech: `Tối đa ${MAX_LIST_ITEMS} mục, mỗi mục ${MAX_LABEL_CHARS} ký tự.`,
  tags: `Tối đa ${MAX_LIST_ITEMS} mục, mỗi mục ${MAX_LABEL_CHARS} ký tự.`,
};

export function validateDraft(draft: StoryDraft): StoryErrors {
  const input = draftToInput(draft);
  const errors: StoryErrors = {};
  for (const key of ["project", "title"] as const) {
    if (input[key] === "" || input[key].length > MAX_HEADING_CHARS) errors[key] = MESSAGES[key];
  }
  for (const key of STAR_FIELDS) {
    if (draft[key].length > MAX_SECTION_CHARS) errors[key] = MESSAGES[key];
  }
  if (draft.metrics.length > MAX_METRICS_CHARS) errors.metrics = MESSAGES.metrics;
  for (const key of ["tech", "tags"] as const) {
    const list = input[key];
    if (list.length > MAX_LIST_ITEMS || list.some((item) => item.length > MAX_LABEL_CHARS)) {
      errors[key] = MESSAGES[key];
    }
  }
  return errors;
}

function isFieldKey(value: unknown): value is keyof typeof MESSAGES {
  return typeof value === "string" && value in MESSAGES;
}

/** 422 của FastAPI (`detail: [{loc: ["body", field, ...]}]`) → lỗi theo ô, còn lại → lỗi chung. */
export function fieldErrorsFromApi(error: unknown): StoryErrors {
  if (error instanceof ApiError && error.status === 422) {
    const detail = (error.body as { detail?: unknown } | null)?.detail;
    const errors: StoryErrors = {};
    if (Array.isArray(detail)) {
      for (const item of detail) {
        const field = (item as { loc?: unknown[] }).loc?.[1];
        if (isFieldKey(field)) errors[field] = MESSAGES[field];
      }
    }
    if (Object.keys(errors).length > 0) return errors;
  }
  const message = error instanceof Error ? error.message : String(error);
  return { form: `Không lưu được story: ${message}` };
}

/** Đếm giống backend: từ cách nhau bởi khoảng trắng, chỉ 4 ô STAR (Metrics không đọc to). */
export function countStarWords(draft: Pick<StoryDraft, StarField>): number {
  return STAR_FIELDS.reduce(
    (total, key) => total + draft[key].split(/\s+/).filter(Boolean).length,
    0,
  );
}

/** Dòng tóm tắt trên thẻ: Result trước vì đó là phần người phỏng vấn nhớ nhất. */
export function storyPreview(story: Story): string | null {
  return story.result ?? story.action ?? story.situation ?? null;
}
