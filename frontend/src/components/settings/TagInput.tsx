import { X } from "lucide-react";
import { useId, type KeyboardEvent } from "react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { addTag } from "@/lib/profileForm";
import { cn, INVALID_FIELD } from "@/lib/utils";

interface Props {
  /** Nhãn hiện trên ô nhập, cũng là tên truy cập của ô (WCAG 2.5.3). */
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  /** Chữ đang gõ dở — do form giữ để Lưu/Hoàn tác tính cả phần này. */
  text: string;
  onTextChange: (text: string) => void;
  placeholder?: string;
  suggestions?: string[];
  error?: string;
  /** id cố định cho ô nhập — form cần để focus ô lỗi đầu tiên; mặc định tự sinh. */
  id?: string;
}

// Danh sách chuỗi ngắn dạng tag (địa điểm, dealbreakers…). Enter hoặc dấu phẩy để thêm.
export function TagInput({
  label,
  values,
  onChange,
  text,
  onTextChange,
  placeholder,
  suggestions,
  error,
  id: fixedId,
}: Props) {
  const generatedId = useId();
  const id = fixedId ?? generatedId;

  const commit = () => {
    if (text.trim() === "") return;
    onChange(addTag(values, text));
    onTextChange("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter trong form sẽ submit cả hồ sơ → chặn, coi Enter là "thêm tag".
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit();
    } else if (event.key === "Backspace" && text === "" && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {values.length > 0 ? (
        <ul className="flex flex-wrap gap-2 md:gap-1.5" aria-label={`${label} đã thêm`}>
          {values.map((value) => (
            <li key={value}>
              <Badge variant="secondary" className="gap-1 py-0.5 pr-0.5 font-normal">
                {value}
                <button
                  type="button"
                  aria-label={`Xoá ${value}`}
                  onClick={() => onChange(values.filter((v) => v !== value))}
                  // Nút 24px cho chip gọn; trên mobile nới vùng chạm lên 40px bằng ::before
                  // (không làm chip to ra).
                  className="relative flex h-6 w-6 items-center justify-center rounded-sm before:absolute before:-inset-2 before:content-[''] md:before:hidden text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <Input
        id={id}
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        list={suggestions ? `${id}-options` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn("h-10 md:h-9", INVALID_FIELD)}
      />
      {suggestions ? (
        <datalist id={`${id}-options`}>
          {suggestions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
