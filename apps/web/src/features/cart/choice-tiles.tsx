import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Choice = { value: string; title: string; price?: string; was?: string; note?: string; art?: ReactNode };

// Nhóm lựa chọn bày sẵn ra, bấm một lần là đổi. Radio thật của trình duyệt nên phím mũi tên và trình đọc màn hình chạy sẵn.
export function ChoiceTiles({ name, legend, aside, value, choices, onChange, disabled, className }: { name: string; legend: string; aside?: ReactNode; value: string; choices: Choice[]; onChange: (value: string) => void; disabled?: boolean; className?: string }) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span aria-hidden="true" className="text-ui font-medium text-foreground">
          {legend}
        </span>
        {aside}
      </div>
      <div className={cn("mt-2 grid gap-2", className)}>
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              "relative flex min-h-11 min-w-0 cursor-pointer flex-col justify-center rounded-xl border border-input px-3 py-2.5 transition-colors hover:bg-item-hover",
              "has-checked:border-primary has-checked:bg-primary-light has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:cursor-default has-disabled:opacity-60",
            )}
          >
            <input type="radio" name={name} value={choice.value} checked={choice.value === value} onChange={() => onChange(choice.value)} className="absolute size-px appearance-none opacity-0" />
            <span className={cn("text-ui font-medium text-pretty text-foreground", choice.art && "flex min-h-14 items-center justify-between gap-3 text-item font-semibold")}>
              {choice.title}
              {choice.art}
            </span>
            {choice.price && (
              <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                <span className="text-item font-semibold text-foreground">{choice.price}</span>
                {choice.was && <s className="text-meta text-muted-foreground">{choice.was}</s>}
              </span>
            )}
            {choice.note && <span className="text-meta text-muted-foreground tabular-nums">{choice.note}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
