"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { boardsApi } from "./api";
import { errorText } from "./bits";
import type { BoardStrings } from "./strings";
import type { BoardSummary, ImportFile } from "./types";
import { LIMITS } from "./types";

const MAX_BYTES = 1024 * 1024;

// Đọc tệp JSON người dùng dán / chọn. Chỉ kiểm hình dạng tối thiểu; API kiểm từng trường và giới hạn trước khi ghi.
export function parseImport(text: string): ImportFile | null {
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== "object" || !Array.isArray((value as ImportFile).lists)) return null;
    return value as ImportFile;
  } catch {
    return null;
  }
}

// "Nhập từ JSON": vào một bảng mới (trang Bảng của tôi) hoặc nối vào bảng đang mở (menu bảng).
export function ImportDialog({ open, onOpenChange, intoBoardId, onImported, t }: { open: boolean; onOpenChange: (open: boolean) => void; intoBoardId?: number; onImported: (board: BoardSummary) => void; t: BoardStrings }) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (new Blob([text]).size > MAX_BYTES) return setError(t.errors.tooLarge);
    const file = parseImport(text);
    if (!file) return setError(t.badJson);
    setBusy(true);
    setError(null);
    try {
      const board = await boardsApi.importFile(intoBoardId ? { lists: file.lists, boardId: intoBoardId } : { ...file, title: title.trim() || file.title || "Import" });
      toast.success(t.imported);
      setText("");
      onImported(board);
      onOpenChange(false);
    } catch (failure) {
      setError(errorText(failure, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>{intoBoardId ? t.importInto : t.importJson}</DialogTitle>
        <DialogDescription className="text-meta break-words text-muted-foreground">{t.importLead}</DialogDescription>
        {!intoBoardId && (
          <label className="grid gap-1 text-label text-muted-foreground">
            {t.importTitle}
            <Input value={title} maxLength={LIMITS.title} onChange={(event) => setTitle(event.target.value)} />
          </label>
        )}
        <textarea value={text} rows={8} aria-label="JSON" spellCheck={false} className="w-full resize-y border border-input bg-background px-3 py-2 font-mono text-meta text-foreground" onChange={(event) => setText(event.target.value)} placeholder='{"lists":[{"title":"Todo","cards":[{"title":"…"}]}]}' />
        <label className="text-ui">
          <span className="sr-only">{t.chooseFile}</span>
          <input
            type="file"
            accept="application/json,.json"
            className="text-ui file:mr-3 file:rounded-lg file:border file:border-border-strong file:bg-card file:px-3 file:py-1.5 file:text-ui"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              if (file.size > MAX_BYTES) return setError(t.errors.tooLarge);
              setText(await file.text());
            }}
          />
        </label>
        {error && (
          <p role="alert" className="text-ui text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t.cancel}
          </Button>
          <Button type="button" disabled={busy || !text.trim()} onClick={submit}>
            {busy ? t.importing : t.import}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
