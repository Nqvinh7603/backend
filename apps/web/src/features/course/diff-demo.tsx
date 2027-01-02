"use client";

import { useState } from "react";
import { BandPanel } from "@/components/hub-band";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DIFFS, type DemoLine, type DemoText } from "./diff-demo-data";

export const DiffDemo = ({ locale }: { locale: Locale }) => <DiffQuestion t={DIFFS.git.text[locale]} lines={DIFFS.git.lines} />;
export const ReviewDemo = ({ locale }: { locale: Locale }) => <DiffQuestion t={DIFFS.review.text[locale]} lines={DIFFS.review.lines} />;
export const EnterpriseDemo = ({ locale }: { locale: Locale }) => <DiffQuestion t={DIFFS.enterprise.text[locale]} lines={DIFFS.enterprise.lines} />;
export const SqlDemo = ({ locale }: { locale: Locale }) => <DiffQuestion t={DIFFS.sql.text[locale]} lines={DIFFS.sql.lines} />;
export const SecurityDemo = ({ locale }: { locale: Locale }) => <DiffQuestion t={DIFFS.security.text[locale]} lines={DIFFS.security.lines} />;
export const KafkaDemo = ({ locale }: { locale: Locale }) => <DiffQuestion t={DIFFS["kafka-redis"].text[locale]} lines={DIFFS["kafka-redis"].lines} />;
export const SpringAiDemo = ({ locale }: { locale: Locale }) => <DiffQuestion t={DIFFS["spring-ai"].text[locale]} lines={DIFFS["spring-ai"].lines} />;

function DiffQuestion({ t, lines }: { t: DemoText; lines: DemoLine[] }) {
  const [answer, setAnswer] = useState<"accept" | "block" | null>(null);
  return (
    <BandPanel tab={t.tab} label={<span className="hidden sm:inline">{t.label}</span>}>
      <div className="flex h-full flex-col gap-4 p-4">
        <pre className="scrollbar-clean overflow-x-auto rounded-xl border border-border py-2 font-mono text-meta leading-6 sm:text-ui sm:leading-7">
          {lines.map((line) => (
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
          <p role="status" className={cn("mt-3 min-h-24 text-ui text-pretty sm:min-h-18", answer ? "text-foreground" : "text-muted-foreground")}>
            {answer === null ? t.hint : answer === "block" ? t.right : t.wrong}
          </p>
        </div>
      </div>
    </BandPanel>
  );
}
