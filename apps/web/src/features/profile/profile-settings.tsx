"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { profileStrings } from "./strings";
import type { ProfileSettings as Settings } from "./types";
import { normalizeUsername, usernameError } from "./username";

// Ở /me: chọn tên người dùng và bật "Công khai hồ sơ" (mặc định tắt). Lưu bằng nút, lỗi theo mã của API.
export function ProfileSettings({ locale }: { locale: Locale }) {
  const text = profileStrings(locale).settings;
  const { user, isLoading } = useCurrentUser();
  const [saved, setSaved] = useState<Settings | null>(null);
  const [username, setUsername] = useState("");
  const [isPublic, setPublic] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isSaving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    let isCancelled = false;
    api<Settings>("/me/profile").then(
      (settings) => {
        if (isCancelled) return;
        setSaved(settings);
        setUsername(settings.username ?? "");
        setPublic(settings.isPublic);
      },
      () => undefined,
    );
    return () => {
      isCancelled = true;
    };
  }, [user]);

  if (isLoading || !user || !saved) return null;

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
      const result = await api<Settings>("/me/profile", { method: "PUT", body: { username: name || undefined, isPublic } });
      setSaved(result);
      setUsername(result.username ?? "");
      setPublic(result.isPublic);
      setMessage({ ok: true, text: text.saved });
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
          <div className="flex items-center border border-input bg-background focus-within:border-ring">
            <span className="pl-3 text-ui text-muted-foreground select-none">/u/</span>
            <Input id="profile-username" value={username} onChange={(event) => setUsername(event.target.value)} maxLength={30} autoComplete="off" spellCheck={false} className="h-11 border-0 pl-1 shadow-none focus-visible:ring-0 md:h-10" aria-describedby="profile-username-hint" />
          </div>
          <p id="profile-username-hint" className="text-meta text-muted-foreground">
            {text.usernameHint}
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-3 text-ui text-foreground">
          <Checkbox checked={isPublic} onCheckedChange={(value) => setPublic(value === true)} aria-label={text.toggle} />
          {text.toggle}
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={isSaving}>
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
          <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-success" : "text-sm text-destructive"}>
            {message.text}
          </p>
        )}
      </form>
    </section>
  );
}
