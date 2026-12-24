"use client";

import { Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, type ContributionProgram } from "@/features/api/client";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { submissionBody, validateSubmission, type Level, type ProgramType, type SubmissionError, type SubmissionForm } from "./program";
import { CONTRIBUTE_PATH, contributeStrings, MAX_BODY, MAX_CONTEXT, MAX_CREDIT, MAX_TITLE, MY_CONTRIBUTIONS_PATH, TERMS_ANCHOR } from "./strings";

const LEVELS: Level[] = ["junior", "mid", "senior"];
const TYPES: ProgramType[] = ["QUESTION", "POST"];

// Form gửi đóng góp (chỉ thành viên đã đăng nhập; trang nằm dưới /me). Tên ghi công mặc định là tên ngắn ("Duy N.")
// do API tính, sửa được hoặc chọn ẩn danh. Ô đồng ý điều khoản bắt buộc; API lưu phiên bản + thời điểm đồng ý.
export function ContributionForm({ locale, topics, levels }: { locale: Locale; topics: { id: string; title: string }[]; levels: Record<Level, string> }) {
  const text = contributeStrings(locale);
  const router = useRouter();
  const [program, setProgram] = useState<ContributionProgram | null>(null);
  const [form, setForm] = useState<SubmissionForm>({ type: "QUESTION", topic: "", level: "mid", title: "", body: "", context: "", creditName: "", anonymous: false, acceptTerms: false });
  const [errors, setErrors] = useState<SubmissionError[]>([]);
  const [isSending, setSending] = useState(false);

  useEffect(() => {
    api<ContributionProgram>("/contributions/program")
      .then((info) => {
        setProgram(info);
        setForm((current) => (current.creditName ? current : { ...current, creditName: info.defaultCredit ?? "" }));
      })
      .catch(() => setProgram(null));
  }, []);

  const set = <K extends keyof SubmissionForm>(key: K, value: SubmissionForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => current.filter((error) => error !== key && !(key === "acceptTerms" && error === "terms") && !(key === "creditName" && error === "credit")));
  };
  const has = (error: SubmissionError) => errors.includes(error);
  const isFull = Boolean(program && program.pending >= program.maxPending);
  const maxBody = MAX_BODY[form.type];
  const credit = form.creditName.trim();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = validateSubmission(form);
    setErrors(found);
    if (found.length || !program) return;
    setSending(true);
    try {
      await api("/contributions/program", { method: "POST", body: submissionBody(form, locale, program.termsVersion) });
      toast.success(text.sent);
      router.push(localePath(locale, MY_CONTRIBUTIONS_PATH));
    } catch (cause) {
      const message =
        cause instanceof ApiError && cause.code === "pending_limit" ? text.pendingFull(program.maxPending) : cause instanceof ApiError && cause.status === 429 ? text.tooMany : cause instanceof ApiError && /terms changed/i.test(cause.message) ? text.termsChanged : cause instanceof Error ? cause.message : String(cause);
      toast.error(message);
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      {program && (
        <p className={cn("flex flex-wrap gap-x-3 gap-y-1 px-3 py-2.5 text-ui", isFull ? "bg-warning-bg text-foreground" : "bg-muted text-muted-foreground")}>
          <span>{isFull ? text.pendingFull(program.maxPending) : text.pendingCount(program.pending, program.maxPending)}</span>
          <Link href={localePath(locale, CONTRIBUTE_PATH)} className="font-medium text-primary underline-offset-4 hover:underline">
            {text.checklistShort}
          </Link>
        </p>
      )}

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-ui font-medium text-foreground">{text.type}</legend>
        <div role="radiogroup" aria-label={text.type} className="grid grid-cols-2 gap-2 sm:max-w-md">
          {TYPES.map((value) => (
            <button key={value} type="button" role="radio" aria-checked={form.type === value} onClick={() => set("type", value)} className={cn("h-11 cursor-pointer border px-3 text-ui font-medium transition-colors", form.type === value ? "border-primary bg-primary-light text-primary" : "border-border-strong text-foreground hover:bg-item-hover")}>
              {text.types[value]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="contribution-topic">{text.topic}</Label>
          <Select value={form.topic} onValueChange={(value) => set("topic", value)}>
            <SelectTrigger id="contribution-topic" aria-invalid={has("topic")} className="h-11 w-full md:h-10">
              <SelectValue placeholder={text.topicPlaceholder} />
            </SelectTrigger>
            <SelectContent>
              {topics.map((topic) => (
                <SelectItem key={topic.id} value={topic.id}>
                  {topic.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="contribution-level">{text.level}</Label>
          <Select value={form.level} onValueChange={(value) => set("level", value as Level)}>
            <SelectTrigger id="contribution-level" className="h-11 w-full md:h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEVELS.map((value) => (
                <SelectItem key={value} value={value}>
                  {levels[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="contribution-title">{form.type === "QUESTION" ? text.titleQuestion : text.titlePost}</Label>
        <Input id="contribution-title" maxLength={MAX_TITLE} aria-invalid={has("title")} value={form.title} onChange={(event) => set("title", event.target.value)} className="h-11 md:h-10" />
        {form.type === "QUESTION" && <p className="text-meta text-muted-foreground">{text.titleHint}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="contribution-body">{form.type === "QUESTION" ? text.bodyQuestion : text.bodyPost}</Label>
        <Textarea id="contribution-body" maxLength={maxBody} aria-invalid={has("body")} value={form.body} onChange={(event) => set("body", event.target.value)} className="min-h-72 font-mono text-ui" />
        <p className={cn("text-meta tabular-nums", form.body.length > maxBody ? "text-destructive" : "text-muted-foreground")}>{text.bodyHint(form.body.length, maxBody)}</p>
      </div>

      {form.type === "QUESTION" && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="contribution-context">{text.context}</Label>
          <Input id="contribution-context" maxLength={MAX_CONTEXT} aria-invalid={has("context")} placeholder={text.contextPlaceholder} value={form.context} onChange={(event) => set("context", event.target.value)} className="h-11 md:h-10" />
        </div>
      )}

      <fieldset className="flex flex-col gap-2 border-t border-border pt-5">
        <legend className="sr-only">{text.credit}</legend>
        <div className="flex flex-col gap-1.5 sm:max-w-md">
          <Label htmlFor="contribution-credit">{text.creditName}</Label>
          <Input id="contribution-credit" maxLength={MAX_CREDIT} disabled={form.anonymous} aria-invalid={has("credit")} value={form.anonymous ? "" : form.creditName} onChange={(event) => set("creditName", event.target.value)} className="h-11 md:h-10" />
        </div>
        <Label className="flex w-fit cursor-pointer items-center gap-2 text-ui font-normal">
          <Checkbox checked={form.anonymous} onCheckedChange={(checked) => set("anonymous", checked === true)} />
          {text.anonymous}
        </Label>
        <p className="text-meta text-muted-foreground">{form.anonymous || !credit ? text.creditAnonymous : text.creditPreview(credit)}</p>
      </fieldset>

      <div className={cn("flex flex-col gap-1.5 border p-4", has("terms") ? "border-destructive" : "border-border")}>
        <Label className="flex cursor-pointer items-start gap-3 text-desc font-normal leading-relaxed">
          <Checkbox className="mt-1" checked={form.acceptTerms} aria-invalid={has("terms")} onCheckedChange={(checked) => set("acceptTerms", checked === true)} />
          <span>
            {text.terms}{" "}
            <Link href={localePath(locale, TERMS_ANCHOR[locale])} target="_blank" className="font-medium text-primary underline-offset-4 hover:underline">
              {text.termsLink}
            </Link>
            .
          </span>
        </Label>
        {has("terms") && <p className="text-meta text-destructive">{text.termsRequired}</p>}
      </div>

      <div>
        <Button type="submit" disabled={isSending || !program || isFull} className="h-11 md:h-10">
          <Send />
          {isSending ? text.sending : text.send}
        </Button>
      </div>
    </form>
  );
}
