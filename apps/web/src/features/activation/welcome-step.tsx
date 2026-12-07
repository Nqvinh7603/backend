"use client";

import { ArrowRight, Code2, MessageSquareText, Network } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { StepKey } from "./onboarding";
import { isLevel, LEVELS, startersFor, type Level } from "./welcome";
import { welcomeStrings } from "./welcome-strings";

const ICONS: Record<StepKey, typeof Code2> = { answer: MessageSquareText, code: Code2, simulation: Network };

type WelcomeState = { level?: string | null; pending?: boolean };

// /welcome/: một câu hỏi (level), rồi buổi học đầu /welcome/session/ (07/12/2026); quay lại /welcome/ khi đã có level thì
// thấy ba việc cho level đó. API lưu level (dùng lại cho thẻ "Bắt đầu" ở Hôm nay) và đếm
// welcome_shown / welcome_level (không đếm khi chủ site đang xem dưới tài khoản thành viên). API cũ (404) thì trang vẫn chạy,
// chỉ không lưu gì. "Bỏ qua" ghi nhận đã qua bước này rồi về Hôm nay.
export function WelcomeStep({ locale, initialLevel = null }: { locale: Locale; initialLevel?: Level | null }) {
  const text = welcomeStrings(locale);
  const [level, setLevel] = useState<Level | null>(initialLevel);
  const [isEditing, setEditing] = useState(initialLevel === null);
  const shown = useRef(false);
  const router = useRouter();

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    api<WelcomeState>("/welcome/shown", { method: "POST" })
      .then((state) => {
        if (isLevel(state?.level) && initialLevel === null) {
          setLevel(state.level);
          setEditing(false);
        }
      })
      .catch(() => undefined);
  }, [initialLevel]);

  // Người mới chọn level lần đầu: vào thẳng buổi học đầu (3 thẻ chốt + 1 trắc nghiệm) thay vì danh sách ba việc.
  // Đổi level sau này (đã có level) thì vẫn ở lại đây, thấy ba việc của level mới.
  function choose(next: Level) {
    const isFirstChoice = level === null;
    setLevel(next);
    setEditing(false);
    const saved = api("/welcome", { method: "POST", body: { level: next } }).catch(() => undefined);
    if (isFirstChoice) void saved.then(() => router.push(`${localePath(locale, "/welcome/session/")}?level=${next}`));
  }

  const home = localePath(locale, "/");

  return (
    <div className="mx-auto w-full max-w-[44rem]">
      <p className="text-meta font-semibold text-primary">{text.kicker}</p>
      {isEditing || !level ? (
        <>
          <h1 className="mt-2 text-title-sm text-foreground sm:text-title">{text.question}</h1>
          <p className="mt-2 text-lead text-muted-foreground">{text.lead}</p>
          <div role="radiogroup" aria-label={text.question} className="mt-6 grid gap-3 sm:grid-cols-3">
            {LEVELS.map((item) => {
              const copy = text.levels[item];
              const isActive = item === level;
              return (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => choose(item)}
                  className={cn("flex cursor-pointer flex-col items-start justify-start border bg-card p-4 text-left transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50", isActive ? "border-primary bg-primary/5" : "border-border")}
                >
                  <span className="block text-item text-foreground">{copy.name}</span>
                  <span className="mt-1 block text-desc text-muted-foreground">{copy.body}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-6">
            <Link
              href={home}
              onClick={() => {
                api("/welcome", { method: "POST", body: {} }).catch(() => undefined);
              }}
              className="text-ui font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {text.skip}
            </Link>
          </div>
        </>
      ) : (
        <>
          <h1 className="mt-2 text-title-sm text-foreground sm:text-title">{text.startersTitle(text.levels[level].name)}</h1>
          <p className="mt-2 text-lead text-muted-foreground">{text.startersLead}</p>
          <ol className="mt-6 border-y border-border">
            {startersFor(level).map((starter, index) => {
              const Icon = ICONS[starter.key];
              return (
                <li key={starter.key} className="border-b border-border last:border-b-0">
                  <Link href={localePath(locale, starter.path)} prefetch={false} className="group grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-4 py-4 transition-colors hover:bg-item-hover sm:px-3">
                    <span className={cn("flex size-10 items-center justify-center", index === 0 ? "bg-primary text-primary-foreground" : "bg-primary-light text-primary")} aria-hidden="true">
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-meta text-muted-foreground">{starter.meta[locale]}</span>
                      <span className="mt-0.5 block text-item text-foreground">{starter.title[locale]}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-ui font-semibold text-primary">
                      <span className="max-sm:sr-only">{text.open}</span>
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button asChild>
              <Link href={localePath(locale, startersFor(level)[0].path)} prefetch={false}>
                {text.startFirst}
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={home}>{text.toHome}</Link>
            </Button>
            <button type="button" onClick={() => setEditing(true)} className="cursor-pointer text-ui font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {text.change}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
