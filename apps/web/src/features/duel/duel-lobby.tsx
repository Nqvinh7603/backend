"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { OptionSelect } from "@/components/ui/option-select";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { groupTopicOptions } from "@/features/interview/groups";
import { localePath, type Locale } from "@/lib/i18n";
import { DUEL_LEVELS, duelLobbyPath, duelRoomPath, type DuelView } from "./model";
import { duelStrings, type DuelStrings } from "./strings";

type Topic = { id: string; title: string };
type Quick = { status: "WAITING" | "MATCHED" | "TIMEOUT"; code: string | null; waitedMillis: number };
type Stats = { played: number; wins: number; losses: number; draws: number };

const SELECT = "sm:w-60";

export function duelErrorText(t: DuelStrings, cause: unknown) {
  if (cause instanceof ApiError && cause.code && t.errors[cause.code]) return t.errors[cause.code];
  if (cause instanceof ApiError && cause.status === 429) return t.errors.rate_limited;
  return t.errors.generic;
}

// Sảnh Đấu nhanh (tab của Phỏng vấn): chọn chủ đề + cấp độ rồi tạo phòng (sang trang phòng, có link mời), hoặc "Tìm đối thủ"
// (hỏi API 2 giây một lần, tối đa 30 giây). Khách: mời đăng nhập. Chưa có cờ quizDuel: một dòng báo.
export function DuelLobby({ locale, topics }: { locale: Locale; topics: Topic[] }) {
  const t = duelStrings(locale);
  const router = useRouter();
  const { user, isLoading } = useCurrentUser();
  const enabled = user?.features?.quizDuel === true;
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState<number | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (enabled) api<Stats>("/duels/me/stats").then(setStats, () => undefined);
  }, [enabled]);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (isLoading) return <p className="mt-8 text-ui text-muted-foreground">{t.loading}</p>;
  if (!user) {
    return (
      <div className="mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-5">
        <p className="text-ui text-foreground">{t.signIn}</p>
        <Button asChild>
          <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(duelLobbyPath(locale))}`}>{t.signInAction}</Link>
        </Button>
      </div>
    );
  }
  if (!enabled) return <p className="mt-8 text-ui text-muted-foreground">{t.unavailable}</p>;

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const room = await api<DuelView>("/duels", { method: "POST", body: { topic: topic || null, level: level || null } });
      router.push(duelRoomPath(locale, room.code));
    } catch (cause) {
      setError(duelErrorText(t, cause));
      setBusy(false);
    }
  }

  async function poll() {
    try {
      const result = await api<Quick>("/duels/quick", { method: "POST", body: { level: level || null } });
      if (result.status === "MATCHED" && result.code) {
        setSearching(null);
        router.push(duelRoomPath(locale, result.code));
        return;
      }
      if (result.status === "TIMEOUT") {
        setSearching(null);
        setError(t.quickTimeout);
        return;
      }
      setSearching(Math.round(result.waitedMillis / 1000));
      timer.current = setTimeout(poll, 2000);
    } catch (cause) {
      setSearching(null);
      setError(duelErrorText(t, cause));
    }
  }

  function startQuick() {
    setError(null);
    setSearching(0);
    void poll();
  }

  function cancelQuick() {
    clearTimeout(timer.current);
    setSearching(null);
    void api<void>("/duels/quick", { method: "DELETE" }).catch(() => undefined);
  }

  return (
    <div className="mt-6 grid gap-6">
      <section className="grid gap-5 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="grid gap-1">
            <label htmlFor="duel-topic" className="text-meta text-muted-foreground">
              {t.topic}
            </label>
            <OptionSelect id="duel-topic" className={SELECT} value={topic} onValueChange={setTopic} disabled={searching !== null} options={[{ value: "", label: t.anyTopic }]} groups={groupTopicOptions(topics, locale)} />
          </div>
          <div className="grid gap-1">
            <label htmlFor="duel-level" className="text-meta text-muted-foreground">
              {t.level}
            </label>
            <OptionSelect id="duel-level" className={SELECT} value={level} onValueChange={setLevel} disabled={searching !== null} options={[{ value: "", label: t.anyLevel }, ...DUEL_LEVELS.map((key) => ({ value: key, label: t.levels[key] }))]} />
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button size="lg" onClick={create} disabled={busy || searching !== null}>
            {t.create}
          </Button>
          {searching === null ? (
            <Button size="lg" variant="outline" onClick={startQuick} disabled={busy}>
              {t.quick}
            </Button>
          ) : (
            <div className="flex items-center gap-3">
              <span className="text-ui tabular-nums text-foreground" aria-live="polite">
                {t.quickWaiting(searching)}
              </span>
              <Button variant="ghost" onClick={cancelQuick}>
                {t.quickCancel}
              </Button>
            </div>
          )}
        </div>
        {error && (
          <p role="alert" className="text-ui text-destructive">
            {error}
          </p>
        )}
      </section>
      <ul className="grid list-disc gap-1 pl-5 text-ui text-muted-foreground">
        {t.rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
      {stats && stats.played > 0 && <p className="text-ui tabular-nums text-foreground">{t.record(stats.wins, stats.losses, stats.draws)}</p>}
    </div>
  );
}
