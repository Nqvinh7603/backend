"use client";

import { MailCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { NewsletterOptIn, optInQuery } from "@/features/account/newsletter-opt-in";
import { NEXT_COOKIE, safeNext } from "@/features/access/gate";
import { api, ApiError } from "@/features/api/client";
import { localePath, type Locale } from "@/lib/i18n";
import { OrDivider } from "./auth-screen";
import { EMAIL_PATTERN, FormNotice, PasswordField, TextField } from "./fields";
import { GithubButton } from "./github-button";
import { GoogleButton } from "./google-button";
import { NEXT_MAX_AGE_SIGNUP } from "./post-auth";
import { authStrings } from "./strings";
import { turnstileProblem, TurnstileWidget, useTurnstile } from "./turnstile";

const MIN_PASSWORD = 10;

// Đăng ký email + mật khẩu (POST /api/auth/register → 202): thay form bằng màn "kiểm tra hộp thư".
// Kiểm ở trình duyệt đúng luật của server (≥ 10 ký tự, khác email); mật khẩu quá phổ biến thì server báo lại.
export function SignupForm({ locale }: { locale: Locale }) {
  const text = authStrings(locale);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isSending, setSending] = useState(false);
  // Ô đồng ý nhận email ưu đãi + bài mới: mặc định trống. Gửi cả notifyNewPosts để API cũ vẫn bật bản tin như trước.
  const [consent, setConsent] = useState(false);
  const turnstile = useTurnstile();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    const next = {
      name: name.trim() ? undefined : text.validation.nameMissing,
      email: !trimmedEmail ? text.validation.emailMissing : !EMAIL_PATTERN.test(trimmedEmail) ? text.validation.emailInvalid : undefined,
      password: !password ? text.validation.passwordMissing : password.length < MIN_PASSWORD ? text.validation.passwordShort : password.trim().toLowerCase() === trimmedEmail.toLowerCase() ? text.validation.passwordIsEmail : undefined,
    };
    setErrors(next);
    if (next.name || next.email || next.password || !turnstile.check()) return;
    setSending(true);
    setProblem(null);
    try {
      await api("/auth/register", { method: "POST", body: { name: name.trim(), email: trimmedEmail, password, locale, marketingConsent: consent, notifyNewPosts: consent, turnstileToken: turnstile.token ?? undefined } });
      // Đăng ký từ một trang cụ thể (?next=): nhớ trang đó 1 ngày, để bấm link xác nhận trong email xong là quay về đúng chỗ.
      const next = safeNext(new URLSearchParams(window.location.search).get("next"));
      if (next) document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=${NEXT_MAX_AGE_SIGNUP}; SameSite=Lax`;
      setSentTo(trimmedEmail);
    } catch (cause) {
      turnstile.reset();
      const bot = cause instanceof ApiError ? turnstileProblem(cause.code) : null;
      if (!(cause instanceof ApiError)) setProblem(text.results.failed);
      else if (bot) setProblem(text.turnstile[bot]);
      else if (cause.status === 409) setProblem(text.results.exists);
      else if (cause.status === 403) setProblem(text.results.inviteOnly);
      // 400: luật mật khẩu của server (quá phổ biến…). Câu của server là tiếng Việt; bản tiếng Anh dùng câu gợi ý chung.
      else if (cause.status === 400) setErrors({ password: locale === "vi" ? cause.message : text.fields.passwordHint });
      else setProblem(text.results.failed);
    } finally {
      setSending(false);
    }
  }

  if (sentTo)
    return (
      <FormNotice tone="success" icon={<MailCheck />} title={text.results.registeredTitle}>
        {text.results.registeredBody(sentTo)}
      </FormNotice>
    );

  return (
    <>
      {/* Nút Google / GitHub đọc ?next= nên cần ranh giới Suspense riêng; form vẫn dựng sẵn trên server. */}
      <Suspense>
        <div className="flex flex-col gap-3">
          <GoogleButton label={text.google} query={optInQuery(consent, locale)} consent={consent} />
          <GithubButton label={text.github} query={optInQuery(consent, locale)} consent={consent} />
        </div>
      </Suspense>
      <OrDivider label={text.or} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        {problem && (
          <FormNotice tone="error" icon={<TriangleAlert />}>
            {problem}
            {problem === text.results.exists && (
              <span className="mt-1 flex flex-wrap gap-x-4">
                <Link href={localePath(locale, "/login/")} className="font-semibold underline underline-offset-4">
                  {text.results.toLogin}
                </Link>
                <Link href={`${localePath(locale, "/forgot-password/")}?email=${encodeURIComponent(email.trim())}`} className="font-semibold underline underline-offset-4">
                  {text.fields.forgot}
                </Link>
              </span>
            )}
          </FormNotice>
        )}
        <TextField label={text.fields.name} name="name" autoComplete="name" autoFocus placeholder={text.fields.namePlaceholder} value={name} onChange={(event) => setName(event.target.value)} error={errors.name} maxLength={100} />
        <TextField label={text.fields.email} type="email" name="email" autoComplete="email" inputMode="email" placeholder={text.fields.emailPlaceholder} value={email} onChange={(event) => setEmail(event.target.value)} error={errors.email} />
        <PasswordField label={text.fields.password} name="password" autoComplete="new-password" placeholder={text.fields.newPasswordPlaceholder} value={password} onChange={(event) => setPassword(event.target.value)} hint={text.fields.passwordHint} error={errors.password} showLabel={text.fields.show} hideLabel={text.fields.hide} />
        {/* Chỉ hiện ô kiểm tra khi Cloudflare cần người dùng bấm: nút gửi nằm ngay dưới các ô nhập, không bị đẩy xuống. */}
        <TurnstileWidget control={turnstile} action="signup" locale={locale} appearance="interaction-only" />
        {/* Ô đồng ý ngay cạnh nút gửi, để quyết định nằm sát hành động tạo tài khoản. */}
        <NewsletterOptIn locale={locale} id="signup-consent" kind="marketing" checked={consent} onChange={setConsent} />
        <Button type="submit" disabled={isSending} className="h-12 text-lead font-semibold">
          {isSending ? text.signup.submitting : text.signup.submit}
        </Button>
      </form>
    </>
  );
}
