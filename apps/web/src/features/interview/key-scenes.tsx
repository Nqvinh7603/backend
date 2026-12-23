"use client";

import { ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { SCENES, type SceneId } from "@/features/system-map/scenes";
import { SystemMap } from "@/features/system-map/system-map";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { interviewStrings } from "./strings";

// Mỗi ý phải nói là một tình huống: bấm ý nào thì hệ thống chạy đúng tình huống đó. Sơ đồ gốc của đáp án nằm trong khối gập.
export function KeyScenes({ locale, scenes, label, points, lead, diagram }: { locale: Locale; scenes: readonly SceneId[]; label: string; points: readonly string[]; lead: ReactNode; diagram: ReactNode }) {
  const text = interviewStrings(locale).reader;
  const [active, setActive] = useState(0);
  return (
    <>
      <div className="key-grid">
        <div className="p-5 sm:p-6">
          {lead}
          <p id="key-points" className="mt-6 text-label text-muted-foreground">
            {label}
          </p>
          <ol aria-labelledby="key-points" className="-mx-2 mt-2 grid gap-1">
            {points.map((point, index) => {
              const isActive = index === active;
              return (
                <li key={index}>
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActive(index)}
                    className={cn("flex min-h-12 w-full items-start gap-3 rounded-xl px-2 py-3 text-left text-desc text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-ring", isActive ? "bg-primary-light font-semibold" : "hover:bg-item-hover")}
                  >
                    <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-md text-meta font-semibold tabular-nums", isActive ? "bg-primary text-primary-foreground" : "bg-primary-light text-primary")}>{index + 1}</span>
                    <span className="key-point min-w-0 flex-1 pt-px wrap-anywhere" dangerouslySetInnerHTML={{ __html: point }} />
                    <span className="shrink-0 pt-px text-meta font-medium text-muted-foreground max-sm:sr-only">{SCENES[scenes[index]].name[locale]}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
        <figure className="key-side m-0 flex flex-col p-5 sm:p-6">
          <figcaption className="grid text-ui text-pretty text-foreground" aria-live="polite">
            {scenes.map((scene, index) => (
              <span key={scene} className={cn("[grid-area:1/1]", index !== active && "invisible")}>
                {SCENES[scene].caption[locale]}
              </span>
            ))}
          </figcaption>
          <SystemMap locale={locale} scene={scenes[active]} className="mt-5" />
        </figure>
      </div>
      <Collapsible className="border-t border-border">
        <CollapsibleTrigger className="group flex min-h-11 w-full items-center justify-between gap-3 px-5 text-ui font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground sm:px-6">
          {text.diagram}
          <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsibleContent>{diagram}</CollapsibleContent>
      </Collapsible>
    </>
  );
}
