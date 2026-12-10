"use client";

import { ChevronRight, FileCode2, Folder, Lock, RotateCcw } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import type { Diagnostic } from "@/features/coderun/api";
import type { JavaEditorHandle } from "@/features/coderun/java-editor";
import { cn } from "@/lib/utils";
import { buildTree, type TreeNode } from "./console-model";
import type { IncidentStrings } from "./strings";
import type { LabDiagnostic, LabFile } from "./types";
import "@/features/coderun/coderun.css";

// CodeMirror (~150 KB) chỉ tải khi mở tab Code, sau khi khung đã hiện.
const JavaEditor = dynamic(() => import("@/features/coderun/java-editor").then((module) => module.JavaEditor), {
  ssr: false,
  loading: () => <div className="h-full bg-card" aria-hidden="true" />,
});

type Props = {
  files: LabFile[];
  edits: Record<string, string>;
  selected: string;
  onSelect: (path: string) => void;
  onEdit: (path: string, content: string) => void;
  onReset: (path: string) => void;
  diagnostics: LabDiagnostic[];
  editorRef: Ref<JavaEditorHandle>;
  onVerify: () => void;
  isActive: boolean;
  t: IncidentStrings;
};

// Cây file trái (thư mục gập được, file khoá có ổ khoá) + editor của file đang chọn. File khoá mở chỉ đọc. Editor dựng lại
// theo file (key = path) để mỗi file có lịch sử undo riêng; nội dung đang sửa nằm ở lab-console (lưu localStorage).
export function CodeView({ files, edits, selected, onSelect, onEdit, onReset, diagnostics, editorRef, onVerify, isActive, t }: Props) {
  const tree = useMemo(() => buildTree(files), [files]);
  const file = files.find((f) => f.path === selected) ?? files[0];
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const fileDiagnostics: Diagnostic[] = diagnostics.filter((d) => d.path === file?.path && d.line > 0).map((d) => ({ line: d.line, severity: d.severity === "warning" ? "warning" : "error", message: d.message }));
  const errorsByFile = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of diagnostics) counts.set(d.path, (counts.get(d.path) ?? 0) + 1);
    return counts;
  }, [diagnostics]);
  if (!file) return null;
  const isEdited = edits[file.path] !== undefined && edits[file.path] !== file.content;
  const canEdit = file.editable && isActive;

  function toggle(path: string) {
    setClosed((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function renderNodes(nodes: TreeNode[], depth: number) {
    return nodes.map((node) => {
      const pad = { paddingLeft: 8 + depth * 14 };
      if (node.kind === "dir") {
        const isOpen = !closed.has(node.path);
        return (
          <li key={node.path}>
            <button type="button" onClick={() => toggle(node.path)} aria-expanded={isOpen} style={pad} className="flex h-8 w-full cursor-pointer items-center gap-1.5 pr-2 text-left text-meta text-muted-foreground hover:bg-item-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
              <ChevronRight className={cn("size-3.5 shrink-0 transition-transform motion-reduce:transition-none", isOpen && "rotate-90")} aria-hidden="true" />
              <Folder className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate font-mono">{node.name}</span>
            </button>
            {isOpen && <ul>{renderNodes(node.children, depth + 1)}</ul>}
          </li>
        );
      }
      const isCurrent = node.path === file.path;
      const errors = errorsByFile.get(node.path) ?? 0;
      const edited = edits[node.path] !== undefined && edits[node.path] !== node.file.content;
      return (
        <li key={node.path}>
          <button
            type="button"
            onClick={() => onSelect(node.path)}
            aria-current={isCurrent ? "true" : undefined}
            style={pad}
            title={node.path}
            className={cn(
              "flex h-8 w-full cursor-pointer items-center gap-1.5 pr-2 text-left text-meta transition-colors hover:bg-item-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
              isCurrent ? "bg-primary-light font-medium text-foreground shadow-[inset_2px_0_0_var(--primary)]" : "text-nav-foreground",
            )}
          >
            <span className="size-3.5 shrink-0" aria-hidden="true" />
            {node.file.editable ? <FileCode2 className="size-3.5 shrink-0 text-primary" aria-hidden="true" /> : <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label={t.readOnly} />}
            <span className="min-w-0 truncate font-mono">{node.name}</span>
            {edited && <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label={t.edited} />}
            {errors > 0 && <span className="ml-auto shrink-0 font-mono text-destructive tabular-nums">{errors}</span>}
          </button>
        </li>
      );
    });
  }

  return (
    <div className="flex flex-col border border-border bg-card md:h-[min(72dvh,720px)] md:flex-row">
      <nav aria-label={t.files} className="hidden w-60 shrink-0 overflow-y-auto border-r border-border py-1 md:block xl:w-64">
        <ul>{renderNodes(tree, 0)}</ul>
      </nav>
      {/* Điện thoại: chọn file bằng một ô chọn thay cho cây. */}
      <label className="block border-b border-border p-2 md:hidden">
        <span className="sr-only">{t.files}</span>
        <select value={file.path} onChange={(event) => onSelect(event.target.value)} className="h-10 w-full cursor-pointer border border-border-strong bg-background px-2 font-mono text-meta text-foreground">
          {files.map((f) => (
            <option key={f.path} value={f.path}>
              {f.path.split("/").pop()}
              {f.editable ? "" : ` (${t.readOnly.toLowerCase()})`}
            </option>
          ))}
        </select>
      </label>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-1.5">
          <span className="min-w-0 truncate font-mono text-meta text-foreground" title={file.path}>
            {file.path}
          </span>
          <span className={cn("inline-flex shrink-0 items-center gap-1 text-meta", file.editable ? "text-primary" : "text-muted-foreground")}>
            {!file.editable && <Lock className="size-3" aria-hidden="true" />}
            {file.editable ? t.editable : t.readOnly}
          </span>
          {fileDiagnostics.length > 0 && <span className="shrink-0 text-meta font-medium text-destructive">{t.diagnosticsIn(fileDiagnostics.length)}</span>}
          {canEdit && isEdited && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto h-8"
              onClick={() => {
                if (window.confirm(t.resetConfirm)) onReset(file.path);
              }}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              {t.resetFile}
            </Button>
          )}
        </div>
        <div className="h-[60dvh] min-h-0 flex-1 md:h-auto">
          <JavaEditor
            key={`${file.path}:${canEdit}`}
            ref={editorRef}
            initialValue={edits[file.path] ?? file.content}
            onChange={(value) => canEdit && onEdit(file.path, value)}
            onRun={onVerify}
            diagnostics={fileDiagnostics}
            label={t.editorLabel(file.path.split("/").pop() ?? file.path)}
            readOnly={!canEdit}
            fill
          />
        </div>
      </div>
    </div>
  );
}
