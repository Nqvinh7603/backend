"use client";

import { ArrowRight, ChevronRight, FileCode2, LockKeyhole, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { errorText, projectsApi } from "./api";
import { detectFile, FILE_NAMES, mergeResults, type FileResult } from "./detect";
import { emptyData, LIMITS, type DossierList, type StackItem } from "./document";
import { ProBanner, StackGroups } from "./parts";
import { loadQuestionMap, matchedKeys, type QuestionMap } from "./questions";
import { MINIWALLET_SAMPLE, projectStrings } from "./strings";
import { techRank } from "./techs";

type PastedFile = { key: number; name?: string; text: string };

const MAX_FILES = 5;
let nextKey = 1;

// /me/projects/new/ (phương án A): hai khung. Trái là cửa sổ code có tab file (pom.xml, build.gradle(.kts),
// docker-compose.yml, package.json, README); phải là stack nhận ra theo nhóm, sửa được, rồi tên + "Tạo hồ sơ".
// File chỉ đọc trong trình duyệt (detect.ts) rồi bỏ: chỉ mã công nghệ được gửi lên API.
export function NewProject({ locale }: { locale: Locale }) {
  const t = projectStrings(locale);
  const router = useRouter();
  const params = useSearchParams();
  const [files, setFiles] = useState<PastedFile[]>(() =>
    params.get("sample") === "miniwallet" ? MINIWALLET_SAMPLE.files.map((file) => ({ key: nextKey++, name: file.name, text: file.text })) : [{ key: nextKey++, text: "" }],
  );
  const [active, setActive] = useState(0);
  const [added, setAdded] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [typedName, setTypedName] = useState<string | null>(null);
  const [list, setList] = useState<DossierList | null>(null);
  const [map, setMap] = useState<QuestionMap | null>(null);
  const [isCreating, setCreating] = useState(false);

  useEffect(() => {
    projectsApi.list().then(setList, () => undefined);
    loadQuestionMap().then(setMap, () => undefined);
  }, []);

  const results = useMemo(() => files.map((file) => (file.text.trim() ? detectFile(file.text, file.name) : null)), [files]);
  const detected = useMemo(() => mergeResults(results.filter((result): result is FileResult => result !== null)), [results]);
  const sources = useMemo(() => Object.fromEntries(detected.map((tech) => [tech.id, tech.sources])), [detected]);
  const stack: StackItem[] = useMemo(() => {
    const items: StackItem[] = detected.filter((tech) => !removed.includes(tech.id)).map((tech) => (tech.version ? { id: tech.id, ver: tech.version } : { id: tech.id }));
    for (const id of added) if (!removed.includes(id) && !items.some((item) => item.id === id)) items.push({ id });
    return items.sort((a, b) => techRank(a.id) - techRank(b.id)).slice(0, LIMITS.stack);
  }, [detected, added, removed]);

  const detectedName = results.find((result) => result?.name)?.name ?? (params.get("sample") === "miniwallet" ? MINIWALLET_SAMPLE.name : "");
  const name = typedName ?? detectedName;
  const isFull = Boolean(list && list.items.length >= list.limit);
  const matched = map && stack.length > 0 ? matchedKeys(map, stack.map((item) => item.id)).size : 0;
  const canCreate = !isFull && stack.length > 0 && name.trim().length > 0 && !isCreating;
  const current = files[Math.min(active, files.length - 1)];
  const currentKind = current.text.trim() ? results[Math.min(active, files.length - 1)]?.kind : undefined;

  const setText = (text: string) => setFiles((all) => all.map((file) => (file.key === current.key ? { ...file, text, name: undefined } : file)));
  const addFile = () => {
    setFiles((all) => [...all, { key: nextKey++, text: "" }]);
    setActive(files.length);
  };
  const removeFile = (index: number) => {
    setFiles((all) => all.filter((_, other) => other !== index));
    setActive((value) => Math.max(0, value >= index ? value - 1 : value));
  };
  const loadSample = () => {
    setFiles(MINIWALLET_SAMPLE.files.map((file) => ({ key: nextKey++, name: file.name, text: file.text })));
    setActive(0);
    setRemoved([]);
  };

  const create = async () => {
    if (!canCreate) return;
    setCreating(true);
    try {
      const dossier = await projectsApi.create(name.trim().slice(0, LIMITS.title), emptyData(stack), 0);
      router.push(localePath(locale, `/me/projects/${dossier.id}/`));
    } catch (error) {
      toast.error(errorText(error, t));
      setCreating(false);
    }
  };

  const tabLabel = (file: PastedFile, index: number) => {
    const result = results[index];
    return result ? (file.name ?? FILE_NAMES[result.kind]) : t.fileTab(index + 1);
  };

  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <nav className="flex min-w-0 items-center gap-1.5 text-ui text-muted-foreground" aria-label="Breadcrumb">
          <Link href={localePath(locale, "/me/projects/")} className="inline-flex min-h-6 items-center hover:text-foreground">
            {t.crumb}
          </Link>
          <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate text-foreground">{t.newTitle}</span>
        </nav>
        <h1 className="text-title-sm text-foreground sm:text-title">{t.newTitle}</h1>
        <p className="text-lead text-muted-foreground">{t.newLead}</p>
      </div>

      {isFull && list && (
        <ProBanner
          title={list.pro ? t.proLimitTitle : t.newLimitTitle(list.items[0]?.title ?? "")}
          lead={list.pro ? t.proLimitLead : t.newLimitLead}
          locale={locale}
          t={t}
          hasAction={!list.pro}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        <div className="grid min-w-0 gap-3">
          <div className="scrollbar-clean flex gap-1 overflow-x-auto" role="tablist" aria-label={t.stackFound}>
            {files.map((file, index) => (
              <span key={file.key} className={cn("inline-flex h-8 shrink-0 items-center border text-tag", index === active ? "border-foreground bg-card text-foreground" : "border-border text-muted-foreground")}>
                <button type="button" role="tab" aria-selected={index === active} onClick={() => setActive(index)} className="inline-flex h-full items-center gap-1.5 px-2.5">
                  <FileCode2 className="size-3.5" aria-hidden="true" />
                  {tabLabel(file, index)}
                </button>
                {files.length > 1 && (
                  <button type="button" onClick={() => removeFile(index)} aria-label={t.removeFile} className="grid h-full w-6 place-items-center hover:text-foreground">
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
              </span>
            ))}
            {files.length < MAX_FILES && (
              <button type="button" onClick={addFile} aria-label={t.addFile} title={t.addFile} className="inline-flex h-8 shrink-0 items-center gap-1.5 border border-dashed border-border-strong px-2.5 text-tag text-muted-foreground hover:bg-item-hover hover:text-foreground">
                <Plus className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex min-w-0 flex-col border border-border bg-card">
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
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              wrap={current.text ? "off" : "soft"}
              aria-label={t.pastePlaceholder}
              placeholder={t.pastePlaceholder}
              className="h-[340px] w-full resize-y border-0 bg-card p-3 font-mono text-base leading-5 text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 md:text-meta"
            />
          </div>
          <p className="flex items-start gap-2 text-meta text-muted-foreground">
            <LockKeyhole className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            <span>{t.privacy}</span>
          </p>
        </div>

        <div className="grid min-w-0 gap-5 border border-border bg-card p-5 lg:sticky lg:top-20">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-subhead text-foreground">{stack.length ? t.techsFound(stack.length) : t.stackFound}</h2>
            {stack.length > 0 && <span className="text-meta text-muted-foreground tabular-nums">{t.questionsMatched(matched)}</span>}
          </div>
          {stack.length === 0 ? (
            <div className="flex flex-col items-center gap-2 border border-dashed border-border-strong px-4 py-10 text-center">
              <span className="text-ui font-semibold">{t.nothingYet}</span>
              <span className="text-desc text-muted-foreground">
                <span className="hidden lg:inline">{t.nothingYetLead}</span>
                <span className="lg:hidden">{t.nothingYetLeadBelow}</span>
              </span>
              <button type="button" onClick={loadSample} className="mt-1 inline-flex min-h-6 items-center text-ui font-semibold text-primary hover:underline">
                {t.useMiniWallet}
              </button>
            </div>
          ) : (
            <StackGroups
              stack={stack}
              sources={sources}
              onRemove={(id) => {
                setRemoved((all) => [...all, id]);
                setAdded((all) => all.filter((other) => other !== id));
              }}
              onAdd={(id) => {
                setAdded((all) => [...all, id]);
                setRemoved((all) => all.filter((other) => other !== id));
              }}
              t={t}
            />
          )}
          <div className="grid gap-4 border-t border-border pt-5">
            <div className="grid gap-2">
              <label className="text-ui font-semibold" htmlFor="project-name">
                {t.projectName}
              </label>
              <Input id="project-name" value={name} maxLength={LIMITS.title} onChange={(event) => setTypedName(event.target.value)} placeholder={t.projectNameHint} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={create} disabled={!canCreate}>
                {isCreating ? t.creating : t.create}
                <ArrowRight />
              </Button>
              <span className="text-meta text-muted-foreground">{t.nextStep}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
