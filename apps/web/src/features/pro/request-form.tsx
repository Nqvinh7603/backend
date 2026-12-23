"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { proStrings } from "./strings";
import { profileLink, validateRequest, type ProRequest } from "./types";

// "Dùng thử Pro 1 ngày": link LinkedIn/GitHub (bắt buộc) + mục tiêu, gộp ≤ 500 ký tự. Mỗi người một yêu cầu đang chờ;
// API giới hạn số lần gửi mỗi ngày và báo mã lỗi ổn định (pro_request_open, already_pro, rate_limited).
export function ProRequestForm({ locale, request, onChanged }: { locale: Locale; request?: ProRequest | null; onChanged?: (request: ProRequest | null) => void }) {
  const text = proStrings(locale).request;
  const [goal, setGoal] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [state, setState] = useState<{ isSending: boolean; error?: string; isSent?: boolean }>({ isSending: false });

  if (request?.status === "PENDING") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-muted px-4 py-3">
        <p role="status" className="text-ui text-foreground">
          {state.isSent ? text.sent : text.pending}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            await api("/pro/requests/current", { method: "DELETE" }).catch(() => undefined);
            onChanged?.({ ...request, status: "CANCELLED" });
          }}
        >
          {text.cancel}
        </Button>
      </div>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const invalid = validateRequest(goal, profileUrl);
    if (invalid) return setState({ isSending: false, error: text.errors[invalid] });
    setState({ isSending: true });
    try {
      const created = await api<ProRequest>("/pro/requests", { method: "POST", body: { goal: goal.trim() || undefined, profileUrl: profileLink(profileUrl), locale } });
      setState({ isSending: false, isSent: true });
      onChanged?.(created);
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : undefined;
      setState({ isSending: false, error: code && code in text.errors ? text.errors[code as keyof typeof text.errors] : text.errors.generic });
    }
  }

  return (
    <form id="pro-request" onSubmit={submit} className="scroll-mt-20 border border-border bg-card p-5">
      <h3 className="text-item text-foreground">{text.title}</h3>
      <p className="mt-1 text-ui text-muted-foreground">{text.lead}</p>
      {request?.status === "REJECTED" && <p className="mt-3 text-ui text-muted-foreground">{text.rejected(request.decisionNote ?? "")}</p>}
      <div className="mt-4 grid gap-1.5">
        <Label htmlFor="pro-profile">{text.profile}</Label>
        <Input id="pro-profile" inputMode="url" autoCapitalize="none" autoComplete="url" required value={profileUrl} maxLength={300} placeholder={text.profilePlaceholder} onChange={(event) => setProfileUrl(event.target.value)} />
      </div>
      <div className="mt-3 grid gap-1.5">
        <Label htmlFor="pro-goal">{text.goal}</Label>
        <Textarea id="pro-goal" value={goal} maxLength={500} rows={3} placeholder={text.goalPlaceholder} onChange={(event) => setGoal(event.target.value)} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={state.isSending}>
          {state.isSending ? text.sending : text.submit}
        </Button>
        <span className="text-meta text-muted-foreground tabular-nums">{text.count(goal.length + profileUrl.length)}</span>
      </div>
      {state.error && (
        <p role="alert" className="mt-3 text-ui text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
