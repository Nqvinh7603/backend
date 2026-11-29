"use client";

import { CircleCheck, Link2Off, MailCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/features/api/client";
import { localePath, type Locale } from "@/lib/i18n";
import { EMAIL_PATTERN, FormNotice, PasswordField, TextField } from "./fields";
import { authStrings } from "./strings";
import { turnstileProblem, TurnstileWidget, useTurnstile } from "./turnstile";

const MIN_PASSWORD = 10;

// Quên mật khẩu: POST /api/auth/password/forgot luôn trả 202, nên câu xác nhận không nói email có tài khoản hay không.
export function ForgotPasswordForm({ locale }: { locale: Locale }) {
  const text = authStrings(locale);
  const prefilled = useSearchParams().get("email") ?? "";
  const [email, setEmail] = useState(prefilled);
  const [error, setError] = useState<string>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isSending, setSending] = useState(false);
  const [botNotice, setBotNotice] = useState<string | null>(null);
  const turnstile = useTurnstile();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    const problem = !trimmed ? text.validation.emailMissing : !EMAIL_PATTERN.test(trimmed) ? text.validation.emailInvalid : undefined;
    setError(problem);
    if (problem || !turnstile.check()) return;
    setSending(true);
    setBotNotice(null);
    // Mọi lỗi khác vẫn hiện câu "đã gửi" trung tính; chỉ lỗi Turnstile mới giữ form lại để gửi lần nữa.
    const bot = await api("/auth/password/forgot", { method: "POST", body: { email: trimmed, locale, turnstileToken: turnstile.token ?? undefined } }).then(
      () => null,
      (cause: unknown) => (cause instanceof ApiError ? turnstileProblem(cause.code) : null),
    );
    setSending(false);
    if (bot) {
      turnstile.reset();
      return setBotNotice(text.turnstile[bot]);
    }
    setSentTo(trimmed);
  }

  if (sentTo)
    return (
      <FormNotice tone="success" icon={<MailCheck />} title={text.results.forgotSentTitle}>
        {text.results.forgotSentBody(sentTo)}
      </FormNotice>
    );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {botNotice && (
        <FormNotice tone="error" icon={<TriangleAlert />}>
          {botNotice}
        </FormNotice>
      )}
      <TextField label={text.fields.email} type="email" name="email" autoComplete="email" inputMode="email" autoFocus placeholder={text.fields.emailPlaceholder} value={email} onChange={(event) => setEmail(event.target.value)} error={error} />
      <TurnstileWidget control={turnstile} action="forgot_password" locale={locale} />
      <Button type="submit" disabled={isSending} className="h-12 text-lead font-semibold">
        {isSending ? text.forgot.submitting : text.forgot.submit}
      </Button>
    </form>
  );
}

// Đặt lại mật khẩu từ liên kết trong thư (?token=): 204 là xong, 410 là liên kết hết hạn hoặc đã dùng.
// Hết hạn thì thay cả form bằng câu báo và đúng một lối ra (xin liên kết mới).
export function ResetPasswordForm({ locale }: { locale: Locale }) {
  const text = authStrings(locale);
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [state, setState] = useState<"form" | "done" | "invalid">("form");
  const [problem, setProblem] = useState<string | null>(null);
  const [isSending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const issue = !password ? text.validation.passwordMissing : password.length < MIN_PASSWORD ? text.validation.passwordShort : undefined;
    setError(issue);
    if (issue || !token) return;
    setSending(true);
    setProblem(null);
    try {
      await api("/auth/password/reset", { method: "POST", body: { token, password } });
      setState("done");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 410) setState("invalid");
      else if (cause instanceof ApiError && cause.status === 400) setError(locale === "vi" ? cause.message : text.fields.passwordHint);
      else setProblem(text.results.failed);
    } finally {
      setSending(false);
    }
  }

  if (state === "done")
    return (
      <div className="flex flex-col gap-5">
        <FormNotice tone="success" icon={<CircleCheck />} title={text.results.resetDoneTitle}>
          {text.results.resetDoneBody}
        </FormNotice>
        <Button asChild className="h-12 text-lead font-semibold">
          <Link href={localePath(locale, "/login/")}>{text.results.toLogin}</Link>
        </Button>
      </div>
    );

  if (state === "invalid" || !token)
    return (
      <div className="flex flex-col gap-5">
        <FormNotice tone="info" icon={<Link2Off />} title={token ? text.results.resetInvalidTitle : undefined}>
          {token ? text.results.resetInvalidBody : text.results.missingToken}
        </FormNotice>
        <Button asChild className="h-12 text-lead font-semibold">
          <Link href={localePath(locale, "/forgot-password/")}>{text.results.requestNew}</Link>
        </Button>
      </div>
    );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {problem && (
        <FormNotice tone="error" icon={<Link2Off />}>
          {problem}
        </FormNotice>
      )}
      <PasswordField label={text.fields.newPassword} name="new-password" autoComplete="new-password" autoFocus placeholder={text.fields.newPasswordPlaceholder} value={password} onChange={(event) => setPassword(event.target.value)} hint={text.fields.passwordHint} error={error} showLabel={text.fields.show} hideLabel={text.fields.hide} />
      <Button type="submit" disabled={isSending} className="h-12 text-lead font-semibold">
        {isSending ? text.reset.submitting : text.reset.submit}
      </Button>
    </form>
  );
}
