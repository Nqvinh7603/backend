"use client";

import { LogIn, MessageSquarePlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { adminStrings } from "@/features/admin/strings";
import { api, ApiError, type CommunityQuestion } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Kind = "FEEDBACK" | "QUESTION";
type Level = "junior" | "mid" | "senior";

// Cuối mỗi bài: câu hỏi cộng đồng đã được duyệt, và nút gửi góp ý / đề xuất câu hỏi mới.
export function PostContributions({ locale, slug, levels }: { locale: Locale; slug: string; levels: Record<Level, string> }) {
  const text = adminStrings(locale).contribute;
  const [questions, setQuestions] = useState<CommunityQuestion[]>([]);

  useEffect(() => {
    api<CommunityQuestion[]>(`/questions?postSlug=${encodeURIComponent(slug)}&locale=${locale}`)
      .then(setQuestions)
      .catch(() => setQuestions([]));
  }, [slug, locale]);

  return (
    <section className="mt-12">
      {questions.length > 0 && (
        <>
          <h2 className="text-xl font-bold text-foreground">{text.community}</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {questions.map((question) => (
              <li key={question.id} className="rounded-2xl bg-card p-5 shadow-card ring-1 ring-black/3 dark:ring-white/10">
                <p className="text-base font-semibold text-foreground">{question.title}</p>
                {question.body && <p className="mt-1.5 text-sm leading-6 whitespace-pre-line text-muted-foreground">{question.body}</p>}
                {question.answer && (
                  <details className="group mt-3">
                    <summary className="cursor-pointer text-sm font-medium text-primary">{text.showAnswer}</summary>
                    <p className="mt-2 rounded-xl bg-muted p-3 text-sm leading-6 whitespace-pre-line text-foreground/85">{question.answer}</p>
                  </details>
                )}
                {question.authorName && <p className="mt-3 text-xs text-muted-foreground">{text.by(question.authorName)}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      <ContributeDialog locale={locale} slug={slug} levels={levels} />
    </section>
  );
}

function ContributeDialog({ locale, slug, levels }: { locale: Locale; slug: string; levels: Record<Level, string> }) {
  const text = adminStrings(locale).contribute;
  const { user } = useCurrentUser();
  const [isOpen, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("QUESTION");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [answer, setAnswer] = useState("");
  const [level, setLevel] = useState<Level>("mid");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [isSending, setSending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    try {
      await api("/contributions", {
        method: "POST",
        body: { type: kind, postSlug: slug, locale, title: title.trim(), body: body.trim(), ...(kind === "QUESTION" ? { level, answer: answer.trim() || undefined } : {}) },
      });
      setResult({ ok: true, message: text.sent });
      setTitle("");
      setBody("");
      setAnswer("");
    } catch (cause) {
      setResult({ ok: false, message: cause instanceof ApiError && cause.status === 429 ? text.tooMany : cause instanceof Error ? cause.message : String(cause) });
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => (setOpen(open), setResult(null))}>
      <DialogTrigger asChild>
        <Button variant="outline" className="mt-6 h-11 rounded-xl bg-card px-4 text-sm font-semibold">
          <MessageSquarePlus />
          {text.open}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          {!user && <DialogDescription>{text.signIn}</DialogDescription>}
        </DialogHeader>
        {!user ? (
          <Button asChild className="h-11 rounded-xl">
            <a href={locale === "vi" ? "/login/" : "/en/login/"}>
              <LogIn />
              {text.signInButton}
            </a>
          </Button>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div role="radiogroup" aria-label={text.type} className="grid grid-cols-2 gap-2">
              {(["QUESTION", "FEEDBACK"] as Kind[]).map((value) => (
                <button key={value} type="button" role="radio" aria-checked={kind === value} onClick={() => setKind(value)} className={cn("cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors", kind === value ? "border-primary bg-primary-light text-primary" : "border-border text-foreground hover:bg-item-hover")}>
                  {value === "QUESTION" ? text.question : text.feedback}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="contribution-title">{kind === "QUESTION" ? text.headingQuestion : text.heading}</Label>
              <Input id="contribution-title" required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className="h-11 rounded-xl md:h-10" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="contribution-body">{kind === "QUESTION" ? text.bodyQuestion : text.body}</Label>
              <Textarea id="contribution-body" required={kind === "FEEDBACK"} maxLength={8000} value={body} onChange={(event) => setBody(event.target.value)} className="min-h-24 rounded-xl" />
            </div>
            {kind === "QUESTION" && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="contribution-answer">{text.answer}</Label>
                  <Textarea id="contribution-answer" maxLength={8000} value={answer} onChange={(event) => setAnswer(event.target.value)} className="min-h-24 rounded-xl" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{text.level}</Label>
                  <Select value={level} onValueChange={(value) => setLevel(value as Level)}>
                    <SelectTrigger className="h-11 w-full rounded-xl md:h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(levels) as Level[]).map((value) => (
                        <SelectItem key={value} value={value}>
                          {levels[value]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            {result && <p className={cn("rounded-xl px-3 py-2 text-sm", result.ok ? "bg-success-bg text-success" : "bg-destructive/10 text-destructive")}>{result.message}</p>}
            <Button type="submit" disabled={isSending} className="h-11 rounded-xl md:h-10">
              {text.send}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
