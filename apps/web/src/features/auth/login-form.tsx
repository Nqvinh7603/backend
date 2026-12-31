"use client";

import { CircleCheck, MailWarning, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { NEXT_COOKIE } from "@/features/access/gate";
import { api, ApiError } from "@/features/api/client";
import { localePath, type Locale } from "@/lib/i18n";
import { LegalNote, OrDivider } from "./auth-screen";
import { EMAIL_PATTERN, FormNotice, PasswordField, TextField } from "./fields";
import { GithubButton } from "./github-button";
import { GoogleButton } from "./google-button";
import { loginTarget, onboardingPath } from "./post-auth";
import { authStrings, type AuthStrings } from "./strings";
import { turnstileProblem, TurnstileWidget, useTurnstile } from "./turnstile";

type Outcome = { kind: "invalid" | "disabled" | "tooMany" | "failed" | "botFailed" | "botUnavailable" } | { kind: "unverified"; email: string } | null;

// Google trước (một chạm, nhiều người dùng nhất), rồi email + mật khẩu (POST /api/auth/login) dưới đường chia "hoặc".
// Xong thì về trang định mở (?next= hoặc cookie sob_next do proxy đặt); vừa xác nhận email (?verified=1) thì bước chào mừng; không thì trang chủ.
export function LoginForm({ locale }: { locale: Locale }) {
  const text = authStrings(locale);
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [isSending, setSending] = useState(false);
  const turnstile = useTurnstile();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    const next = { email: !trimmed ? text.validation.emailMissing : !EMAIL_PATTERN.test(trimmed) ? text.validation.emailInvalid : undefined, password: password ? undefined : text.validation.passwordMissing };
    setErrors(next);
    if (next.email || next.password || !turnstile.check()) return;
    setSending(true);
    setOutcome(null);
    try {
      await api("/auth/login", { method: "POST", body: { email: trimmed, password, turnstileToken: turnstile.token ?? undefined } });
      const cookieNext = document.cookie.match(new RegExp(`(?:^|; )${NEXT_COOKIE}=([^;]+)`))?.[1];
      const isVerified = searchParams.get("verified") === "1";
      const target = loginTarget({ next: searchParams.get("next"), nextCookie: cookieNext ? decodeURIComponent(cookieNext) : null, isVerified, isEnglish: locale === "en" });
      document.cookie = `${NEXT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
      // Tài khoản mới đăng nhập lại (đã xác nhận email ở máy khác, chưa qua bước làm quen): qua đó trước, giữ trang định mở.
      const welcome = isVerified ? null : await api<{ required?: boolean }>("/welcome").catch(() => null);
      window.location.assign(welcome?.required ? onboardingPath(locale === "en", target) : target);
    } catch (cause) {
      setSending(false);
      // Token Turnstile chỉ dùng được một lần, kể cả khi sai mật khẩu: lấy token mới cho lần gửi sau.
      turnstile.reset();
      if (!(cause instanceof ApiError)) return setOutcome({ kind: "failed" });
      const bot = turnstileProblem(cause.code);
      if (bot) setOutcome({ kind: bot === "failed" ? "botFailed" : "botUnavailable" });
      else if (cause.status === 401) setOutcome({ kind: "invalid" });
      else if (cause.status === 403 && (cause.code ?? cause.message) === "unverified") setOutcome({ kind: "unverified", email: trimmed });
      else if (cause.status === 403) setOutcome({ kind: "disabled" });
      else if (cause.status === 429) setOutcome({ kind: "tooMany" });
      else setOutcome({ kind: "failed" });
    }
  }

  return (
    <>
      <LegalNote locale={locale} />
      <div className="flex flex-col gap-3">
        <GoogleButton label={text.google} />
        <GithubButton label={text.github} />
      </div>
      <OrDivider label={text.or} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        {outcome?.kind === "unverified" ? (
          <UnverifiedNotice locale={locale} text={text} email={outcome.email} />
        ) : (
          outcome && (
            <FormNotice tone="error" icon={<TriangleAlert />}>
              {outcome.kind === "botFailed" ? text.turnstile.failed : outcome.kind === "botUnavailable" ? text.turnstile.unavailable : text.results[outcome.kind]}
            </FormNotice>
          )
        )}
        <TextField label={text.fields.email} type="email" name="email" autoComplete="email" inputMode="email" autoFocus placeholder={text.fields.emailPlaceholder} value={email} onChange={(event) => setEmail(event.target.value)} error={errors.email} />
        <PasswordField
          label={text.fields.password}
          name="password"
          autoComplete="current-password"
          placeholder={text.fields.passwordPlaceholder}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          showLabel={text.fields.show}
          hideLabel={text.fields.hide}
          aside={
            <Link href={`${localePath(locale, "/forgot-password/")}${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ""}`} className="absolute -top-1 right-0 inline-flex h-8 items-center text-ui text-foreground underline-offset-4 hover:underline">
              {text.fields.forgot}
            </Link>
          }
        />
        <TurnstileWidget control={turnstile} action="login" locale={locale} />
        <Button type="submit" disabled={isSending} className="h-12 text-lead font-semibold">
          {isSending ? text.login.submitting : text.login.submit}
        </Button>
      </form>
    </>
  );
}

// Tài khoản chưa xác nhận email: nói rõ phải làm gì và cho gửi lại thư (API luôn trả 202, không lộ email có tồn tại hay không).
function UnverifiedNotice({ locale, text, email }: { locale: Locale; text: AuthStrings; email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [botProblem, setBotProblem] = useState<"failed" | "unavailable" | null>(null);
  const turnstile = useTurnstile();
  // Thư gửi lại có ô Turnstile riêng (action resend_verification), ẩn trừ khi Cloudflare cần người dùng bấm.
  async function resend() {
    if (!turnstile.check()) return;
    setState("sending");
    setBotProblem(null);
    try {
      await api("/auth/verify/resend", { method: "POST", body: { email, locale, turnstileToken: turnstile.token ?? undefined } });
    } catch (cause) {
      const bot = cause instanceof ApiError ? turnstileProblem(cause.code) : null;
      if (bot) {
        turnstile.reset();
        setBotProblem(bot);
        return setState("idle");
      }
    }
    setState("sent");
  }
  return (
    <FormNotice tone="info" icon={state === "sent" ? <CircleCheck /> : <MailWarning />} title={text.results.unverifiedTitle}>
      <p>{state === "sent" ? text.results.resent : text.results.unverifiedBody(email)}</p>
      {botProblem && <p className="mt-1 text-destructive">{text.turnstile[botProblem]}</p>}
      {state !== "sent" && <TurnstileWidget control={turnstile} action="resend_verification" locale={locale} appearance="interaction-only" className="mt-2" />}
      {state !== "sent" && (
        <button type="button" onClick={resend} disabled={state === "sending"} className="mt-1.5 inline-flex h-9 cursor-pointer items-center font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-60">
          {state === "sending" ? text.results.resending : text.results.resend}
        </button>
      )}
    </FormNotice>
  );
}
