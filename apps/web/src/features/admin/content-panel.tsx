"use client";

import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/features/api/client";
import { resolveStatus, type ContentLang, type Resolved } from "@/features/content/status";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { LoadError, TableSkeleton } from "./list-states";
import { ContentDialog } from "./content-dialog";
import { contentStrings, type ContentStrings } from "./content-strings";
import { rowAccess, rowStatusMap, type ContentGroup, type ContentPage, type ContentRow, type ContentStatusChange } from "./content-types";
import { errorMessage } from "./use-resource";

const PAGE_SIZE = 50;
const ALL = "all";

type Filters = { query: string; type: string; group: string; status: string; lang: string; access: string; sort: string };
const EMPTY_FILTERS: Filters = { query: "", type: ALL, group: ALL, status: ALL, lang: ALL, access: ALL, sort: "newest" };

export const rowKey = (row: Pick<ContentRow, "type" | "slug">) => `${row.type}:${row.slug}`;

// Tab Nội dung: mọi bài và câu hỏi (danh mục Markdown ở API), lọc và phân trang keyset ở server (50 mục / trang,
// "Trang sau" đi theo con trỏ, "Trang trước" quay lại con trỏ đã đi qua). Đổi hàng loạt cho các mục đã chọn.
export function ContentPanel({ locale }: { locale: Locale }) {
  const text = contentStrings(locale);
  // Con trỏ của từng trang đã mở: [undefined (trang 1), con trỏ trang 2, …].
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  // Bộ lọc trong URL (?tab=content&q=&type=&group=&status=&lang=&access=&sort=): tải lại, chia sẻ link, Back đều giữ.
  const [params, setParams] = useUrlParams();
  const filters = useMemo<Filters>(() => {
    const read = (key: keyof Filters) => params.get(key === "query" ? "q" : key) || EMPTY_FILTERS[key];
    return { query: read("query"), type: read("type"), group: read("group"), status: read("status"), lang: read("lang"), access: read("access"), sort: read("sort") };
  }, [params]);
  const search = useSearchField(filters.query, (q, mode) => setParams({ q }, mode));
  // Bộ lọc đổi (kể cả bằng Back / Forward) thì về trang 1: con trỏ cũ thuộc về danh sách khác.
  const filterKey = JSON.stringify(filters);
  const [seenKey, setSeenKey] = useState(filterKey);
  if (filterKey !== seenKey) {
    setSeenKey(filterKey);
    setCursors([undefined]);
  }
  const latest = useRef(0);
  const [page, setPage] = useState<ContentPage | null>(null);
  const [groups, setGroups] = useState<ContentGroup[]>([]);
  const [selected, setSelected] = useState<Map<string, ContentRow>>(new Map());
  const [editing, setEditing] = useState<ContentRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const cursor = cursors[cursors.length - 1];

  // Ô tìm đã debounce ở useSearchField, ô chọn gọi ngay. Số thứ tự: câu trả lời về trễ của bộ lọc cũ không đè bộ lọc mới.
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    const request = new URLSearchParams({ size: String(PAGE_SIZE), sort: filters.sort });
    if (filters.query.trim()) request.set("query", filters.query.trim());
    for (const key of ["type", "group", "status", "lang", "access"] as const) if (filters[key] !== ALL) request.set(key, filters[key]);
    if (cursor) request.set("cursor", cursor);
    const id = ++latest.current;
    api<ContentPage>(`/admin/content?${request}`).then(
      (result) => {
        if (id !== latest.current) return;
        setPage(result);
        setError(null);
      },
      (cause: unknown) => id === latest.current && setError(errorMessage(cause)),
    );
  }, [filters, cursor, version]);

  useEffect(() => {
    api<ContentGroup[]>("/admin/content/groups").then(setGroups, () => setGroups([]));
  }, []);

  function update(change: Partial<Omit<Filters, "query">>) {
    const next = { ...change, ...(change.type ? { group: ALL, ...(change.type === "post" ? { access: ALL } : {}) } : {}) };
    setParams(next, "push", { type: ALL, group: ALL, status: ALL, lang: ALL, access: ALL, sort: EMPTY_FILTERS.sort });
  }

  async function apply(change: ContentStatusChange | "reset", rows: ContentRow[]) {
    if (!rows.length || isBusy) return;
    setBusy(true);
    setNotice(null);
    try {
      const items = rows.map(({ type, slug }) => ({ type, slug }));
      const result = change === "reset" ? await api<{ changed: number }>("/admin/content/status/reset", { method: "POST", body: { items } }) : await api<{ changed: number }>("/admin/content/status", { method: "PUT", body: { items, ...change } });
      setNotice(text.bulkDone(change === "reset" ? rows.length : result.changed));
      toast.success(text.bulkDone(change === "reset" ? rows.length : result.changed));
      setSelected(new Map());
      reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const rows = useMemo(() => page?.items ?? [], [page]);
  const pageNumber = cursors.length;
  const from = rows.length ? (pageNumber - 1) * PAGE_SIZE + 1 : 0;
  const allOnPage = rows.length > 0 && rows.every((row) => selected.has(rowKey(row)));
  const visibleGroups = groups.filter((group) => filters.type === ALL || group.type === filters.type);
  const selection = [...selected.values()];
  const onlyPosts = selection.every((row) => row.type === "post");
  const onlyQuestions = selection.every((row) => row.type === "question");

  function toggle(row: ContentRow, isChecked: boolean) {
    setSelected((previous) => {
      const next = new Map(previous);
      if (isChecked) next.set(rowKey(row), row);
      else next.delete(rowKey(row));
      return next;
    });
  }

  function togglePage(isChecked: boolean) {
    setSelected((previous) => {
      const next = new Map(previous);
      for (const row of rows) {
        if (isChecked) next.set(rowKey(row), row);
        else next.delete(rowKey(row));
      }
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput {...search.inputProps} placeholder={text.search} aria-label={text.search} clearLabel={text.clearSearch} className="w-full sm:max-w-xs" />
        <FilterSelect label={text.columns.type} value={filters.type} onChange={(type) => update({ type })} options={[[ALL, text.allTypes], ["post", text.types.post], ["question", text.types.question]]} className="w-36" />
        <FilterSelect label={text.columns.group} value={filters.group} onChange={(group) => update({ group })} options={[[ALL, text.allGroups], ...visibleGroups.map((group) => [group.key, `${group.label} (${group.count})`] as [string, string])]} className="w-52" />
        <FilterSelect label={text.columns.status} value={filters.status} onChange={(status) => update({ status })} options={[[ALL, text.allStatus], ...Object.entries(text.statusFilters)]} className="w-40" />
        {filters.type !== "post" && <FilterSelect label={text.columns.access} value={filters.access} onChange={(access) => update({ access })} options={[[ALL, text.allAccess], ["free", text.access.free], ["pro", text.access.pro]]} className="w-40" />}
        <FilterSelect label="Language" value={filters.lang} onChange={(lang) => update({ lang })} options={[[ALL, text.allLangs], ["vi", text.langs.vi], ["en", text.langs.en]]} className="w-48" />
        <FilterSelect label="Sort" value={filters.sort} onChange={(sort) => update({ sort })} options={Object.entries(text.sorts)} className="w-32" />
        {page && (
          <span className="text-meta text-muted-foreground tabular-nums sm:ml-auto" aria-live="polite">
            {text.count(page.total)}
          </span>
        )}
      </div>

      {selection.length > 0 && (
        <div role="toolbar" aria-label={text.selected(selection.length)} className="flex flex-wrap items-center gap-2 border border-border bg-card px-4 py-2.5">
          <span className="mr-2 text-ui font-semibold text-foreground tabular-nums">{text.selected(selection.length)}</span>
          <Button size="sm" variant="outline" disabled={isBusy} onClick={() => apply({ status: "published" }, selection)}>
            {text.bulk.published}
          </Button>
          <Button size="sm" variant="outline" disabled={isBusy} onClick={() => apply({ status: "hidden" }, selection)}>
            {text.bulk.hidden}
          </Button>
          <Button size="sm" variant="outline" disabled={isBusy} onClick={() => apply({ status: "members" }, selection)}>
            {text.bulk.members}
          </Button>
          {onlyPosts && (
            <>
              <Button size="sm" variant="outline" disabled={isBusy} onClick={() => apply({ featured: true }, selection)}>
                {text.bulk.feature}
              </Button>
              <Button size="sm" variant="outline" disabled={isBusy} onClick={() => apply({ featured: false }, selection)}>
                {text.bulk.unfeature}
              </Button>
            </>
          )}
          {onlyQuestions && (
            <>
              <Button size="sm" variant="outline" disabled={isBusy} onClick={() => apply({ access: "free" }, selection)}>
                {text.bulk.free}
              </Button>
              <Button size="sm" variant="outline" disabled={isBusy} onClick={() => apply({ access: "pro" }, selection)}>
                {text.bulk.pro}
              </Button>
            </>
          )}
          <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => apply("reset", selection)}>
            {text.bulk.reset}
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Map())}>
            {text.clearSelection}
          </Button>
        </div>
      )}

      {error && <LoadError locale={locale} message={error} onRetry={reload} />}
      {notice && (
        <p role="status" className="bg-success-bg px-4 py-3 text-ui text-success">
          {notice}
        </p>
      )}

      {!page && !error && <TableSkeleton rows={8} />}
      <div className={cn("border border-border bg-card", !page && "hidden")}>
        <Table className="min-w-[66rem]">
          <TableHeader>
            <TableRow>
              <TableHead className="w-10 pl-5">
                <Checkbox checked={allOnPage} onCheckedChange={(value) => togglePage(value === true)} aria-label={text.selectPage} />
              </TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.title}</TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.type}</TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.group}</TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.status}</TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.access}</TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.updated}</TableHead>
              <TableHead className="pr-5" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {page && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-ui text-muted-foreground">
                  {page.total === 0 && filters === EMPTY_FILTERS ? text.notSynced : text.empty}
                </TableCell>
              </TableRow>
            )}
            {rows.map((row) => (
              <ContentTableRow key={rowKey(row)} row={row} locale={locale} text={text} isSelected={selected.has(rowKey(row))} onToggle={(isChecked) => toggle(row, isChecked)} onEdit={() => setEditing(row)} />
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-meta text-muted-foreground tabular-nums">{page ? text.range(from, from + rows.length - (rows.length ? 1 : 0), page.total) : ""}</span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={cursors.length <= 1} onClick={() => setCursors((previous) => previous.slice(0, -1))}>
            <ChevronLeft aria-hidden />
            {text.previous}
          </Button>
          <Button size="sm" variant="outline" disabled={!page?.next} onClick={() => page?.next && setCursors((previous) => [...previous, page.next!])}>
            {text.next}
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>

      {editing && (
        <ContentDialog
          locale={locale}
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setNotice(text.bulkDone(1));
            reload();
          }}
        />
      )}
    </div>
  );
}

function FilterSelect({ label, value, onChange, options, className }: { label: string; value: string; onChange: (value: string) => void; options: [string, string][]; className?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn("h-10 bg-card", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([optionValue, optionLabel]) => (
          <SelectItem key={optionValue} value={optionValue}>
            {optionLabel}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const DOT: Record<Resolved["status"], string> = { published: "bg-success", hidden: "bg-muted-foreground", members: "bg-primary" };

export function formatWhen(locale: Locale, iso: string) {
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

function ContentTableRow({ row, locale, text, isSelected, onToggle, onEdit }: { row: ContentRow; locale: Locale; text: ContentStrings; isSelected: boolean; onToggle: (isChecked: boolean) => void; onEdit: () => void }) {
  const map = rowStatusMap(row);
  const langs: ContentLang[] = [...(row.titleVi ? ["vi" as const] : []), ...(row.titleEn ? ["en" as const] : [])];
  const resolved = Object.fromEntries(langs.map((lang) => [lang, resolveStatus(map, row.type, row.slug, lang, row.frontmatter)])) as Partial<Record<ContentLang, Resolved>>;
  const main = resolved[langs[0]]!;
  const other = langs[1] && resolved[langs[1]]!.status !== main.status ? { lang: langs[1], status: resolved[langs[1]]!.status } : null;
  const title = row.titleVi ?? row.titleEn ?? row.slug;
  const access = row.type === "question" ? rowAccess(row) : null;
  const isFromMarkdown = !row.shared && Object.keys(row.languages).length === 0;
  const updated = [row.shared, ...Object.values(row.languages)].filter(Boolean).sort((a, b) => (b!.updatedAt ?? "").localeCompare(a!.updatedAt ?? ""))[0];

  return (
    <TableRow data-state={isSelected ? "selected" : undefined}>
      <TableCell className="pl-5 align-top">
        <Checkbox checked={isSelected} onCheckedChange={(value) => onToggle(value === true)} aria-label={text.selectRow(title)} className="mt-0.5" />
      </TableCell>
      <TableCell className="max-w-[26rem] align-top">
        <span className="flex items-start gap-1.5">
          {main.featured && <Star className="mt-0.5 size-3.5 shrink-0 fill-current text-warning" aria-label={text.columns.featured} />}
          <span className="line-clamp-2 text-ui font-semibold whitespace-normal text-foreground" title={title}>{title}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-meta text-muted-foreground">
          <span className="font-mono">{row.slug}</span>
          <span>{langs.map((lang) => lang.toUpperCase()).join(" · ")}</span>
        </span>
      </TableCell>
      <TableCell className="align-top text-ui text-muted-foreground">{text.types[row.type]}</TableCell>
      <TableCell className="max-w-[12rem] align-top text-ui whitespace-normal text-muted-foreground">{row.groupLabel}</TableCell>
      <TableCell className="align-top">
        <span className="inline-flex items-center gap-1.5 text-ui text-foreground">
          <span className={cn("size-1.5 rounded-full", DOT[main.status])} aria-hidden />
          {main.scheduled && main.publishAt ? text.scheduledAt(formatWhen(locale, main.publishAt)) : text.status[main.status]}
        </span>
        <span className="block text-meta text-muted-foreground">
          {isFromMarkdown && text.fromMarkdown}
          {other && text.langOverride(other.lang, text.status[other.status])}
        </span>
      </TableCell>
      <TableCell className="align-top">
        {access ? (
          <>
            <span className={cn("text-ui font-semibold", access.effective === "pro" ? "text-primary" : "text-foreground")}>{text.access[access.effective]}</span>
            {access.isOverridden && <span className="block text-meta text-muted-foreground">{text.accessOverridden}</span>}
          </>
        ) : (
          <span className="text-meta text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="align-top text-meta text-muted-foreground tabular-nums">
        {updated?.updatedAt ? (
          <>
            {formatWhen(locale, updated.updatedAt)}
            {updated.updatedBy && <span className="block truncate" title={updated.updatedBy}>{updated.updatedBy}</span>}
          </>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="pr-5 text-right align-top">
        <Button size="sm" variant="ghost" onClick={onEdit}>
          {text.edit}
        </Button>
      </TableCell>
    </TableRow>
  );
}
