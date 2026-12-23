"use client";

import { Check, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { courseStrings } from "./strings";
import { coursePath } from "./gate";

// Đánh dấu xong một chương (lưu ở tài khoản). Đổi ngay trên nút, API lỗi thì trả lại như cũ.
export function DoneButton({ slug, chapter, initial, locale }: { slug: string; chapter: number; initial: boolean; locale: Locale }) {
  const t = courseStrings(locale).reader;
  const { user, isLoading } = useCurrentUser();
  const router = useRouter();
  const [isDone, setDone] = useState(initial);
  const [isBusy, setBusy] = useState(false);

  if (!user && !isLoading)
    return (
      <Button asChild size="lg" variant="outline">
        <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, coursePath(slug, chapter)))}`}>{t.signInToSave}</Link>
      </Button>
    );

  async function toggle() {
    const done = !isDone;
    setDone(done);
    setBusy(true);
    try {
      await api(`/courses/${slug}/chapters/${chapter}/done`, { method: "PUT", body: { done } });
      router.refresh();
    } catch {
      setDone(!done);
      toast.error(t.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="lg" variant={isDone ? "outline" : "default"} aria-pressed={isDone} disabled={isBusy || !user} onClick={() => void toggle()}>
      {isDone ? <CircleCheck className="text-success" aria-hidden="true" /> : <Check aria-hidden="true" />}
      {isDone ? t.undoDone : t.markDone}
    </Button>
  );
}
