"use client";

import { Star, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/features/api/client";
import { resolveStatus, type ContentLang, type Resolved } from "@/features/content/status";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { LoadError } from "./list-states";
import { ContentDialog } from "./content-dialog";
import { EmptyRow, FilterChips, FilterMenu, GroupCombobox, SegmentedTabs, SkeletonRows, SortSelect, TablePagination, ToolbarSearch, type ActiveFilter, type FilterSection } from "./data-table";
import { ALL_ROWS, defaultPageSize, fetchAllRows, FETCH_ALL_SIZE, pageCount, readPageSize, readTablePage } from "./table-state";
import { contentStrings, type ContentStrings } from "./content-strings";
import { rowAccess, rowStatusMap, type ContentGroup, type ContentPage, type ContentRow, type ContentStatusChange } from "./content-types";
import { errorMessage } from "./use-resource";

const ALL = "all";
const SEARCH_ID = "admin-content-search";

type Filters = { query: string; type: string; group: string; status: string; lang: string; access: string; sort: string };
const EMPTY_FILTERS: Filters = { query: "", type: ALL, group: ALL, status: ALL, lang: ALL, access: ALL, sort: "newest" };
const FILTER_DEFAULTS = { type: ALL, group: ALL, status: ALL, lang: ALL, access: ALL, sort: EMPTY_FILTERS.sort, page: "1" };

export const rowKey = (row: Pick<ContentRow, "type" | "slug">) => `${row.type}:${row.slug}`;

// "Tất cả": xin lô FETCH_ALL_SIZE, còn `next` thì đi tiếp bằng con trỏ keyset tới hết (danh mục có giới hạn).
function fetchAll(base: URLSearchParams, isAuto: boolean) {
  base.set("size", String(FETCH_ALL_SIZE));
  return fetchAllRows((cursor) => {
    const request = new URLSearchParams(base);
    if (cursor) request.set("cursor", cursor);
    return api<ContentPage>(`/admin/content?${request}`);
  }, isAuto);
}

// Tab Nội dung: mọi bài và câu hỏi (danh mục Markdown ở API), lọc ở server, trang đánh số (offset) hoặc "Tất cả".
// Mọi bộ lọc, ô tìm, trang và số dòng nằm trong URL (?q=&type=&group=&status=&lang=&access=&sort=&page=&size=):
// tải lại, chia sẻ link, Back đều giữ. Đổi hàng loạt cho các mục đã chọn.
export function ContentPanel({ locale }: { locale: Locale }) {
  const text = contentStrings(locale);
  const [params, setParams] = useUrlParams();
  const filters = useMemo<Filters>(() => {
    const read = (key: keyof Filters) => params.get(key === "query" ? "q" : key) || EMPTY_FILTERS[key];
    return { query: read("query"), type: read("type"), group: read("group"), status: read("status"), lang: read("lang"), access: read("access"), sort: read("sort") };
  }, [params]);
  // Chưa chọn số dòng: hiện hết khi danh mục ≤ 1000 dòng (≈685 hôm nay), lớn hơn thì 200 dòng một trang.
  const [knownTotal, setKnownTotal] = useState<number>();
  const isAutoSize = !params.get("size");
  const size = readPageSize(params, defaultPageSize(knownTotal));
  const pageParam = readTablePage(params, size);
  const search = useSearchField(filters.query, (q, mode) => setParams({ q, page: null }, mode));
  const latest = useRef(0);
  const [page, setPage] = useState<ContentPage | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [groups, setGroups] = useState<ContentGroup[]>([]);
  const [selected, setSelected] = useState<Map<string, ContentRow>>(new Map());
  const [editing, setEditing] = useState<ContentRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);

  // Ô tìm đã debounce ở useSearchField, bộ lọc gọi ngay. Số thứ tự: câu trả lời về trễ của bộ lọc cũ không đè bộ lọc mới.
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const requestKey = JSON.stringify([filters, size, pageParam, version]);
  const isLoading = loadedKey !== requestKey;
  useEffect(() => {
    const request = new URLSearchParams({ sort: filters.sort });
    if (filters.query.trim()) request.set("query", filters.query.trim());
    for (const key of ["type", "group", "status", "lang", "access"] as const) if (filters[key] !== ALL) request.set(key, filters[key]);
    if (size !== ALL_ROWS) {
      request.set("size", String(size));
      request.set("offset", String((pageParam - 1) * size));
    }
    const id = ++latest.current;
    const key = JSON.stringify([filters, size, pageParam, version]);
    (size === ALL_ROWS ? fetchAll(request, isAutoSize) : api<ContentPage>(`/admin/content?${request}`)).then(
      (result) => {
        if (id !== latest.current) return;
        if (isAutoSize) setKnownTotal(result.total);
        setPage(result);
        setError(null);
        setLoadedKey(key);
        // Trang trong link vượt quá số trang (lọc hẹp lại, link cũ): về trang cuối.
        if (size !== ALL_ROWS && result.total > 0 && pageParam > pageCount(result.total, size)) setParams({ page: pageCount(result.total, size) }, "replace", FILTER_DEFAULTS);
      },
      (cause: unknown) => {
        if (id !== latest.current) return;
        setError(errorMessage(cause));
        setLoadedKey(key);
      },
    );
  }, [filters, size, isAutoSize, pageParam, version, setParams]);

  useEffect(() => {
    api<ContentGroup[]>("/admin/content/groups").then(setGroups, () => setGroups([]));
  }, []);

  // Đổi bộ lọc thì về trang 1; đổi loại thì bỏ chặng / chủ đề (thuộc loại cũ) và quyền truy cập (bài viết không có).
  function update(change: Partial<Omit<Filters, "query">>) {
    const next = { ...change, ...(change.type ? { group: ALL, ...(change.type === "post" ? { access: ALL } : {}) } : {}) };
    setParams({ ...next, page: null }, "push", FILTER_DEFAULTS);
  }

  function clearFilters() {
    search.inputProps.onClear();
    setParams({ q: null, type: null, group: null, status: null, lang: null, access: null, page: null }, "push", FILTER_DEFAULTS);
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
  const allOnPage = rows.length > 0 && rows.every((row) => selected.has(rowKey(row)));
  const someOnPage = !allOnPage && rows.some((row) => selected.has(rowKey(row)));
  const selection = [...selected.values()];
  const onlyPosts = selection.every((row) => row.type === "post");
  const onlyQuestions = selection.every((row) => row.type === "question");

  const typeCounts = { post: 0, question: 0 };
  for (const group of groups) typeCounts[group.type] += group.count;
  const groupOptions = (type: ContentGroup["type"]) => groups.filter((group) => group.type === type && (filters.type === ALL || filters.type === type)).map((group) => ({ value: group.key, label: group.label, count: group.count }));
  const groupLabel = groups.find((group) => group.key === filters.group)?.label ?? filters.group;
  const langOptions = [{ value: ALL, label: text.allLangs }, { value: "vi", label: text.langs.vi }, { value: "en", label: text.langs.en }];

  const sections: FilterSection[] = [
    { key: "status", label: text.columns.status, value: filters.status, onChange: (status) => update({ status }), options: [{ value: ALL, label: text.allStatus }, ...Object.entries(text.statusFilters).map(([value, label]) => ({ value, label }))] },
    ...(filters.type !== "post" ? [{ key: "access", label: text.columns.access, value: filters.access, onChange: (access: string) => update({ access }), options: [{ value: ALL, label: text.allAccess }, { value: "free", label: text.access.free }, { value: "pro", label: text.access.pro }] }] : []),
    { key: "lang", label: text.langLabel, value: filters.lang, onChange: (lang) => update({ lang }), options: langOptions },
  ];
  const secondaryActive = (["status", "access", "lang"] as const).filter((key) => filters[key] !== ALL).length;

  const chips: ActiveFilter[] = [
    ...(filters.query.trim() ? [{ key: "q", label: `“${filters.query.trim()}”`, onRemove: () => search.inputProps.onClear() }] : []),
    ...(filters.group !== ALL ? [{ key: "group", label: `${text.columns.group}: ${groupLabel}`, onRemove: () => update({ group: ALL }) }] : []),
    ...(filters.status !== ALL ? [{ key: "status", label: `${text.columns.status}: ${text.statusFilters[filters.status as keyof typeof text.statusFilters] ?? filters.status}`, onRemove: () => update({ status: ALL }) }] : []),
    ...(filters.access !== ALL ? [{ key: "access", label: `${text.columns.access}: ${text.access[filters.access as keyof typeof text.access] ?? filters.access}`, onRemove: () => update({ access: ALL }) }] : []),
    ...(filters.lang !== ALL ? [{ key: "lang", label: langOptions.find((option) => option.value === filters.lang)?.label ?? filters.lang, onRemove: () => update({ lang: ALL }) }] : []),
  ];
  const isFiltered = chips.length > 0 || filters.type !== ALL;

  // React Compiler giữ hàm này ổn định qua các lần render, nên dòng (memo) chỉ vẽ lại khi chính nó đổi: tick một ô không vẽ lại cả ~700 dòng.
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
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id={SEARCH_ID} {...search.inputProps} placeholder={text.search} aria-label={text.search} clearLabel={text.clearSearch} />
        <FilterMenu locale={locale} sections={sections} active={secondaryActive} />
        <SortSelect locale={locale} value={filters.sort} options={Object.entries(text.sorts).map(([value, label]) => ({ value, label }))} onChange={(sort) => update({ sort })} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedTabs
          label={text.columns.type}
          value={filters.type}
          onChange={(type) => update({ type })}
          options={[
            { value: ALL, label: text.allTypes, count: groups.length ? typeCounts.post + typeCounts.question : undefined },
            { value: "post", label: text.types.post, count: groups.length ? typeCounts.post : undefined },
            { value: "question", label: text.types.question, count: groups.length ? typeCounts.question : undefined },
          ]}
        />
        <GroupCombobox
          locale={locale}
          label={text.columns.group}
          value={filters.group}
          allLabel={text.allGroups}
          onChange={(group) => update({ group })}
          groups={[
            { heading: text.groupSections.post, options: groupOptions("post") },
            { heading: text.groupSections.question, options: groupOptions("question") },
          ]}
        />
      </div>
      <FilterChips locale={locale} filters={chips} onClearAll={clearFilters} />

      {selection.length > 0 && (
        <div role="toolbar" aria-label={text.selected(selection.length)} className="sticky top-2 z-20 flex flex-wrap items-center gap-2 border border-primary/30 bg-primary-light px-4 py-2 shadow-popover">
          <span className="mr-2 text-ui font-semibold text-primary tabular-nums">{text.selected(selection.length)}</span>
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
            <X aria-hidden />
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

      <div className="border border-border bg-card">
        <Table className="min-w-[53rem]" containerProps={{ className: "max-h-[calc(100dvh-15rem)] min-h-64 overflow-auto" }}>
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-10 pl-5">
                <Checkbox checked={allOnPage ? true : someOnPage ? "indeterminate" : false} onCheckedChange={(value) => togglePage(value === true)} aria-label={text.selectPage} disabled={!rows.length} />
              </TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.title}</TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.group}</TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.status}</TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.access}</TableHead>
              <TableHead className="text-label text-muted-foreground">{text.columns.updated}</TableHead>
              <TableHead className="pr-5" />
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && page && "opacity-60")}>
            {!page && !error && <SkeletonRows columns={7} />}
            {page && rows.length === 0 && (page.total === 0 && !isFiltered ? <EmptyRow locale={locale} columns={7} message={text.notSynced} /> : <EmptyRow locale={locale} columns={7} message={text.empty} onClear={clearFilters} />)}
            {rows.map((row) => (
              <ContentTableRow key={rowKey(row)} row={row} locale={locale} text={text} isSelected={selected.has(rowKey(row))} onToggle={toggle} onEdit={setEditing} />
            ))}
          </TableBody>
        </Table>
      </div>

      {page && <TablePagination locale={locale} page={pageParam} size={size} shown={rows.length} total={page.total} onPage={(next) => setParams({ page: next }, "push", FILTER_DEFAULTS)} onSize={(next) => setParams({ size: next, page: null }, "push", FILTER_DEFAULTS)} />}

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

const DOT: Record<Resolved["status"], string> = { published: "bg-success", hidden: "bg-muted-foreground", members: "bg-primary" };

// Một bộ định dạng cho mỗi ngôn ngữ: dựng Intl.DateTimeFormat cho từng ô của ~700 dòng là phần đắt nhất khi vẽ bảng.
const WHEN_FORMATS = new Map<Locale, Intl.DateTimeFormat>();

export function formatWhen(locale: Locale, iso: string) {
  let format = WHEN_FORMATS.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" });
    WHEN_FORMATS.set(locale, format);
  }
  return format.format(new Date(iso));
}

type RowProps = { row: ContentRow; locale: Locale; text: ContentStrings; isSelected: boolean; onToggle: (row: ContentRow, isChecked: boolean) => void; onEdit: (row: ContentRow) => void };

const ContentTableRow = memo(function ContentTableRow({ row, locale, text, isSelected, onToggle, onEdit }: RowProps) {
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
        <Checkbox checked={isSelected} onCheckedChange={(value) => onToggle(row, value === true)} aria-label={text.selectRow(title)} className="mt-0.5" />
      </TableCell>
      <TableCell className="max-w-[26rem] align-top">
        <span className="flex items-start gap-1.5">
          {main.featured && <Star className="mt-0.5 size-3.5 shrink-0 fill-current text-warning" aria-label={text.columns.featured} />}
          <span className="line-clamp-2 text-ui font-semibold whitespace-normal text-foreground" title={title}>{title}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-meta text-muted-foreground">
          <span>{text.types[row.type]}</span>
          <span className="font-mono break-all">{row.slug}</span>
          <span>{langs.map((lang) => lang.toUpperCase()).join(" · ")}</span>
        </span>
      </TableCell>
      <TableCell className="max-w-[9rem] align-top text-ui whitespace-normal text-muted-foreground">{row.groupLabel}</TableCell>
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
        ) : null}
      </TableCell>
      <TableCell className="align-top text-meta text-muted-foreground tabular-nums">
        {updated?.updatedAt ? (
          <>
            {formatWhen(locale, updated.updatedAt)}
            {updated.updatedBy && <span className="block truncate" title={updated.updatedBy}>{updated.updatedBy}</span>}
          </>
        ) : (
          <span className="text-muted-foreground/70">{text.fromMarkdown}</span>
        )}
      </TableCell>
      <TableCell className="pr-5 text-right align-top">
        <Button size="sm" variant="ghost" onClick={() => onEdit(row)}>
          {text.edit}
        </Button>
      </TableCell>
    </TableRow>
  );
});
