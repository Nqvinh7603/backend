"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, type Contribution, type Page } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { adminStrings } from "./strings";

type Status = "PENDING" | "ACCEPTED" | "REJECTED";

// Duyệt góp ý và câu hỏi người dùng gửi (EDITOR trở lên). Câu hỏi được nhận sẽ hiện ở cuối bài.
export function ContributionsPanel({ locale }: { locale: Locale }) {
  const text = adminStrings(locale);
  const [status, setStatus] = useState<Status>("PENDING");
  const [items, setItems] = useState<Contribution[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await api<Page<Contribution>>(`/admin/contributions?status=${status}`)).items);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : String(cause));
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function review(item: Contribution, decision: "ACCEPTED" | "REJECTED") {
    try {
      await api(`/admin/contributions/${item.id}`, { method: "PATCH", body: { status: decision, note: notes[item.id] || undefined } });
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : String(cause));
    }
  }

  const labels: Record<Status, string> = { PENDING: text.contributions.pending, ACCEPTED: text.contributions.accepted, REJECTED: text.contributions.rejected };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(labels) as Status[]).map((item) => (
          <button key={item} type="button" onClick={() => setStatus(item)} className={cn("h-9 cursor-pointer rounded-xl px-3.5 text-sm font-medium transition-colors", item === status ? "bg-primary-light text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
            {labels[item]}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {items.length === 0 && <p className="rounded-2xl bg-card p-8 text-center text-sm text-muted-foreground shadow-card ring-1 ring-black/3 dark:ring-white/10">{text.contributions.empty}</p>}
      <ul className="grid gap-3 lg:grid-cols-2">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 rounded-2xl bg-card p-5 shadow-card ring-1 ring-black/3 dark:ring-white/10">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className={cn("font-semibold", item.type === "QUESTION" ? "text-primary" : "text-warning")}>{item.type === "QUESTION" ? text.contributions.question : text.contributions.feedback}</span>
              {item.postSlug && (
                <span>
                  {text.contributions.post}: {item.postSlug}
                </span>
              )}
              {item.authorName && <span>{item.authorName}</span>}
            </p>
            <h3 className="text-base font-bold text-foreground">{item.title}</h3>
            {item.body && <p className="text-sm leading-6 whitespace-pre-line text-foreground/85">{item.body}</p>}
            {item.answer && (
              <div className="rounded-xl bg-muted p-3 text-sm leading-6 whitespace-pre-line text-foreground/85">
                <p className="mb-1 text-xs font-medium text-muted-foreground">{text.contributions.answer}</p>
                {item.answer}
              </div>
            )}
            {item.reviewNote && <p className="text-sm text-muted-foreground italic">{item.reviewNote}</p>}
            {status === "PENDING" && (
              <div className="mt-2 flex flex-col gap-2">
                <Textarea value={notes[item.id] ?? ""} onChange={(event) => setNotes({ ...notes, [item.id]: event.target.value })} placeholder={text.contributions.note} className="min-h-16 rounded-xl" />
                <div className="flex gap-2">
                  <Button size="sm" className="rounded-lg" onClick={() => review(item, "ACCEPTED")}>
                    {text.contributions.accept}
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-lg" onClick={() => review(item, "REJECTED")}>
                    {text.contributions.reject}
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
