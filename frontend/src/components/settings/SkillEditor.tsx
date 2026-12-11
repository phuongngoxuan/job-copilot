import { Plus, X } from "lucide-react";
import type { KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addSkill } from "@/lib/profileForm";
import { cn, INVALID_FIELD } from "@/lib/utils";
import type { SkillLevel } from "@/types/profile";

// Kỹ năng + mức 1–5 (ui-spec 4.12). Gợi ý từ danh sách chuẩn của normalizer (skill-options)
// qua <datalist> gốc của trình duyệt: không cần thêm dependency combobox, vẫn gõ tự do được
// (backend sẽ normalize alias khi lưu).

const LEVEL_LABELS: Record<number, string> = {
  1: "Đã học qua",
  2: "Cơ bản",
  3: "Làm được",
  4: "Vững",
  5: "Thành thạo",
};
const LEVELS = [1, 2, 3, 4, 5];
const CONTROL_H = "h-10 md:h-9";
const LIST_ID = "skill-options";

function LevelSelect({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (level: number) => void;
  label: string;
}) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      {/* Mobile chỉ hiện số mức để chừa chỗ cho tên kỹ năng (375px); danh sách mở ra vẫn có nhãn đầy đủ. */}
      <SelectTrigger aria-label={label} className={cn(CONTROL_H, "w-20 shrink-0 md:w-40")}>
        <SelectValue>
          {value}
          <span className="hidden md:inline"> · {LEVEL_LABELS[value]}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {LEVELS.map((level) => (
          <SelectItem key={level} value={String(level)}>
            {level} · {LEVEL_LABELS[level]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface Props {
  skills: SkillLevel[];
  onChange: (skills: SkillLevel[]) => void;
  /** Kỹ năng đang gõ dở — do form giữ để Lưu/Hoàn tác tính cả phần này. */
  pending: SkillLevel;
  onPendingChange: (pending: SkillLevel) => void;
  options: string[];
  error?: string;
}

export function SkillEditor({ skills, onChange, pending, onPendingChange, options, error }: Props) {
  const commit = () => {
    if (pending.name.trim() === "") return;
    onChange(addSkill(skills, pending.name, pending.level));
    onPendingChange({ ...pending, name: "" });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      // Không để Enter submit cả form hồ sơ.
      event.preventDefault();
      commit();
    }
  };

  const setSkillLevel = (skillName: string, next: number) =>
    onChange(skills.map((s) => (s.name === skillName ? { ...s, level: next } : s)));

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? "skills-error" : undefined}>
      <legend className="mb-1.5 text-sm font-medium">Kỹ năng</legend>
      {skills.length > 0 ? (
        <ul
          aria-label="Kỹ năng đã thêm"
          className="flex flex-col divide-y divide-border rounded-md border border-border"
        >
          {skills.map((skill) => (
            <li key={skill.name} className="flex items-center gap-2 px-3 py-1.5">
              <span className="min-w-0 flex-1 truncate text-sm" title={skill.name}>
                {skill.name}
              </span>
              <LevelSelect
                value={skill.level}
                onChange={(next) => setSkillLevel(skill.name, next)}
                label={`Mức ${skill.name}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 shrink-0 md:h-9 md:w-9"
                aria-label={`Xoá ${skill.name}`}
                onClick={() => onChange(skills.filter((s) => s.name !== skill.name))}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có kỹ năng nào.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Input
          aria-label="Thêm kỹ năng"
          value={pending.name}
          onChange={(event) => onPendingChange({ ...pending, name: event.target.value })}
          onKeyDown={onKeyDown}
          list={LIST_ID}
          placeholder="vd. python, react, docker…"
          aria-invalid={error ? true : undefined}
          // Mobile: ô nhập chiếm cả dòng (placeholder không bị cắt), mức + "Thêm" xuống dòng 2.
          className={cn(CONTROL_H, "min-w-0 flex-1 basis-full md:basis-48", INVALID_FIELD)}
        />
        <LevelSelect
          value={pending.level}
          onChange={(level) => onPendingChange({ ...pending, level })}
          label="Mức kỹ năng mới"
        />
        <Button
          type="button"
          variant="outline"
          className={cn(CONTROL_H, "flex-1 md:flex-none")}
          onClick={commit}
          disabled={pending.name.trim() === ""}
        >
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thêm
        </Button>
      </div>
      <datalist id={LIST_ID}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
      {error ? (
        <p id="skills-error" role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Mức 1 = đã học qua · 5 = thành thạo, dùng hằng ngày. Tên kỹ năng được chuẩn hoá khi lưu.
        </p>
      )}
    </fieldset>
  );
}
