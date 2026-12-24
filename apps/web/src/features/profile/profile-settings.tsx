"use client";

import { ExternalLink, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { profileStrings } from "./strings";
import type { ProfileSettings as Settings } from "./types";
import { normalizeUsername, usernameError } from "./username";

// Ở /me: chọn tên người dùng, bật "Công khai hồ sơ" (mặc định tắt) và "Ẩn tôi khỏi bảng xếp hạng" (mặc định tắt: có mặt
// trên bảng dưới bí danh ẩn danh). Lưu bằng nút, lỗi theo mã của API.
export function ProfileSettings({ locale }: { locale: Locale }) {
  const text = profileStrings(locale).settings;
  const { user, isLoading } = useCurrentUser();
  const [saved, setSaved] = useState<Settings | null>(null);
  const [username, setUsername] = useState("");
  const [isPublic, setPublic] = useState(false);
  const [isHidden, setHidden] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!user) return;
    let isCancelled = false;
    api<Settings>("/me/profile").then(
      (settings) => {
        if (isCancelled) return;
        setSaved(settings);
        setUsername(settings.username ?? "");
        setPublic(settings.isPublic);
        setHidden(settings.leaderboardHidden ?? false);
      },
      () => !isCancelled && setLoadFailed(true),
    );
    return () => {
      isCancelled = true;
    };
  }, [user, attempt]);

  if (!isLoading && !user) return null;
  if (loadFailed) {
    return (
      <section className="px-4 pb-6 sm:px-8">
        <div role="alert" className="mx-auto flex max-w-[44rem] flex-wrap items-center justify-between gap-3 border border-border bg-card p-5">
          <p className="text-ui text-muted-foreground">{text.loadFailed}</p>
          <Button variant="outline" size="sm" onClick={() => (setLoadFailed(false), setAttempt((value) => value + 1))}>
            {text.retry}
          </Button>
        </div>
      </section>
    );
  }
  // Khung chờ cùng chiều cao với form thật: trang /me không nhảy khi hồ sơ tải xong.
  if (isLoading || !saved) {
    return (
      <section className="px-4 pb-6 sm:px-8" aria-busy="true">
        <div className="mx-auto flex max-w-[44rem] flex-col gap-4 border border-border bg-card p-5">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-10 w-24" />
        </div>
      </section>
    );
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const name = normalizeUsername(username);
    const local = name ? usernameError(name) : isPublic ? "username_required" : null;
    if (local) {
      setMessage({ ok: false, text: text.errors[local] });
      return;
    }
    setSaving(true);
    try {
      const result = await api<Settings>("/me/profile", { method: "PUT", body: { username: name || undefined, isPublic, leaderboardHidden: isHidden } });
      setSaved(result);
      setUsername(result.username ?? "");
      setPublic(result.isPublic);
      setHidden(result.leaderboardHidden ?? false);
      setMessage({ ok: true, text: text.saved });
      toast.success(text.saved);
    } catch (cause) {
      setMessage({ ok: false, text: cause instanceof ApiError && cause.code && text.errors[cause.code] ? text.errors[cause.code] : cause instanceof Error ? cause.message : String(cause) });
    } finally {
      setSaving(false);
    }
  }

  const profileHref = saved.username ? localePath(locale, `/u/${saved.username}/`) : null;

  return (
    <section className="px-4 pb-6 sm:px-8">
      <form onSubmit={save} className="mx-auto flex max-w-[44rem] flex-col gap-4 border border-border bg-card p-5" aria-labelledby="profile-settings-title">
        <div>
          <h2 id="profile-settings-title" className="text-item text-foreground">
            {text.title}
          </h2>
          <p className="mt-1 text-desc text-muted-foreground">{text.lead}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-username">{text.username}</Label>
          <div className="flex items-center overflow-clip rounded-lg border border-input bg-card focus-within:border-ring">
            <span className="pl-3 text-ui text-muted-foreground select-none">/u/</span>
            <Input id="profile-username" value={username} onChange={(event) => setUsername(event.target.value)} maxLength={30} autoComplete="off" spellCheck={false} className="h-11 rounded-none border-0 bg-transparent pl-1 shadow-none focus-visible:ring-0 md:h-10 dark:bg-transparent" aria-describedby={message && !message.ok ? "profile-username-hint profile-settings-message" : "profile-username-hint"} aria-invalid={Boolean(message && !message.ok)} />
          </div>
          <p id="profile-username-hint" className="text-meta text-muted-foreground">
            {text.usernameHint}
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-3 text-ui text-foreground">
          <Checkbox checked={isPublic} onCheckedChange={(value) => setPublic(value === true)} aria-label={text.toggle} />
          {text.toggle}
        </label>
        <div className="flex flex-col gap-1">
          <label className="flex cursor-pointer items-center gap-3 text-ui text-foreground">
            <Checkbox checked={isHidden} onCheckedChange={(value) => setHidden(value === true)} aria-label={text.hide} aria-describedby="profile-hide-hint" />
            {text.hide}
          </label>
          <p id="profile-hide-hint" className="pl-7 text-meta text-muted-foreground">
            {text.hideHint}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={isSaving} aria-busy={isSaving}>
            {isSaving && <LoaderCircle className="animate-spin" />}
            {text.save}
          </Button>
          {saved.isPublic && profileHref && (
            <a href={profileHref} className="inline-flex items-center gap-1.5 text-ui font-semibold text-primary hover:underline">
              {text.view}
              <ExternalLink className="size-4" />
            </a>
          )}
        </div>
        {message && (
          <p id="profile-settings-message" role={message.ok ? "status" : "alert"} className={message.ok ? "text-ui text-success" : "text-ui text-destructive"}>
            {message.text}
          </p>
        )}
      </form>
    </section>
  );
}
