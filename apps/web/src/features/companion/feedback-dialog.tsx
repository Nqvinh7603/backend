"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { buildPayload, checkScreenshot, errorRing, MESSAGE_MAX, safePagePath, SCREENSHOT_MAX_BYTES, validateForm, type FeedbackForm, type FeedbackKind, type FormError } from "./feedback";
import { Mascot } from "./mascot";
import { closeFeedback, useCompanionState } from "./store";
import { companionStrings } from "./strings";

const EMPTY: Omit<FeedbackForm, "kind" | "email"> = { message: "", steps: "", expected: "" };
const MAX_SIDE = 2560;

// Hộp "Góp ý & báo lỗi": hai tab (Góp ý | Báo lỗi), email (thành viên điền sẵn email tài khoản, sửa được), nội dung bắt
// buộc, ở tab Báo lỗi thêm "Cách tái hiện / Link trang" (điền sẵn trang đang xem) và "mong đợi gì"; một ảnh chụp chọn từ máy
// hoặc dán (Ctrl+V) ở bất kỳ đâu trong hộp. Ảnh được vẽ lại qua canvas trước khi gửi (bỏ EXIF, thu về ≤ 2560px). Gửi xong:
// lời cảm ơn trong hộp + toast. Không bao giờ chặn trang: lỗi mạng chỉ hiện dòng báo, giữ nguyên chữ đã viết.
export function FeedbackDialog({ locale }: { locale: Locale }) {
  const t = companionStrings(locale);
  const { dialog } = useCompanionState();
  const { user } = useCurrentUser();
  const [kind, setKind] = useState<FeedbackKind>("BUG");
  const [fields, setFields] = useState(EMPTY);
  const [email, setEmail] = useState("");
  const [shot, setShot] = useState<string | null>(null);
  const [shotError, setShotError] = useState<string | null>(null);
  const [error, setError] = useState<FormError>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSending, setSending] = useState(false);
  const [isSent, setSent] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const ids = useId();
  const isOpen = dialog !== null;

  // Mở hộp: tab theo lối vào, điền sẵn email tài khoản và trang đang xem (chỉ khi ô còn trống).
  // Đặt lại state ngay trong render khi lối vào đổi (mẫu "adjust state when a prop changes"), không dùng effect.
  const [openedFor, setOpenedFor] = useState<FeedbackKind | null>(null);
  if (dialog !== openedFor) {
    setOpenedFor(dialog);
    if (dialog) {
      setKind(dialog);
      setSent(false);
      setSubmitError(null);
      setEmail((current) => current || user?.email || "");
      setFields((current) => (current.steps || typeof window === "undefined" ? current : { ...current, steps: safePagePath(location.pathname, location.search) }));
    }
  }

  const form: FeedbackForm = { kind, email, ...fields };
  const isBug = kind === "BUG";

  async function attach(file: File | null | undefined) {
    if (!file) return;
    const check = checkScreenshot(file);
    if (!check.ok) {
      setShotError(check.reason === "type" ? t.screenshotType : t.screenshotSize);
      return;
    }
    setShotError(null);
    const data = await reencode(file).catch(() => readAsDataUrl(file));
    if (data.length > (SCREENSHOT_MAX_BYTES * 4) / 3 + 64) {
      setShotError(t.screenshotSize);
      return;
    }
    setShot(data);
  }

  function onPaste(event: ClipboardEvent<HTMLElement>) {
    const item = Array.from(event.clipboardData.items).find((entry) => entry.kind === "file" && entry.type.startsWith("image/"));
    if (!item) return;
    event.preventDefault();
    void attach(item.getAsFile());
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateForm(form);
    setError(problem);
    if (problem) return;
    setSending(true);
    setSubmitError(null);
    try {
      const context = { url: safePagePath(location.pathname, location.search), locale, viewport: `${window.innerWidth}x${window.innerHeight}`, consoleErrors: errorRing.snapshot() };
      await api("/bug-reports", { method: "POST", body: buildPayload(form, context, shot) });
      setSent(true);
      setFields(EMPTY);
      setShot(null);
      toast.success(t.toastSent);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError && cause.status === 429 ? t.rateLimited : t.failed);
    } finally {
      setSending(false);
    }
  }

  const field = "flex flex-col gap-1.5";
  const label = "text-ui font-medium text-foreground";
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeFeedback()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-lg" onPaste={onPaste}>
        <div className="flex items-start gap-3 border-b border-border px-5 pt-5 pb-4">
          <Mascot mood={isSent ? "cheer" : "happy"} className="size-10 shrink-0" />
          <div className="min-w-0 pr-6">
            <DialogTitle className="text-subhead text-foreground">{t.dialogTitle}</DialogTitle>
            <DialogDescription className="mt-0.5 text-desc text-muted-foreground">{t.dialogLead}</DialogDescription>
          </div>
        </div>

        {isSent ? (
          <div className="flex flex-col items-start gap-3 px-5 py-6" role="status">
            <p className="text-item text-foreground">{t.thanks}</p>
            <p className="text-desc text-muted-foreground">{t.thanksBody}</p>
            <div className="mt-2 flex gap-2">
              <Button onClick={closeFeedback}>{t.done}</Button>
              <Button variant="outline" onClick={() => setSent(false)}>
                {t.sendAnother}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 py-4">
            <div role="tablist" aria-label={t.dialogTitle} className="grid grid-cols-2 border border-border">
              {(["FEEDBACK", "BUG"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={kind === value}
                  onClick={() => setKind(value)}
                  className={cn("h-9 cursor-pointer text-ui transition-colors", kind === value ? "bg-primary-light font-semibold text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}
                >
                  {t.tabs[value]}
                </button>
              ))}
            </div>

            <div className={field}>
              <label htmlFor={`${ids}-email`} className={label}>
                {t.email} <span className="font-normal text-muted-foreground">({t.optional})</span>
              </label>
              <Input id={`${ids}-email`} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={error === "email" || undefined} aria-describedby={`${ids}-email-hint`} />
              <p id={`${ids}-email-hint`} className={cn("text-meta", error === "email" ? "text-destructive" : "text-muted-foreground")}>
                {error === "email" ? t.errors.email : t.emailHint}
              </p>
            </div>

            <div className={field}>
              <label htmlFor={`${ids}-message`} className={label}>
                {isBug ? t.messageBug : t.messageFeedback}
              </label>
              <Textarea
                id={`${ids}-message`}
                required
                rows={4}
                maxLength={MESSAGE_MAX}
                value={fields.message}
                placeholder={isBug ? t.messageBugPlaceholder : t.messageFeedbackPlaceholder}
                onChange={(event) => setFields({ ...fields, message: event.target.value })}
                aria-invalid={error === "messageShort" || error === "messageLong" || undefined}
                aria-describedby={`${ids}-message-hint`}
                className="min-h-24"
              />
              <p id={`${ids}-message-hint`} className="flex justify-between gap-3 text-meta">
                <span className={error === "messageShort" || error === "messageLong" ? "text-destructive" : "text-muted-foreground"}>{error === "messageShort" || error === "messageLong" ? t.errors[error] : ""}</span>
                <span className="text-muted-foreground tabular-nums">{t.count(fields.message.length)}</span>
              </p>
            </div>

            {isBug && (
              <>
                <div className={field}>
                  <label htmlFor={`${ids}-steps`} className={label}>
                    {t.steps} <span className="font-normal text-muted-foreground">({t.optional})</span>
                  </label>
                  <Textarea id={`${ids}-steps`} rows={2} maxLength={1000} value={fields.steps} placeholder={t.stepsPlaceholder} onChange={(event) => setFields({ ...fields, steps: event.target.value })} />
                </div>
                <div className={field}>
                  <label htmlFor={`${ids}-expected`} className={label}>
                    {t.expected} <span className="font-normal text-muted-foreground">({t.optional})</span>
                  </label>
                  <Textarea id={`${ids}-expected`} rows={2} maxLength={2000} value={fields.expected} onChange={(event) => setFields({ ...fields, expected: event.target.value })} />
                </div>
              </>
            )}

            <div className={field}>
              <span className={label}>
                {t.screenshot} <span className="font-normal text-muted-foreground">({t.optional})</span>
              </span>
              {shot ? (
                <div className="flex items-start gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh dán từ máy người dùng (data URL), không qua next/image */}
                  <img src={shot} alt="" className="h-20 max-w-40 border border-border object-cover" />
                  <Button type="button" variant="outline" size="sm" onClick={() => setShot(null)}>
                    <X />
                    {t.screenshotRemove}
                  </Button>
                </div>
              ) : (
                <button type="button" onClick={() => fileInput.current?.click()} className="flex h-16 cursor-pointer items-center justify-center gap-2 border border-dashed border-border-strong text-ui text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground">
                  <ImagePlus className="size-4" aria-hidden="true" />
                  {t.screenshotPick}
                </button>
              )}
              <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => { void attach(event.target.files?.[0]); event.target.value = ""; }} />
              <p className={cn("text-meta", shotError ? "text-destructive" : "text-muted-foreground")}>{shotError ?? t.screenshotHint}</p>
            </div>

            <p className="text-meta text-muted-foreground">{t.contextNote}</p>
            {submitError && (
              <p role="alert" className="text-desc text-destructive">
                {submitError}
              </p>
            )}

            <div className="-mx-5 flex justify-end gap-2 border-t border-border px-5 pt-4">
              <Button type="button" variant="outline" onClick={closeFeedback}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={isSending}>
                {isSending && <Loader2 className="animate-spin motion-reduce:animate-none" />}
                {isSending ? t.sending : t.send}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// Vẽ lại ảnh qua canvas: bỏ EXIF (vị trí, máy chụp), thu cạnh dài về ≤ 2560px; WebP nếu trình duyệt hỗ trợ, không thì JPEG.
async function reencode(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
  const fallback = !blob || blob.type !== "image/webp" ? await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85)) : blob;
  if (!fallback) throw new Error("encode failed");
  return readAsDataUrl(fallback);
}
