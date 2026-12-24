"use client";

import { Eye, EyeOff, TriangleAlert } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Ô nhập của màn xác thực (form đứng một mình giữa trang): nhãn trên, ô h-12, gợi ý hoặc câu lỗi dưới ô.
// Câu lỗi thay chỗ gợi ý, không thêm dòng thứ hai; ô lỗi có viền đỏ và aria-invalid.

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; aside?: ReactNode };

const inputClass =
  "h-12 w-full min-w-0 border border-input bg-card px-3.5 text-lead text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20";

// Chữ gõ (hay trình duyệt tự điền) trước khi trang chạy xong đã nằm trong ô nhưng form chưa biết: lần vẽ kế tiếp (ô kiểm tra của
// Cloudflare vừa tải xong chẳng hạn) React đặt ô về giá trị rỗng của form và chữ biến mất. Lúc gắn thì báo cho form một lần.
function useEarlyInput({ value, onChange }: Pick<FieldProps, "value" | "onChange">) {
  const ref = useRef<HTMLInputElement>(null);
  const report = useEffectEvent((input: HTMLInputElement) => {
    if (input.value !== String(value ?? "")) onChange?.({ target: input, currentTarget: input } as ChangeEvent<HTMLInputElement>);
  });
  useEffect(() => {
    if (ref.current) report(ref.current);
  }, []);
  return ref;
}

export function TextField({ label, hint, error, aside, className, ...input }: FieldProps) {
  const id = useId();
  const field = useEarlyInput(input);
  const noteId = `${id}-note`;
  return (
    <div className={cn("relative flex flex-col gap-2", className)}>
      <label htmlFor={id} className="w-fit cursor-pointer text-ui font-medium text-foreground">
        {label}
      </label>
      <input ref={field} id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? noteId : undefined} className={inputClass} {...input} />
      {/* "Quên mật khẩu?" đứng sau ô trong DOM để thứ tự Tab là email → mật khẩu → link; hiện ở hàng nhãn. */}
      {aside}
      <FieldNote id={noteId} hint={hint} error={error} />
    </div>
  );
}

export function PasswordField({ label, hint, error, aside, showLabel, hideLabel, className, ...input }: FieldProps & { showLabel: string; hideLabel: string }) {
  const id = useId();
  const noteId = `${id}-note`;
  const [isVisible, setVisible] = useState(false);
  const field = useEarlyInput(input);
  return (
    <div className={cn("relative flex flex-col gap-2", className)}>
      <label htmlFor={id} className="w-fit cursor-pointer text-ui font-medium text-foreground">
        {label}
      </label>
      <div className="relative">
        <input ref={field} id={id} type={isVisible ? "text" : "password"} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? noteId : undefined} className={cn(inputClass, "pr-12")} {...input} />
        <button
          type="button"
          onClick={() => setVisible(!isVisible)}
          aria-label={isVisible ? hideLabel : showLabel}
          aria-pressed={isVisible}
          className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        >
          {isVisible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
        </button>
      </div>
      {aside}
      <FieldNote id={noteId} hint={hint} error={error} />
    </div>
  );
}

function FieldNote({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  if (error)
    return (
      <p id={id} className="flex items-start gap-1.5 text-ui text-destructive">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {error}
      </p>
    );
  if (hint)
    return (
      <p id={id} className="text-ui text-muted-foreground">
        {hint}
      </p>
    );
  return null;
}

// Khối kết quả trong form: lỗi chung (đỏ), báo tin (trung tính), xong (xanh). Không viền trái dày: nền nhạt + icon.
export function FormNotice({ tone, title, children, icon }: { tone: "error" | "info" | "success"; title?: string; children?: ReactNode; icon: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex items-start gap-3 px-4 py-3.5 text-ui leading-6", tone === "error" ? "bg-destructive/10 text-destructive" : tone === "success" ? "bg-success-bg text-foreground" : "bg-muted text-foreground")}>
      <span className={cn("mt-1 shrink-0 [&>svg]:size-4", tone === "success" && "text-success", tone === "info" && "text-primary")}>{icon}</span>
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", tone !== "error" && "text-foreground")}>{children}</div>}
      </div>
    </div>
  );
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
