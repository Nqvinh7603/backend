"use client";

import { Search, X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";

type Props = Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (value: string) => void;
  onClear: () => void;
  clearLabel: string;
  inputClassName?: string;
};

// Ô tìm chung (polish-checklist.md, mục 1): kính lúp, nút × hiện khi có chữ (chỗ dành sẵn, ô không nhảy khi nút hiện),
// Esc / Enter do useSearchField (lib/use-search-field.ts) lo. Nút × trả focus về ô để gõ tiếp.
export function SearchInput({ value, onValueChange, onClear, clearLabel, className, inputClassName, ...props }: Props) {
  const ref = React.useRef<HTMLInputElement>(null);
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        ref={ref}
        type="search"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        className={cn("pr-10 pl-9 [&::-webkit-search-cancel-button]:appearance-none", inputClassName)}
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onClear();
            ref.current?.focus();
          }}
          aria-label={clearLabel}
          title={clearLabel}
          className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
