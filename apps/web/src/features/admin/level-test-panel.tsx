"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/features/api/client";
import { formatDuration, levelLabel, toLevel, type BoardRow } from "@/features/level-test/scoring";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LoadError } from "./list-states";
import { has, type Actor } from "./rbac";
import { useResource } from "./use-resource";

// Kiểm tra trình độ trong quản trị (09/12/2026): ba khối trên một trang con của Tổng quan.
//   Bài làm: mới nhất trước, lọc "chỉ bài bị gắn cờ", kèm tín hiệu (rời phòng, thoát toàn màn hình, dán, chèn lớn nhất)
//            để xem tay; tải thêm bằng con trỏ id (keyset).
//   Bảng tuần này: như thành viên thấy (bài Pro đã xác thực), để soi trước giờ trao giải sáng thứ Hai.
//   Giải: top 3 các tuần, ai được, thu hồi (cần quyền members.approve; thu hồi cả tháng Pro, có ghi audit).
type Signals = { focusLosses: number; fullscreenExits: number; pasteAttempts: number; maxInsert: number };
type AdminRow = { id: number; publicId: string; userId: number; email: string; tier: string; status: string; score: number | null; level: string | null; verified: boolean; flags: string[]; signals: Signals; startedAt: string; finishedAt: string | null; seconds: number | null };
type AttemptsPage = { items: AdminRow[]; next: number | null };
type Prize = { id: number; weekStart: string; rank: number; publicId: string; userId: number; email: string; name: string | null; score: number; entitlementId: number | null; grantedAt: string; revokedAt: string | null; revokeReason: string | null };
type BoardResponse = { weekStart: string; weekEnd: string; rows: BoardRow[] };

const TEXT = {
  vi: {
    attempts: "Bài làm",
    flaggedOnly: "Chỉ bài bị gắn cờ",
    all: "Tất cả",
    more: "Xem thêm",
    member: "Thành viên",
    tier: "Gói",
    result: "Kết quả",
    flags: "Cờ",
    signals: "Tín hiệu",
    started: "Bắt đầu",
    none: "Chưa có bài nào.",
    verified: "đã xác thực",
    open: "đang làm",
    signalText: (s: Signals) => `rời ${s.focusLosses} · thoát FS ${s.fullscreenExits} · dán ${s.pasteAttempts} · chèn ${s.maxInsert}`,
    flagNames: { too_fast: "quá nhanh", focus: "rời phòng", large_insert: "chèn lớn", similar: "giống bài khác" } as Record<string, string>,
    board: "Bảng tuần này",
    boardEmpty: "Chưa có bài Pro đã xác thực tuần này.",
    prizes: "Giải top 3",
    prizesEmpty: "Chưa trao giải nào.",
    week: "Tuần",
    rank: "Hạng",
    score: "Điểm",
    time: "Thời gian",
    revoke: "Thu hồi",
    revoked: "Đã thu hồi",
    reasonPrompt: "Lý do thu hồi (ghi vào audit):",
  },
  en: {
    attempts: "Attempts",
    flaggedOnly: "Flagged only",
    all: "All",
    more: "Load more",
    member: "Member",
    tier: "Plan",
    result: "Result",
    flags: "Flags",
    signals: "Signals",
    started: "Started",
    none: "No attempts yet.",
    verified: "verified",
    open: "in progress",
    signalText: (s: Signals) => `left ${s.focusLosses} · FS exits ${s.fullscreenExits} · pastes ${s.pasteAttempts} · insert ${s.maxInsert}`,
    flagNames: { too_fast: "too fast", focus: "left the room", large_insert: "large insert", similar: "similar code" } as Record<string, string>,
    board: "This week's board",
    boardEmpty: "No verified Pro attempt this week yet.",
    prizes: "Top-3 prizes",
    prizesEmpty: "No prize given yet.",
    week: "Week",
    rank: "Rank",
    score: "Score",
    time: "Time",
    revoke: "Revoke",
    revoked: "Revoked",
    reasonPrompt: "Why revoke (kept in the audit log):",
  },
};

export function LevelTestPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  return (
    <div className="flex flex-col gap-10">
      <AttemptsBlock locale={locale} />
      <BoardBlock locale={locale} />
      <PrizesBlock locale={locale} canRevoke={has(actor, "members.approve")} />
    </div>
  );
}

function AttemptsBlock({ locale }: { locale: Locale }) {
  const text = TEXT[locale];
  const [flagged, setFlagged] = useState(true);
  const first = useResource<AttemptsPage>(`/admin/level-test/attempts?flagged=${flagged}`);
  const [extra, setExtra] = useState<AdminRow[]>([]);
  const [next, setNext] = useState<number | null | undefined>(undefined);
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const rows = [...(first.data?.items ?? []), ...extra];
  const cursor = next === undefined ? first.data?.next : next;
  const switchTo = (value: boolean) => {
    setFlagged(value);
    setExtra([]);
    setNext(undefined);
  };
  const loadMore = async () => {
    if (!cursor) return;
    const page = await api<AttemptsPage>(`/admin/level-test/attempts?flagged=${flagged}&before=${cursor}`);
    setExtra((value) => [...value, ...page.items]);
    setNext(page.next);
  };
  if (first.error && !first.data) return <LoadError locale={locale} message={first.error} onRetry={first.reload} />;
  return (
    <section aria-labelledby="lt-admin-attempts">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 id="lt-admin-attempts" className="text-subhead text-foreground">
          {text.attempts}
        </h2>
        <div className="ml-auto inline-flex border border-border">
          {[true, false].map((value) => (
            <button key={String(value)} type="button" onClick={() => switchTo(value)} className={cn("px-3 py-1.5 text-meta font-semibold", flagged === value ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground")}>
              {value ? text.flaggedOnly : text.all}
            </button>
          ))}
        </div>
      </div>
      <div className="border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{text.member}</TableHead>
              <TableHead>{text.tier}</TableHead>
              <TableHead>{text.result}</TableHead>
              <TableHead>{text.flags}</TableHead>
              <TableHead className="max-lg:hidden">{text.signals}</TableHead>
              <TableHead className="text-right">{text.started}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                  {first.data ? text.none : "…"}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const level = row.level ? toLevel(row.level) : null;
                return (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-[16rem] truncate">{row.email}</TableCell>
                    <TableCell className="uppercase">{row.tier}</TableCell>
                    <TableCell className="tabular-nums">
                      {row.status === "done" ? `${level ? levelLabel(level) : ""} · ${row.score}/100${row.verified ? ` · ${text.verified}` : ""}` : text.open}
                      {row.seconds !== null && <span className="text-muted-foreground"> · {formatDuration(row.seconds)}</span>}
                    </TableCell>
                    <TableCell>{row.flags.length ? <span className="text-destructive">{row.flags.map((flag) => text.flagNames[flag] ?? flag).join(", ")}</span> : "–"}</TableCell>
                    <TableCell className="text-meta tabular-nums text-muted-foreground max-lg:hidden">{text.signalText(row.signals)}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">{time.format(new Date(row.startedAt))}</TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      {cursor && (
        <Button variant="outline" size="sm" className="mt-3" onClick={() => void loadMore()}>
          {text.more}
        </Button>
      )}
    </section>
  );
}

function BoardBlock({ locale }: { locale: Locale }) {
  const text = TEXT[locale];
  const board = useResource<BoardResponse>("/admin/level-test/board");
  if (board.error && !board.data) return <LoadError locale={locale} message={board.error} onRetry={board.reload} />;
  const rows = board.data?.rows ?? [];
  return (
    <section aria-labelledby="lt-admin-board">
      <h2 id="lt-admin-board" className="mb-3 text-subhead text-foreground">
        {text.board}
      </h2>
      <div className="border border-border bg-card">
        {rows.length === 0 ? (
          <p className="p-5 text-ui text-muted-foreground">{board.data ? text.boardEmpty : "…"}</p>
        ) : (
          <ol className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.publicId} className="flex items-center gap-4 px-5 py-2.5 text-ui">
                <span className="w-8 font-bold tabular-nums text-primary">{row.rank}</span>
                <span className="min-w-0 flex-1 truncate text-foreground">{row.name ?? row.alias}</span>
                <span className="tabular-nums text-foreground">{row.score}</span>
                <span className="w-16 text-right tabular-nums text-muted-foreground">{formatDuration(row.seconds)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function PrizesBlock({ locale, canRevoke }: { locale: Locale; canRevoke: boolean }) {
  const text = TEXT[locale];
  const prizes = useResource<Prize[]>("/admin/level-test/prizes");
  const [busy, setBusy] = useState<number | null>(null);
  const date = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric" });
  const revoke = async (prize: Prize) => {
    const reason = window.prompt(text.reasonPrompt);
    if (reason === null) return;
    setBusy(prize.id);
    try {
      await api(`/admin/level-test/prizes/${prize.id}/revoke`, { method: "POST", body: { reason } });
      prizes.reload();
    } finally {
      setBusy(null);
    }
  };
  if (prizes.error && !prizes.data) return <LoadError locale={locale} message={prizes.error} onRetry={prizes.reload} />;
  const rows = prizes.data ?? [];
  return (
    <section aria-labelledby="lt-admin-prizes">
      <h2 id="lt-admin-prizes" className="mb-3 text-subhead text-foreground">
        {text.prizes}
      </h2>
      <div className="border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{text.week}</TableHead>
              <TableHead>{text.rank}</TableHead>
              <TableHead>{text.member}</TableHead>
              <TableHead className="text-right">{text.score}</TableHead>
              <TableHead className="text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                  {prizes.data ? text.prizesEmpty : "…"}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((prize) => (
                <TableRow key={prize.id}>
                  <TableCell className="tabular-nums">{date.format(new Date(prize.weekStart))}</TableCell>
                  <TableCell className="font-semibold tabular-nums">#{prize.rank}</TableCell>
                  <TableCell className="max-w-[16rem] truncate">{prize.name ? `${prize.name} · ${prize.email}` : prize.email}</TableCell>
                  <TableCell className="text-right tabular-nums">{prize.score}</TableCell>
                  <TableCell className="text-right">
                    {prize.revokedAt ? (
                      <span className="text-meta text-muted-foreground" title={prize.revokeReason ?? undefined}>
                        {text.revoked}
                      </span>
                    ) : canRevoke ? (
                      <Button size="sm" variant="outline" disabled={busy === prize.id} onClick={() => void revoke(prize)}>
                        {text.revoke}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
