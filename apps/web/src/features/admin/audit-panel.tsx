"use client";

import { useEffect, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AuditEntry } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { adminStrings } from "./strings";
import { FETCH_ALL_SIZE } from "./table-state";

type AuditPage = { items: AuditEntry[]; nextBefore?: number | null };
// Trần một lần gọi của API (AuditService.MAX_LIMIT).
const AUDIT_BATCH = 100;

// Mở là thấy hết: đi theo nextBefore (keyset) tới hết hoặc FETCH_ALL_SIZE dòng gần nhất.
async function fetchAudit() {
  const entries: AuditEntry[] = [];
  let before: number | null | undefined = null;
  do {
    const page: AuditPage = await api<AuditPage>(`/admin/audit?limit=${AUDIT_BATCH}${before ? `&before=${before}` : ""}`);
    entries.push(...page.items);
    before = page.items.length ? page.nextBefore : null;
  } while (before && entries.length < FETCH_ALL_SIZE);
  return entries;
}

// Nhật ký thao tác quản trị: ai làm gì, với ai, lúc nào.
export function AuditPanel({ locale }: { locale: Locale }) {
  const text = adminStrings(locale);
  const [entries, setEntries] = useState<AuditEntry[]>([]);

  useEffect(() => {
    fetchAudit().then(setEntries, () => setEntries([]));
  }, []);

  const dateFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="overflow-x-auto border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">{text.audit.at}</TableHead>
            <TableHead>{text.audit.actor}</TableHead>
            <TableHead>{text.audit.action}</TableHead>
            <TableHead className="pr-5">{text.audit.target}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="py-10 text-center text-sm text-muted-foreground">
                {text.audit.empty}
              </TableCell>
            </TableRow>
          )}
          {entries.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell className="pl-5 text-sm text-muted-foreground tabular-nums">{dateFormat.format(new Date(entry.at))}</TableCell>
              <TableCell className="text-sm">{entry.actorEmail ?? (entry.actorId ? entry.actorId.slice(0, 8) : "—")}</TableCell>
              <TableCell className="font-mono text-xs">{entry.action}</TableCell>
              <TableCell className="pr-5 text-sm text-muted-foreground">{entry.target ?? ""}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
