"use client";

import { ChevronRight, Ellipsis, LockKeyhole, Pencil, RefreshCw, Trash2, Type } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { LinkTabs } from "@/components/link-tabs";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { errorText, projectsApi } from "./api";
import { DossierProvider, useDossier, useDossierLoader } from "./dossier-context";
import { LIMITS, storyFilled } from "./document";
import { StackGroups, StackStrip } from "./parts";
import { answerCounts, loadQuestionMap, type QuestionMap } from "./questions";
import { projectStrings, type ProjectStrings } from "./strings";
import { techRank } from "./techs";

// Khung chung của một hồ sơ (layout của /me/projects/<id>/): đường dẫn, tên, stack gọn, hai tab ngang (lọc nội dung của
// cùng một bản ghi, không phải cột điều hướng thứ hai), trạng thái lưu, dải báo chỉ đọc / xung đột.
export function DossierShell({ id, locale, children }: { id: number; locale: Locale; children: ReactNode }) {
  const t = projectStrings(locale);
  const { loaded, load } = useDossierLoader(id);

  if (loaded.status === "loading")
    return (
      <div className="grid min-h-dvh content-start gap-4" aria-busy="true">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="mt-6 h-64" />
      </div>
    );
  if (loaded.status !== "ready")
    return (
      <div className="flex flex-col items-start gap-3 border border-border bg-card p-5" role="alert">
        <p className="text-ui text-foreground">{loaded.status === "missing" ? t.notFound : t.loadError}</p>
        <div className="flex gap-2">
          {loaded.status === "error" && (
            <Button variant="outline" onClick={() => void load()}>
              {t.retry}
            </Button>
          )}
          <Link href={localePath(locale, "/me/projects/")} className={buttonVariants({ variant: "outline" })}>
            {t.backToList}
          </Link>
        </div>
      </div>
    );
  return (
    <DossierProvider key={`${loaded.dossier.id}:${loaded.dossier.version}:${loaded.dossier.updatedAt}`} initial={loaded.dossier} onReload={load}>
      <DossierHead locale={locale} t={t} />
      {children}
    </DossierProvider>
  );
}

function DossierHead({ locale, t }: { locale: Locale; t: ProjectStrings }) {
  const { dossier, data, title, readOnly, saveState, reload } = useDossier();
  const pathname = usePathname();
  const [map, setMap] = useState<QuestionMap | null>(null);
  const [dialog, setDialog] = useState<"stack" | "rename" | "delete" | null>(null);
  useEffect(() => {
    loadQuestionMap().then(setMap, () => undefined);
  }, []);
  // Tên tab trình duyệt theo hồ sơ (metadata của trang không đọc tham số URL để khung dựng sẵn được).
  useEffect(() => {
    document.title = `${title} · SteelReed`;
  }, [title]);

  const base = localePath(locale, `/me/projects/${dossier.id}/`);
  const stack = data.stack.map((item) => item.id);
  const counts = map ? answerCounts(map, stack, data.answers) : null;
  const isQuestions = pathname.replace(/\/$/, "").endsWith("/questions");

  return (
    <div className="grid gap-3">
      <nav className="flex min-w-0 items-center gap-1.5 text-ui text-muted-foreground" aria-label="Breadcrumb">
        <Link href={localePath(locale, "/me/projects/")} className="inline-flex min-h-6 shrink-0 items-center hover:text-foreground">
          {t.crumb}
        </Link>
        <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate text-foreground">{title.split(":")[0]}</span>
      </nav>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <h1 className="min-w-0 text-title-sm break-words text-foreground sm:text-title">{title}</h1>
        {!readOnly && (
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" onClick={() => setDialog("stack")}>
              <Pencil />
              {t.editStack}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={t.more}>
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setDialog("rename")}>
                  <Type />
                  {t.rename}
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
                  <Trash2 />
                  {t.remove}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
      {stack.length > 0 && (
        <div className="text-meta text-muted-foreground">
          <StackStrip stack={[...stack].sort((a, b) => techRank(a) - techRank(b))} max={6} withNames />
        </div>
      )}

      {readOnly && (
        <div className="mt-2 flex items-start gap-3 border border-border bg-card px-4 py-3">
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="text-ui font-semibold text-foreground">{t.readOnlyTitle}</p>
            <p className="text-desc text-muted-foreground">{t.readOnlyLead}</p>
          </div>
        </div>
      )}
      {saveState === "conflict" && (
        <div className="mt-2 flex flex-col gap-3 border border-warning/50 bg-warning-bg px-4 py-3 sm:flex-row sm:items-center sm:justify-between" role="alert">
          <div>
            <p className="text-ui font-semibold text-foreground">{t.conflictTitle}</p>
            <p className="text-desc text-muted-foreground">{t.conflictLead}</p>
          </div>
          <Button variant="outline" onClick={() => void reload()}>
            <RefreshCw />
            {t.reload}
          </Button>
        </div>
      )}

      <div className="relative mt-2">
        <LinkTabs
          label={t.tabsLabel}
          scroll={false}
          tabs={[
            { href: base, label: t.tabStory, isActive: !isQuestions, count: `${storyFilled(data)}/6` },
            { href: `${base}questions/`, label: t.tabQuestions, isActive: isQuestions, count: counts ? `${counts.ok}/${counts.total}` : undefined },
          ]}
          className="pr-24"
        />
        <SaveBadge state={saveState} readOnly={readOnly} t={t} />
      </div>

      <StackDialog open={dialog === "stack"} onClose={() => setDialog(null)} t={t} />
      <RenameDialog open={dialog === "rename"} onClose={() => setDialog(null)} t={t} />
      <DeleteDialog open={dialog === "delete"} onClose={() => setDialog(null)} locale={locale} t={t} />
    </div>
  );
}

function SaveBadge({ state, readOnly, t }: { state: string; readOnly: boolean; t: ProjectStrings }) {
  if (readOnly) return null;
  const label = state === "saving" ? t.saving : state === "dirty" ? t.unsaved : state === "error" ? t.saveFailed : state === "conflict" ? t.unsaved : t.saved;
  return (
    <span className={cn("absolute top-0 right-0 flex h-11 items-center text-meta tabular-nums", state === "error" || state === "conflict" ? "text-warning" : "text-muted-foreground")} role="status" aria-live="polite">
      {label}
    </span>
  );
}

function StackDialog({ open, onClose, t }: { open: boolean; onClose: () => void; t: ProjectStrings }) {
  const { data, update } = useDossier();
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>{t.editStack}</DialogTitle>
        <DialogDescription>{t.privacy}</DialogDescription>
        <StackGroups
          stack={data.stack}
          onRemove={(id) => update((current) => ({ ...current, stack: current.stack.filter((item) => item.id !== id) }))}
          onAdd={(id) => update((current) => (current.stack.length >= LIMITS.stack || current.stack.some((item) => item.id === id) ? current : { ...current, stack: [...current.stack, { id }].sort((a, b) => techRank(a.id) - techRank(b.id)) }))}
          t={t}
        />
        <DialogFooter>
          <Button onClick={onClose}>{t.done}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RenameDialog({ open, onClose, t }: { open: boolean; onClose: () => void; t: ProjectStrings }) {
  const { title, setTitle } = useDossier();
  const [value, setValue] = useState(title);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setValue(title);
        else onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t.rename}</DialogTitle>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!value.trim()) return;
            setTitle(value.trim());
            onClose();
          }}
        >
          <label className="grid gap-2">
            <span className="text-ui font-semibold">{t.projectName}</span>
            <Input value={value} maxLength={LIMITS.title} onChange={(event) => setValue(event.target.value)} autoFocus />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t.cancel}
            </Button>
            <Button type="submit" disabled={!value.trim()}>
              {t.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ open, onClose, locale, t }: { open: boolean; onClose: () => void; locale: Locale; t: ProjectStrings }) {
  const { dossier } = useDossier();
  const router = useRouter();
  const [isBusy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      await projectsApi.remove(dossier.id);
      router.push(localePath(locale, "/me/projects/"));
    } catch (error) {
      toast.error(errorText(error, t));
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t.remove}</DialogTitle>
        <DialogDescription>{t.removeConfirm}</DialogDescription>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button variant="destructive" onClick={remove} disabled={isBusy}>
            <Trash2 />
            {t.removeYes}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
