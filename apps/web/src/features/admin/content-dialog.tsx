"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/features/api/client";
import { VISIBILITIES, type Visibility } from "@/features/content/status";
import type { Locale } from "@/lib/i18n";
import { contentStrings } from "./content-strings";
import { ACCESSES, rowAccess, type Access, type ContentRow, type ContentStatusChange } from "./content-types";
import { errorMessage } from "./use-resource";

const INHERIT = "inherit";

// <input type="datetime-local"> dùng giờ máy người sửa; API nhận ISO (UTC).
function toLocalInput(iso?: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

// Sửa trạng thái một mục: trạng thái chung, nổi bật (chỉ bài viết), giờ đăng, và trạng thái riêng từng ngôn ngữ.
export function ContentDialog({ locale, row, onClose, onSaved }: { locale: Locale; row: ContentRow; onClose: () => void; onSaved: () => void }) {
  const text = contentStrings(locale);
  const [status, setStatus] = useState<string>(row.shared?.status ?? INHERIT);
  const [featured, setFeatured] = useState<string>(row.shared?.featured == null ? INHERIT : row.shared.featured ? "on" : "off");
  const [publishAt, setPublishAt] = useState(toLocalInput(row.shared?.publishAt));
  const access0 = rowAccess(row);
  const [access, setAccess] = useState<string>(access0.override ?? INHERIT);
  const [vi, setVi] = useState<string>(row.languages.vi?.status ?? INHERIT);
  const [en, setEn] = useState<string>(row.languages.en?.status ?? INHERIT);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const title = row.titleVi ?? row.titleEn ?? row.slug;
  const statusLabel = (value?: Visibility | null) => (value ? text.status[value] : text.status.published);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (status === "hidden" && publishAt) {
      setError(text.hiddenNoSchedule);
      return;
    }
    setBusy(true);
    setError(null);
    const items = [{ type: row.type, slug: row.slug }];
    const shared: ContentStatusChange = { status: status as Visibility | "inherit", publishAt: publishAt ? new Date(publishAt).toISOString() : INHERIT };
    if (row.type === "post") shared.featured = featured === INHERIT ? INHERIT : featured === "on";
    // Quyền truy cập đi cùng lệnh đổi trạng thái chung (lang "*"), y như status / featured; chỉ gửi khi đổi.
    if (row.type === "question" && access !== (access0.override ?? INHERIT)) shared.access = access as Access | "inherit";
    try {
      await api("/admin/content/status", { method: "PUT", body: { items, ...shared } });
      for (const [lang, value, before] of [["vi", vi, row.languages.vi?.status ?? INHERIT], ["en", en, row.languages.en?.status ?? INHERIT]] as const) {
        if (value !== before) await api("/admin/content/status", { method: "PUT", body: { items, lang, status: value } });
      }
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  const statusOptions = (inheritLabel: string) => [
    [INHERIT, inheritLabel],
    ...VISIBILITIES.map((value) => [value, text.status[value]]),
  ];

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>{text.dialogTitle}</DialogTitle>
        <DialogDescription>
          <span className="block font-semibold text-foreground">{title}</span>
          {text.dialogBody}
        </DialogDescription>
        <form onSubmit={save} className="mt-2 flex flex-col gap-5">
          <Field label={text.sharedStatus} hint={text.markdownSays(statusLabel(row.frontmatter.status))}>
            <Choice value={status} onChange={setStatus} options={statusOptions(text.inherit)} label={text.sharedStatus} />
          </Field>
          {row.type === "post" && (
            <Field label={text.featuredLabel}>
              <Choice value={featured} onChange={setFeatured} options={Object.entries(text.featuredOptions)} label={text.featuredLabel} />
            </Field>
          )}
          {row.type === "question" && (
            <Field label={text.accessLabel} hint={text.accessHint}>
              <Choice value={access} onChange={setAccess} options={[[INHERIT, text.accessDefault(text.access[access0.fm])], ...ACCESSES.map((value) => [value, text.access[value]])]} label={text.accessLabel} />
            </Field>
          )}
          <Field label={text.publishAt} hint={text.publishAtHint} htmlFor="content-publish-at">
            <div className="flex gap-2">
              <Input id="content-publish-at" type="datetime-local" value={publishAt} onChange={(event) => setPublishAt(event.target.value)} className="flex-1" />
              {publishAt && (
                <Button type="button" variant="ghost" onClick={() => setPublishAt("")}>
                  {text.clearSchedule}
                </Button>
              )}
            </div>
          </Field>
          <fieldset className="border-t border-border pt-4">
            <legend className="pr-2 text-label text-muted-foreground">{text.perLanguage}</legend>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              {row.titleVi && (
                <Field label={text.languageNames.vi}>
                  <Choice value={vi} onChange={setVi} options={statusOptions(text.inheritShared)} label={text.languageNames.vi} />
                </Field>
              )}
              {row.titleEn && (
                <Field label={text.languageNames.en}>
                  <Choice value={en} onChange={setEn} options={statusOptions(text.inheritShared)} label={text.languageNames.en} />
                </Field>
              )}
            </div>
          </fieldset>
          {error && (
            <p role="alert" className="bg-destructive/10 px-4 py-3 text-ui text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {text.cancel}
            </Button>
            <Button type="submit" disabled={isBusy}>
              {text.save}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor} className="text-ui font-semibold text-foreground">
        {label}
      </Label>
      {children}
      {hint && <p className="text-meta text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Choice({ value, onChange, options, label }: { value: string; onChange: (value: string) => void; options: string[][]; label: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-10 w-full bg-card">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([optionValue, optionLabel]) => (
          <SelectItem key={optionValue} value={optionValue}>
            {optionLabel}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
