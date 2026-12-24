"use client";

import { CheckCircle2, Loader2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { accountStrings } from "./strings";

type State = "working" | "done" | "resubscribed" | "invalid" | "failed";

// Mở từ link "Hủy nhận email" trong thư: hủy ngay bằng POST khi trang mở (máy quét link chỉ GET nên không hủy nhầm),
// không cần đăng nhập vì token HMAC trong link là bằng chứng. Có nút đăng ký lại nếu bấm nhầm.
export function UnsubscribeScreen({ locale }: { locale: Locale }) {
  const text = accountStrings(locale).unsubscribe;
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<State>("working");

  useEffect(() => {
    let isCancelled = false;
    post("unsubscribe", token).then((next) => !isCancelled && setState(next));
    return () => {
      isCancelled = true;
    };
  }, [token]);

  async function resubscribe() {
    setState("working");
    const next = await post("resubscribe", token);
    setState(next === "done" ? "resubscribed" : next);
  }

  const isOk = state === "done" || state === "resubscribed";
  return (
    <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 border border-border bg-card p-8 text-center">
      <span className={isOk ? "flex size-12 items-center justify-center bg-success-bg text-success" : state === "working" ? "flex size-12 items-center justify-center bg-primary-light text-primary" : "flex size-12 items-center justify-center bg-warning-bg text-warning"}>
        {state === "working" ? <Loader2 className="size-6 animate-spin" /> : isOk ? <CheckCircle2 className="size-6" /> : <TriangleAlert className="size-6" />}
      </span>
      <h1 className="text-xl font-semibold text-foreground">{state === "invalid" ? text.invalid : text.title}</h1>
      <p role="status" className="text-sm text-muted-foreground">
        {state === "working" && text.working}
        {state === "done" && text.done}
        {state === "resubscribed" && text.resubscribed}
        {state === "invalid" && text.invalidBody}
        {state === "failed" && text.failed}
      </p>
      {state === "done" && <p className="text-xs text-muted-foreground">{text.doneBody}</p>}
      {state === "done" && (
        <Button variant="outline" className="mt-2 h-11 w-full" onClick={resubscribe}>
          {text.undo}
        </Button>
      )}
      <div className="mt-1 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm">
        <Link href={localePath(locale, "/me/")} className="font-semibold text-primary underline-offset-4 hover:underline">
          {text.toAccount}
        </Link>
        <Link href={localePath(locale, "/")} className="font-semibold text-primary underline-offset-4 hover:underline">
          {text.toHome}
        </Link>
      </div>
    </div>
  );
}

// Không qua api(): endpoint này không cần CSRF hay phiên, chỉ cần token.
async function post(action: "unsubscribe" | "resubscribe", token: string): Promise<State> {
  if (!token) return "invalid";
  try {
    const response = await fetch(`/api/newsletter/${action}?token=${encodeURIComponent(token)}`, { method: "POST", credentials: "omit" });
    if (response.ok) return "done";
    return response.status === 400 ? "invalid" : "failed";
  } catch {
    return "failed";
  }
}
