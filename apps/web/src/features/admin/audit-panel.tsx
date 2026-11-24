"use client";

import { useEffect, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AuditEntry, type Page } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { adminStrings } from "./strings";

// Nhật ký thao tác quản trị: ai làm gì, với ai, lúc nào.
export function AuditPanel({ locale }: { locale: Locale }) {
  const text = adminStrings(locale);
  const [entries, setEntries] = useState<AuditEntry[]>([]);

  useEffect(() => {
    api<Page<AuditEntry>>("/admin/audit?page=0")
      .then((page) => setEntries(page.items))
      .catch(() => setEntries([]));
  }, []);

  const dateFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="overflow-x-auto rounded-2xl bg-card shadow-card ring-1 ring-black/3 dark:ring-white/10">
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
