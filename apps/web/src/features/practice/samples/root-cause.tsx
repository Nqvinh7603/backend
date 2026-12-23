"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { INCIDENT_SAMPLE } from "./content";
import { sampleStrings } from "./strings";

// Chọn nguyên nhân gốc của sự cố mẫu, trả lời ngay trong trình duyệt. Chọn sai được chọn lại; đúng thì hiện cách xử lý.
export function RootCause({ locale }: { locale: Locale }) {
  const text = sampleStrings(locale);
  const { question, options, answer, fix } = INCIDENT_SAMPLE;
  const [chosen, setChosen] = useState<string | null>(null);
  const picked = options.find((option) => option.id === chosen);
  const isRight = chosen === answer;
  return (
    <section aria-labelledby="root-cause">
      <h2 id="root-cause" className="text-subhead text-foreground">
        {question[locale]}
      </h2>
      <div className="mt-3 flex flex-col gap-2">
        {options.map((option) => (
          <Button
            key={option.id}
            variant="outline"
            aria-pressed={option.id === chosen}
            className={cn("h-auto min-h-11 w-full justify-start py-2 text-left font-medium whitespace-normal", option.id === chosen && "border-primary bg-primary-light")}
            onClick={() => setChosen(option.id)}
          >
            {option.text[locale]}
          </Button>
        ))}
      </div>
      <div className="mt-4" aria-live="polite">
        {picked && (
          <p className="text-desc text-pretty text-foreground">
            <span className={cn("font-semibold", isRight ? "text-success" : "text-destructive")}>{isRight ? text.right : text.wrong}</span> {picked.reply[locale]}
          </p>
        )}
        {isRight && (
          <>
            <h3 className="mt-5 text-ui font-semibold text-foreground">{text.resolve}</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-desc text-foreground">
              <li>{fix.now[locale]}</li>
              <li>{fix.later[locale]}</li>
            </ul>
            <pre className="mt-3 rounded-xl border border-border bg-muted p-3 font-mono text-meta whitespace-pre-wrap text-foreground wrap-anywhere">{fix.config}</pre>
          </>
        )}
      </div>
    </section>
  );
}
