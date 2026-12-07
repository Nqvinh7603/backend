"use client";

import { Check, Copy } from "lucide-react";
import { useCopy } from "@/lib/use-copy";
import { Button } from "@/components/ui/button";

// Một dòng "nhãn: giá trị [Chép]" ở trang thanh toán (chủ tài khoản, số tiền, nội dung chuyển khoản).
export function CopyField({ label, value, copyValue, copyLabel, copiedLabel, hint, emphasize, onCopy }: { label: string; value: string; copyValue?: string; copyLabel: string; copiedLabel: string; hint?: string; emphasize?: boolean; onCopy?: () => void }) {
  const { isCopied, copy } = useCopy();
  return (
    <div className="border-b border-border py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-meta text-muted-foreground">{label}</p>
          <p className={emphasize ? "font-mono text-subhead font-bold tracking-wider text-foreground" : "text-ui font-semibold text-foreground tabular-nums"}>{value}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-live="polite"
          onClick={() => {
            void copy(copyValue ?? value);
            onCopy?.();
          }}
        >
          {isCopied ? <Check /> : <Copy />}
          {isCopied ? copiedLabel : copyLabel}
        </Button>
      </div>
      {hint && <p className="mt-1 text-meta text-muted-foreground">{hint}</p>}
    </div>
  );
}
