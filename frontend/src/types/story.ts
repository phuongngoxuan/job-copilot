// Kiểu dữ liệu của /api/stories (T-030a, backend/app/schemas/story.py).

export interface StoryInput {
  project: string;
  title: string;
  situation: string | null;
  task: string | null;
  action: string | null;
  result: string | null;
  metrics: string | null;
  tech: string[];
  tags: string[];
}

export interface Story extends StoryInput {
  id: number;
  created_at: string;
  updated_at: string;
}

export type StoryIssueKind = "missing_metrics" | "missing_personal_role" | "too_long";

export interface StoryReview {
  issues: { kind: StoryIssueKind; message: string }[];
  suggestions: string[];
  word_count: number;
  word_limit: number;
}
