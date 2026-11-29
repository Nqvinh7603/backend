"use client";

import { RotateCw, TriangleAlert } from "lucide-react";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { Locale } from "@/lib/i18n";
import { authStrings } from "./strings";
import { loadTurnstile, turnstileSiteKey, type TurnstileAction } from "./turnstile-client";

export { turnstileProblem } from "./turnstile-client";

// Cloudflare Turnstile (chống bot) ngay trên nút gửi của đăng nhập / đăng ký / quên mật khẩu / gửi lại thư xác nhận.
// Site key lấy từ API lúc chạy (GET /api/auth/turnstile): API chỉ trả key khi chính nó cũng kiểm token, nên widget hiện
// đúng khi server kiểm. Script của Cloudflare chỉ tải ở các form này (render explicit), không tải toàn site.

export type TurnstileControl = ReturnType<typeof useTurnstile>;

// Trạng thái dùng chung giữa form và widget: token hiện tại, reset sau mỗi lần gửi (token chỉ dùng được một lần).
export function useTurnstile() {
  const [siteKey, setSiteKey] = useState<string | null | undefined>(undefined);
  const [token, setToken] = useState<string | null>(null);
  const [isMissing, setMissing] = useState(false);
  const resetWidget = useRef<() => void>(() => undefined);
  const container = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let isLive = true;
    void turnstileSiteKey().then((key) => isLive && setSiteKey(key));
    return () => {
      isLive = false;
    };
  }, []);

  const reset = useCallback(() => {
    setToken(null);
    resetWidget.current();
  }, []);

  // Gọi trước khi gửi: true = được gửi (đã có token, hoặc tính năng đang tắt). Chưa có token (hay chưa biết có bật
  // không) thì báo dưới widget và đưa focus tới đó (Tab tiếp theo vào thẳng ô kiểm tra của Cloudflare).
  const check = useCallback(() => {
    if (siteKey === null || token) return true;
    setMissing(true);
    container.current?.focus();
    return false;
  }, [siteKey, token]);

  const receive = useCallback((value: string | null) => {
    setToken(value);
    if (value) setMissing(false);
  }, []);

  return { siteKey, token: siteKey ? token : null, isMissing, check, reset, receive, resetWidget, container };
}

type WidgetProps = {
  control: TurnstileControl;
  action: TurnstileAction;
  locale: Locale;
  // "interaction-only": ẩn hẳn, chỉ hiện khi Cloudflare cần người dùng bấm (dùng trong khối gửi lại thư).
  appearance?: "always" | "interaction-only";
  className?: string;
};

export function TurnstileWidget({ control, action, locale, appearance = "always", className }: WidgetProps) {
  const text = authStrings(locale).turnstile;
  const { resolvedTheme } = useTheme();
  const slot = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState<"load" | "widget" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { siteKey, receive, resetWidget, container, isMissing } = control;
  const theme = resolvedTheme === "dark" ? "dark" : resolvedTheme === "light" ? "light" : null;
  const isVisible = appearance === "always";

  useEffect(() => {
    // Chờ biết theme thật (next-themes chỉ biết sau khi mount) để không vẽ widget hai lần.
    if (!siteKey || !theme || !slot.current) return;
    const element = slot.current;
    let widgetId: string | undefined;
    let isLive = true;
    loadTurnstile()
      .then((turnstile) => {
        if (!isLive) return;
        widgetId = turnstile.render(element, {
          sitekey: siteKey,
          action,
          theme,
          size: "flexible",
          appearance,
          language: locale,
          callback: (token: string) => {
            setProblem(null);
            receive(token);
          },
          // Token hết hạn (5 phút) hay quá giờ giải: bỏ token, Cloudflare tự làm mới (refresh-expired: auto).
          "expired-callback": () => receive(null),
          "timeout-callback": () => receive(null),
          "error-callback": () => {
            receive(null);
            setProblem("widget");
            return true;
          },
        });
        resetWidget.current = () => {
          if (widgetId !== undefined) turnstile.reset(widgetId);
        };
      })
      .catch(() => isLive && setProblem("load"));
    return () => {
      isLive = false;
      resetWidget.current = () => undefined;
      receive(null);
      if (widgetId !== undefined) window.turnstile?.remove(widgetId);
    };
  }, [siteKey, theme, action, appearance, locale, receive, resetWidget, attempt]);

  if (siteKey === null) return null;

  function retry() {
    setProblem(null);
    if (problem === "load") setAttempt((n) => n + 1);
    else resetWidget.current();
  }

  const note = problem ? (problem === "load" ? text.loadFailed : text.widgetError) : isMissing ? text.required : null;
  return (
    <div ref={container} tabIndex={-1} role="group" aria-label={text.label} className={cn("flex flex-col gap-2 outline-none", className)}>
      {/* Giữ chỗ đúng chiều cao widget (65px) ngay từ đầu, để nút gửi không bị đẩy xuống khi widget hiện. */}
      <div ref={slot} className={cn(isVisible && "min-h-[65px]", problem === "load" && "hidden")} />
      <div aria-live="polite">
        {note && (
          <p className="flex flex-wrap items-start gap-x-1.5 text-ui text-destructive">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{note}</span>
            {problem && (
              <button type="button" onClick={retry} className="inline-flex h-8 cursor-pointer items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline">
                <RotateCw className="size-3.5" aria-hidden="true" />
                {text.retry}
              </button>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
