"use client";

import { useState } from "react";
import { BandPanel } from "@/components/hub-band";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LINES, TEXT } from "./diff-lines";

// Hình trung tâm khoá Git: một đoạn diff của agent, test xanh, và một lỗi thật (yêu cầu "từ 300.000đ", code viết "lớn hơn").
// Bấm chọn thì hiện vì sao. Là bài tập của chương 3, viết lại bằng Java cho ngắn.
export function DiffDemo({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [answer, setAnswer] = useState<"accept" | "block" | null>(null);
  return (
    <BandPanel tab={t.tab} label={<span className="hidden sm:inline">{t.label}</span>}>
      <div className="flex h-full flex-col gap-4 p-4">
        <pre className="scrollbar-clean overflow-x-auto rounded-xl border border-border py-2 font-mono text-ui leading-7">
          {LINES.map((line) => (
            <span key={line.code} className={cn("block w-max min-w-full px-3 whitespace-pre text-foreground", line.sign === "+" && "bg-success/10", line.sign === "-" && "bg-destructive/10", answer && line.isBug && "inset-ring-2 inset-ring-warning")}>
              <span className="mr-2 text-muted-foreground">{line.sign}</span>
              {line.code}
            </span>
          ))}
        </pre>
        <p className="text-ui text-pretty text-muted-foreground">{t.tests}</p>
        <div className="mt-auto">
          <p className="text-item text-foreground">{t.ask}</p>
          <div className="mt-2 flex gap-2">
            <Button variant="outline" size="lg" aria-pressed={answer === "accept"} onClick={() => setAnswer("accept")}>
              {t.accept}
            </Button>
            <Button variant="outline" size="lg" aria-pressed={answer === "block"} onClick={() => setAnswer("block")}>
              {t.block}
            </Button>
          </div>
          {/* Giữ sẵn chỗ cho câu trả lời: bấm không đẩy phần dưới. */}
          <p role="status" className="mt-3 min-h-24 text-ui text-pretty text-foreground sm:min-h-18">
            {answer && (answer === "block" ? t.right : t.wrong)}
          </p>
        </div>
      </div>
    </BandPanel>
  );
}
