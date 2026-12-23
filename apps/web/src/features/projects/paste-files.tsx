"use client";

import { FileCode2, LockKeyhole, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { detectFile, FILE_NAMES, mergeResults, type FileResult } from "./detect";

// Cửa sổ code có tab file (dùng chung cho "Thêm dự án" và bản thử /projects/try/): dán pom.xml, build.gradle(.kts),
// docker-compose.yml, package.json, README; nhận ra stack ngay trong trình duyệt (detect.ts), file không đi đâu cả.

export type PastedFile = { key: number; name?: string; text: string };
type SampleFile = { name: string; text: string };

const MAX_FILES = 5;
let nextKey = 1;

const asFiles = (files: SampleFile[]): PastedFile[] => files.map((file) => ({ key: nextKey++, name: file.name, text: file.text }));

export function usePastedFiles(initial?: SampleFile[]) {
  const [files, setFiles] = useState<PastedFile[]>(() => (initial ? asFiles(initial) : [{ key: nextKey++, text: "" }]));
  const [active, setActive] = useState(0);
  const results = useMemo(() => files.map((file) => (file.text.trim() ? detectFile(file.text, file.name) : null)), [files]);
  const detected = useMemo(() => mergeResults(results.filter((result): result is FileResult => result !== null)), [results]);
  const index = Math.min(active, files.length - 1);
  const current = files[index];

  return {
    files,
    active: index,
    results,
    detected,
    detectedName: results.find((result) => result?.name)?.name ?? "",
    setActive,
    setText: (text: string) => setFiles((all) => all.map((file) => (file.key === current.key ? { ...file, text, name: undefined } : file))),
    addFile: () => {
      setFiles((all) => [...all, { key: nextKey++, text: "" }]);
      setActive(files.length);
    },
    removeFile: (at: number) => {
      setFiles((all) => all.filter((_, other) => other !== at));
      setActive((value) => Math.max(0, value >= at ? value - 1 : value));
    },
    load: (sample: SampleFile[]) => {
      setFiles(asFiles(sample));
      setActive(0);
    },
  };
}

export type PastedFiles = ReturnType<typeof usePastedFiles>;
export type PasteLabels = { fileTab: (n: number) => string; addFile: string; removeFile: string; unknownKind: string; autoDetect: string; pastePlaceholder: string; tabsLabel: string; privacy: string };

export function PasteWindow({ state, t, height = "h-[340px]" }: { state: PastedFiles; t: PasteLabels; height?: string }) {
  const { files, active, results } = state;
  const current = files[active];
  const currentKind = current.text.trim() ? results[active]?.kind : undefined;
  const tabLabel = (file: PastedFile, index: number) => {
    const result = results[index];
    return result ? (file.name ?? FILE_NAMES[result.kind]) : t.fileTab(index + 1);
  };

  return (
    <div className="grid min-w-0 gap-3">
      <div className="scrollbar-clean flex gap-1 overflow-x-auto" role="tablist" aria-label={t.tabsLabel}>
        {files.map((file, index) => (
          <span key={file.key} className={cn("inline-flex h-8 shrink-0 items-center border text-tag", index === active ? "border-foreground bg-card text-foreground" : "border-border text-muted-foreground")}>
            <button type="button" role="tab" aria-selected={index === active} onClick={() => state.setActive(index)} className="inline-flex h-full items-center gap-1.5 px-2.5">
              <FileCode2 className="size-3.5" aria-hidden="true" />
              {tabLabel(file, index)}
            </button>
            {files.length > 1 && (
              <button type="button" onClick={() => state.removeFile(index)} aria-label={t.removeFile} className="grid h-full w-6 place-items-center hover:text-foreground">
                <X className="size-3" aria-hidden="true" />
              </button>
            )}
          </span>
        ))}
        {files.length < MAX_FILES && (
          <button type="button" onClick={state.addFile} aria-label={t.addFile} title={t.addFile} className="inline-flex h-8 shrink-0 items-center gap-1.5 border border-dashed border-border-strong px-2.5 text-tag text-muted-foreground hover:bg-item-hover hover:text-foreground">
            <Plus className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="flex min-w-0 flex-col overflow-clip rounded-2xl border border-border bg-card">
        <div className="flex h-9 items-center gap-3 border-b border-border px-3">
          <span className="flex gap-1.5" aria-hidden="true">
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="size-2 rounded-full bg-border-strong" />
            ))}
          </span>
          <span className="font-mono text-meta font-medium text-muted-foreground">{currentKind ? (current.name ?? FILE_NAMES[currentKind]).toUpperCase() : t.unknownKind}</span>
          <span className="ml-auto text-meta text-muted-foreground">{t.autoDetect}</span>
        </div>
        <textarea
          key={current.key}
          value={current.text}
          onChange={(event) => state.setText(event.target.value)}
          spellCheck={false}
          wrap={current.text ? "off" : "soft"}
          aria-label={t.pastePlaceholder}
          placeholder={t.pastePlaceholder}
          className={cn("w-full resize-y border-0 bg-card p-3 font-mono text-base leading-5 text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 md:text-meta", height)}
        />
      </div>
      <p className="flex items-start gap-2 text-meta text-muted-foreground">
        <LockKeyhole className="mt-px size-3.5 shrink-0" aria-hidden="true" />
        <span>{t.privacy}</span>
      </p>
    </div>
  );
}
