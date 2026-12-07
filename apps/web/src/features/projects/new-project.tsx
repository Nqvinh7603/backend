"use client";

import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { localePath, type Locale } from "@/lib/i18n";
import { errorText, projectsApi } from "./api";
import { emptyData, LIMITS, type DossierList, type StackItem } from "./document";
import { browserStores, FROM_TRY, takeDraft, type Draft } from "./handoff";
import { PasteWindow, usePastedFiles } from "./paste-files";
import { ProBanner, StackGroups } from "./parts";
import { loadQuestionMap, matchedKeys, type QuestionMap } from "./questions";
import { MINIWALLET_SAMPLE, projectStrings } from "./strings";
import { techRank } from "./techs";

// /me/projects/new/ (phương án A): hai khung. Trái là cửa sổ code có tab file (pom.xml, build.gradle(.kts),
// docker-compose.yml, package.json, README); phải là stack nhận ra theo nhóm, sửa được, rồi tên + "Tạo hồ sơ".
// File chỉ đọc trong trình duyệt (detect.ts) rồi bỏ: chỉ mã công nghệ được gửi lên API.
export function NewProject({ locale }: { locale: Locale }) {
  const t = projectStrings(locale);
  const router = useRouter();
  const params = useSearchParams();
  const fromSample = params.get("sample") === "miniwallet";
  const pasted = usePastedFiles(fromSample ? MINIWALLET_SAMPLE.files : undefined);
  const [added, setAdded] = useState<string[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [typedName, setTypedName] = useState<string | null>(null);
  const [list, setList] = useState<DossierList | null>(null);
  const [map, setMap] = useState<QuestionMap | null>(null);
  const [isCreating, setCreating] = useState(false);
  // Stack mang sang từ bản thử của khách (/projects/try/ → đăng ký → đây), đọc một lần từ storage (handoff.ts).
  const [seed, setSeed] = useState<Draft | null>(null);

  useEffect(() => {
    projectsApi.list().then(setList, () => undefined);
    loadQuestionMap().then(setMap, () => undefined);
  }, []);
  useEffect(() => {
    if (params.get("from") !== FROM_TRY) return;
    const draft = takeDraft(browserStores());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage chỉ đọc được sau khi gắn vào trình duyệt
    if (draft) setSeed(draft);
  }, [params]);

  const { detected } = pasted;
  const sources = useMemo(() => Object.fromEntries(detected.map((tech) => [tech.id, tech.sources])), [detected]);
  const stack: StackItem[] = useMemo(() => {
    const items: StackItem[] = detected.filter((tech) => !removed.includes(tech.id)).map((tech) => (tech.version ? { id: tech.id, ver: tech.version } : { id: tech.id }));
    for (const item of seed?.stack ?? []) if (!removed.includes(item.id) && !items.some((other) => other.id === item.id)) items.push(item);
    for (const id of added) if (!removed.includes(id) && !items.some((item) => item.id === id)) items.push({ id });
    return items.sort((a, b) => techRank(a.id) - techRank(b.id)).slice(0, LIMITS.stack);
  }, [detected, seed, added, removed]);

  const detectedName = pasted.detectedName || seed?.name || (fromSample ? MINIWALLET_SAMPLE.name : "");
  const name = typedName ?? detectedName;
  const isFull = Boolean(list && list.items.length >= list.limit);
  const matched = map && stack.length > 0 ? matchedKeys(map, stack.map((item) => item.id)).size : 0;
  const canCreate = !isFull && stack.length > 0 && name.trim().length > 0 && !isCreating;

  const loadSample = () => {
    pasted.load(MINIWALLET_SAMPLE.files);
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
        <PasteWindow state={pasted} t={{ ...t, tabsLabel: t.stackFound }} />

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
