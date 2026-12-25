"use client";

import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/features/api/client";
import { revalidateSiteOwner } from "@/features/site-owner/actions";
import { canSave, ownerLabels, type SiteOwner } from "@/features/site-owner/site-owner";
import type { Locale } from "@/lib/i18n";
import { LoadError } from "./list-states";

const PATH = "/admin/settings/site-owner";
const FIELDS = [
  { key: "name", maxLength: 120 },
  { key: "address", maxLength: 240 },
  { key: "taxCode", maxLength: 16, inputMode: "numeric" },
  { key: "phone", maxLength: 18, inputMode: "tel" },
] as const;

const TEXT = {
  vi: {
    title: "Chủ sở hữu website",
    body: "Hiện công khai ở chân mọi trang, ai cũng đọc được. Cần đủ tên, địa chỉ và mã số thuế; số điện thoại có thể bỏ trống. Xoá hết các ô rồi lưu để gỡ xuống.",
    incomplete: "Điền đủ tên, địa chỉ và mã số thuế, hoặc để trống hết.",
    save: "Lưu và hiện ở chân trang",
    saved: "Đã lưu. Chân trang cập nhật trong vài phút.",
  },
  en: {
    title: "Website owner",
    body: "Shown publicly in the footer of every page. Name, address and tax code go together; the phone is optional. Clear every field and save to take it down.",
    incomplete: "Fill in the name, address and tax code, or leave everything empty.",
    save: "Save and show in the footer",
    saved: "Saved. The footer updates within a few minutes.",
  },
} satisfies Record<Locale, Record<string, string>>;

// Tên, địa chỉ, mã số thuế của chủ website ở chân trang: chủ dự án tự điền, không nằm trong code.
export function SiteOwnerPanel({ locale }: { locale: Locale }) {
  const text = TEXT[locale];
  const labels = ownerLabels(locale);
  const [owner, setOwner] = useState<SiteOwner | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isSaving, setSaving] = useState(false);

  useEffect(() => {
    api<SiteOwner>(PATH).then(setOwner, (cause: unknown) => setLoadError(cause instanceof ApiError ? cause.message : String(cause)));
  }, [attempt]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!owner || isSaving) return;
    if (!canSave(owner)) {
      toast.error(text.incomplete);
      return;
    }
    setSaving(true);
    try {
      setOwner(await api<SiteOwner>(PATH, { method: "PUT", body: owner }));
      void revalidateSiteOwner().catch(() => false);
      toast.success(text.saved);
    } catch (cause) {
      toast.error(cause instanceof ApiError ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  }

  if (loadError) return <LoadError locale={locale} message={loadError} onRetry={() => (setLoadError(null), setAttempt((value) => value + 1))} className="max-w-2xl" />;
  if (!owner) return <Skeleton aria-busy="true" className="h-96 max-w-2xl" />;

  return (
    <form onSubmit={save} className="max-w-2xl border border-border bg-card p-5">
      <h2 className="text-base font-bold text-foreground">{text.title}</h2>
      <p className="mt-1 text-sm text-pretty text-muted-foreground">{text.body}</p>
      <div className="mt-4 grid gap-4">
        {FIELDS.map(({ key, ...field }) => (
          <div key={key} className="grid gap-2">
            <Label htmlFor={`site-owner-${key}`}>{labels[key]}</Label>
            <Input id={`site-owner-${key}`} autoComplete="off" value={owner[key]} onChange={(event) => setOwner({ ...owner, [key]: event.target.value })} {...field} />
          </div>
        ))}
      </div>
      <Button type="submit" className="mt-5" aria-disabled={isSaving}>
        {text.save}
      </Button>
    </form>
  );
}
