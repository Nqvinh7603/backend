"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CheckDraw } from "@/components/ui/check-draw";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { safePagePath } from "@/features/companion/feedback";
import type { Locale } from "@/lib/i18n";
import { reportMentor } from "./events";
import { FORM_ID } from "./paths";
import { GOAL_MAX, HANDLE_MAX, LINK_MAX, mentorPayload, mentorProblems, WHEN, type MentorField, type MentorRequest } from "./request";
import type { MentorText } from "./strings";

type Props = { locale: Locale; t: MentorText["form"]; contact: string; links: { privacy: string; quickTest: string }; others: ReactNode };
const EMPTY: Omit<MentorRequest, "email"> = { goal: "", when: null, handle: "", link: "" };

// "Đăng ký nói chuyện" cho cả khách và thành viên: ba ô cần để trả lời một người, hai ô không bắt buộc. Gửi xong, lời nhận hiện đúng chỗ của
// form; form chỉ ẩn đi (mentor.css giữ chiều cao ở màn hẹp) nên chữ còn nguyên để sửa rồi gửi lại.
export function RequestForm({ locale, t, contact, links, others }: Props) {
  const { user, isLoading } = useCurrentUser();
  const [fields, setFields] = useState(EMPTY);
  // Chưa gõ thì dùng email tài khoản.
  const [typedEmail, setTypedEmail] = useState<string | null>(null);
  const [problems, setProblems] = useState<MentorField[]>([]);
  const [failure, setFailure] = useState<"failed" | "limited" | null>(null);
  const [isSending, setSending] = useState(false);
  const [isSent, setSent] = useState(false);
  const panel = useRef<HTMLFormElement>(null);
  const received = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const form: MentorRequest = { ...fields, email: typedEmail ?? user?.email ?? "" };

  useEffect(() => {
    if (!isLoading) reportMentor("mentor_viewed", Boolean(user));
  }, [isLoading, user]);

  useEffect(() => {
    if (isSent) received.current?.focus();
  }, [isSent]);

  // Sửa sau khi gửi thường là vì gõ nhầm email, nên con trỏ về ô đó (sau lần vẽ hiện form lại).
  function edit() {
    setSent(false);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("#mentor-email")?.focus());
  }

  function change(field: MentorField | "handle", patch: Partial<typeof fields>) {
    setFields({ ...fields, ...patch });
    setProblems(problems.filter((problem) => problem !== field));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isSending) return;
    const found = mentorProblems(form);
    setProblems(found);
    setFailure(null);
    if (found.length > 0) {
      panel.current?.querySelector<HTMLElement>(`[data-field="${found[0]}"]`)?.focus();
      return;
    }
    setSending(true);
    try {
      const context = { url: safePagePath(location.pathname, location.search), locale, viewport: `${window.innerWidth}x${window.innerHeight}` };
      await api("/bug-reports", { method: "POST", body: mentorPayload(form, context) });
      reportMentor("mentor_sent", Boolean(user));
      setSent(true);
    } catch (cause) {
      setFailure(cause instanceof ApiError && cause.status === 429 ? "limited" : "failed");
    } finally {
      setSending(false);
    }
  }

  // Thuộc tính chung của một ô: chỗ nhận con trỏ khi sai, và dòng gợi ý hay dòng báo lỗi đọc kèm.
  const field = (name: MentorField, hint?: string) => {
    const isWrong = problems.includes(name);
    return {
      control: { "data-field": name, "aria-invalid": isWrong || undefined, "aria-describedby": isWrong || hint ? `${id}-${name}` : undefined },
      note: isWrong ? (
        <p id={`${id}-${name}`} data-wrong="" className="mt-hint">
          {t.errors[name]}
        </p>
      ) : (
        hint && (
          <p id={`${id}-${name}`} className="mt-hint">
            {hint}
          </p>
        )
      ),
    };
  };
  const goal = field("goal", t.goalHint);
  const when = field("when");
  const email = field("email");
  const link = field("link", t.linkHint);
  const [beforeEmail, afterEmail] = t.sentBody.split("{email}");

  return (
    <div id={FORM_ID} className="mt-form rounded-3xl">
      <form ref={panel} onSubmit={submit} noValidate aria-labelledby={`${id}-title`} inert={isSent} data-sent={isSent || undefined}>
        <h2 id={`${id}-title`} className="text-title-sm text-foreground sm:text-title">
          {t.title}
        </h2>
        <div className="mt-field">
          <label htmlFor="mentor-goal">{t.goal}</label>
          <Textarea id="mentor-goal" rows={4} maxLength={GOAL_MAX} value={form.goal} onChange={(event) => change("goal", { goal: event.target.value })} className="min-h-28 px-3 md:text-ui" {...goal.control} />
          {goal.note}
        </div>
        <fieldset className="mt-field" aria-describedby={when.control["aria-describedby"]}>
          <legend>{t.when}</legend>
          <div className="mt-choices">
            {WHEN.map((value, index) => (
              <button key={value} type="button" aria-pressed={form.when === value} data-field={index === 0 ? "when" : undefined} data-wrong={when.control["aria-invalid"]} className="mt-choice press rounded-lg" onClick={() => change("when", { when: value })}>
                {t.whens[value]}
              </button>
            ))}
          </div>
          {when.note}
        </fieldset>
        <div className="mt-pair">
          <div className="mt-field">
            <label htmlFor="mentor-email">{t.email}</label>
            <Input
              id="mentor-email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(event) => {
                setTypedEmail(event.target.value);
                setProblems(problems.filter((problem) => problem !== "email"));
              }}
              {...email.control}
            />
            {email.note}
          </div>
          <div className="mt-field">
            <label htmlFor="mentor-handle">{t.handle}</label>
            <Input id="mentor-handle" maxLength={HANDLE_MAX} value={form.handle} onChange={(event) => change("handle", { handle: event.target.value })} aria-describedby={`${id}-handle`} />
            <p id={`${id}-handle`} className="mt-hint">
              {t.handleHint}
            </p>
          </div>
        </div>
        <div className="mt-field">
          <label htmlFor="mentor-link">{t.link}</label>
          <Input id="mentor-link" type="url" inputMode="url" maxLength={LINK_MAX} value={form.link} onChange={(event) => change("link", { link: event.target.value })} {...link.control} />
          {link.note}
        </div>
        <div className="mt-send">
          <Button type="submit" size="lg" className="h-12" disabled={isSending}>
            {isSending ? t.sending : t.send}
          </Button>
          <p className="text-ui text-muted-foreground">
            {t.privacy}{" "}
            <Link href={links.privacy} className="mt-link">
              {t.privacyLink}
            </Link>
          </p>
        </div>
        <p role="alert" className="mt-failure">
          {failure && (
            <>
              {t[failure]}{" "}
              <a href={`mailto:${contact}`} className="mt-link">
                {contact}
              </a>
            </>
          )}
        </p>
        {others}
      </form>
      {isSent && (
        <div className="mt-received">
          <CheckDraw className="size-12 text-primary" />
          <h2 ref={received} tabIndex={-1} className="mt-4 text-title-sm text-foreground outline-none sm:text-title">
            {t.sentTitle}
          </h2>
          <p className="mt-2 text-lead text-foreground">
            {beforeEmail}
            <strong className="font-semibold wrap-anywhere">{form.email.trim()}</strong>
            {afterEmail}
          </p>
          <p className="mt-6 text-lead text-pretty text-muted-foreground">{t.sentNext}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href={links.quickTest}>{t.sentNextLink}</Link>
            </Button>
            <Button type="button" variant="outline" size="lg" onClick={edit}>
              {t.again}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
