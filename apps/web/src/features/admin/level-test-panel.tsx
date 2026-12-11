"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/features/api/client";
import { formatDuration, type BoardRow } from "@/features/level-test/scoring";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { LoadError } from "./list-states";
import { has, type Actor } from "./rbac";
import { useResource } from "./use-resource";

// Kiểm tra trình độ trong quản trị, hai tab cuối (09/12/2026; 11/12/2026 tách thành tab của mục riêng):
//   Bảng xếp hạng: bảng tuần này như thành viên thấy (bài Pro đã xác thực), để soi trước giờ trao giải sáng thứ Hai.
//   Giải thưởng: top 3 các tuần, ai được, thu hồi (cần quyền members.approve; thu hồi cả tháng Pro, có ghi audit).
// Tổng quan và Bài làm ở level-test-overview.tsx, level-test-attempts.tsx.
type Prize = { id: number; weekStart: string; rank: number; publicId: string; userId: number; email: string; name: string | null; score: number; entitlementId: number | null; grantedAt: string; revokedAt: string | null; revokeReason: string | null };
type BoardResponse = { weekStart: string; weekEnd: string; rows: BoardRow[] };

const TEXT = {
  vi: {
    member: "Thành viên",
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
    member: "Member",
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

export function LevelTestBoardPanel({ locale }: { locale: Locale }) {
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

export function LevelTestPrizesPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const canRevoke = has(actor, "members.approve");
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
