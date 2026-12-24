"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsUpDown, SlidersHorizontal, X } from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { adminStrings } from "./strings";
import type { HistoryMode, ParamPatch } from "@/lib/url-state";
import { ALL_ROWS, PAGE_SIZES, pageCount, pageRange, visibleRange, type PageSize, type Paging } from "./table-state";

// Mảnh dựng chung của bảng quản trị: hàng công cụ (ô tìm, Bộ lọc, Sắp xếp), tab chính có số đếm, ô chọn có tìm,
// chip bộ lọc đang bật, dòng chờ, trạng thái rỗng và chân bảng phân trang. Mọi nút / ô cao h-9 cho cùng một hàng.

const tableText = (locale: Locale) => adminStrings(locale).table;

// --- Ô tìm: "/" ở bất kỳ đâu (trừ khi đang gõ ô khác) đưa con trỏ vào ô.

export function ToolbarSearch({ locale, id, className, ...props }: ComponentProps<typeof SearchInput> & { locale: Locale; id: string }) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      const input = document.getElementById(id);
      if (!input) return;
      event.preventDefault();
      input.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [id]);
  return (
    <div className={cn("relative min-w-0 flex-1 sm:min-w-64", className)}>
      <SearchInput id={id} {...props} inputClassName="h-9 bg-card pr-16" />
      {!props.value && (
        <kbd aria-hidden title={tableText(locale).searchShortcut} className="pointer-events-none absolute top-1/2 right-2.5 hidden h-5 min-w-5 -translate-y-1/2 items-center justify-center border border-border bg-muted px-1 font-mono text-meta text-muted-foreground sm:flex">
          /
        </kbd>
      )}
    </div>
  );
}

// --- Đầu cột bấm được để sắp xếp. direction = null khi bảng đang theo cột khác (mũi tên mờ, giữ chỗ để cột không nhảy).

export function SortableHead({ label, direction, onSort, align = "left", className }: { label: string; direction: "asc" | "desc" | null; onSort: () => void; align?: "left" | "right"; className?: string }) {
  const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <TableHead aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"} className={cn(align === "right" && "text-right", className)}>
      <button type="button" onClick={onSort} className={cn("inline-flex h-10 cursor-pointer items-center gap-1 outline-none hover:text-foreground focus-visible:text-foreground focus-visible:underline", direction && "text-foreground")}>
        {label}
        <Icon aria-hidden className={cn("size-3.5 shrink-0", !direction && "opacity-50")} />
      </button>
    </TableHead>
  );
}

// --- Bộ lọc phụ gom trong một menu; số trên nút là số bộ lọc phụ đang bật.

export type FilterOption = { value: string; label: string };
export type FilterSection = { key: string; label: string; value: string; options: FilterOption[]; onChange: (value: string) => void };

export function FilterMenu({ locale, sections, active }: { locale: Locale; sections: FilterSection[]; active: number }) {
  const text = tableText(locale);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="shrink-0">
          <SlidersHorizontal aria-hidden />
          {text.filters}
          {active > 0 && <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-primary px-1 text-meta font-semibold text-primary-foreground tabular-nums">{active}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {sections.map((section, index) => (
          <div key={section.key}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>{section.label}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={section.value} onValueChange={section.onChange}>
              {section.options.map((option) => (
                <DropdownMenuRadioItem key={option.value} value={option.value} onSelect={(event) => event.preventDefault()}>
                  {option.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Ô chọn một bộ lọc ngay trên đầu bảng, nhãn nằm trong ô: "Gói: Tất cả". Mặc định luôn là Tất cả.
export function FilterSelect({ label, value, options, onChange, className }: { label: string; value: string; options: FilterOption[]; onChange: (value: string) => void; className?: string }) {
  const current = options.find((option) => option.value === value) ?? options[0];
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn("h-9 w-auto max-w-full shrink-0 gap-1.5 bg-card md:h-9", className)}>
        <span className="text-muted-foreground">{label}:</span>
        <SelectValue>{current?.label}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function SortSelect({ locale, value, options, onChange, className }: { locale: Locale; value: string; options: FilterOption[]; onChange: (value: string) => void; className?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={tableText(locale).sort} className={cn("h-9 w-40 shrink-0 bg-card", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// --- Tab chính (loại), số đếm nhỏ cạnh nhãn.

export function SegmentedTabs({ label, value, options, onChange }: { label: string; value: string; options: (FilterOption & { count?: number })[]; onChange: (value: string) => void }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex h-10 shrink-0 items-center gap-0.5 border border-border bg-card p-1">
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className={cn("inline-flex h-full cursor-pointer items-center gap-1.5 rounded-md px-3 text-ui font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50", isActive ? "bg-primary-light text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}
          >
            {option.label}
            {option.count !== undefined && <span className={cn("text-meta tabular-nums", isActive ? "text-primary/80" : "text-muted-foreground/80")}>{option.count.toLocaleString()}</span>}
          </button>
        );
      })}
    </div>
  );
}

// --- Ô chọn có tìm, chia nhóm (chặng lộ trình / chủ đề phỏng vấn).

export type ComboGroup = { heading: string; options: (FilterOption & { count?: number })[] };

export function GroupCombobox({ locale, label, value, allLabel, groups, onChange, className }: { locale: Locale; label: string; value: string; allLabel: string; groups: ComboGroup[]; onChange: (value: string) => void; className?: string }) {
  const text = tableText(locale);
  const [isOpen, setOpen] = useState(false);
  const current = groups.flatMap((group) => group.options).find((option) => option.value === value);
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <PopoverPrimitive.Root open={isOpen} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <Button variant="outline" size="sm" role="combobox" aria-expanded={isOpen} aria-label={label} className={cn("w-56 shrink-0 justify-between font-normal", !current && "text-muted-foreground", className)}>
          <span className="truncate">{current?.label ?? allLabel}</span>
          <ChevronsUpDown className="opacity-60" aria-hidden />
        </Button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="start" sideOffset={4} className="z-50 w-72 border border-border bg-popover text-popover-foreground shadow-popover outline-none">
          <Command>
            <CommandInput placeholder={text.pick} />
            <CommandList>
              <CommandEmpty>{text.nothingFound}</CommandEmpty>
              <CommandGroup>
                <CommandItem value={`__all ${allLabel}`} data-checked={!current} onSelect={() => pick("all")}>
                  {allLabel}
                </CommandItem>
              </CommandGroup>
              {groups.map((group) =>
                group.options.length ? (
                  <CommandGroup key={group.heading} heading={group.heading}>
                    {group.options.map((option) => (
                      <CommandItem key={option.value} value={`${option.label} ${option.value}`} data-checked={option.value === value} onSelect={() => pick(option.value)}>
                        <span className="truncate">{option.label}</span>
                        {option.count !== undefined && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{option.count}</span>}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : null,
              )}
            </CommandList>
          </Command>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

// --- Chip bộ lọc đang bật, bấm × để bỏ từng cái.

export type ActiveFilter = { key: string; label: string; onRemove: () => void };

export function FilterChips({ locale, filters, onClearAll }: { locale: Locale; filters: ActiveFilter[]; onClearAll: () => void }) {
  const text = tableText(locale);
  if (!filters.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {filters.map((filter) => (
        <span key={filter.key} className="inline-flex h-7 items-center gap-1 border border-border bg-card pr-0.5 pl-2.5 text-meta text-foreground">
          {filter.label}
          <button type="button" onClick={filter.onRemove} aria-label={text.removeFilter(filter.label)} className="flex size-6 cursor-pointer items-center justify-center text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            <X className="size-3.5" aria-hidden />
          </button>
        </span>
      ))}
      <Button variant="ghost" size="xs" className="h-7 text-meta text-muted-foreground" onClick={onClearAll}>
        {text.clearAll}
      </Button>
    </div>
  );
}

// --- Dòng chờ trong thân bảng (đầu bảng giữ nguyên) và trạng thái rỗng.

export function SkeletonRows({ rows = 8, columns }: { rows?: number; columns: number }) {
  return Array.from({ length: rows }, (_, row) => (
    <TableRow key={row} aria-hidden className="hover:bg-transparent">
      {Array.from({ length: columns }, (_, column) => (
        <TableCell key={column} className={cn("py-3.5", column === 0 && "pl-5")}>
          <Skeleton className={cn("h-4", column === 1 ? "w-3/4" : "w-16")} />
        </TableCell>
      ))}
    </TableRow>
  ));
}

export function EmptyRow({ locale, columns, message, onClear }: { locale: Locale; columns: number; message?: ReactNode; onClear?: () => void }) {
  const text = tableText(locale);
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={columns} className="py-14 text-center whitespace-normal">
        <p className="text-ui font-semibold text-foreground">{text.noResults}</p>
        <p className="mt-1 text-meta text-muted-foreground">{message ?? text.noResultsHint}</p>
        {onClear && (
          <Button variant="outline" size="sm" className="mt-4" onClick={onClear}>
            {text.clearFilters}
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

// --- Chân bảng: "Hiển thị 1–50 / 685", số dòng mỗi trang (cả "Tất cả"), số trang có "…" và trước / sau.

export function TablePagination({ locale, page, size, shown, total, onPage, onSize }: { locale: Locale; page: number; size: PageSize; shown: number; total: number; onPage: (page: number) => void; onSize: (size: PageSize) => void }) {
  const text = tableText(locale);
  const count = pageCount(total, size);
  const range = visibleRange(page, size, shown, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex items-center gap-3">
        <span className="text-meta text-muted-foreground tabular-nums" aria-live="polite">
          {text.showing(range.from, range.to, range.total)}
        </span>
        <Select value={String(size)} onValueChange={(value) => onSize(value === ALL_ROWS ? ALL_ROWS : Number(value))}>
          <SelectTrigger aria-label={text.rowsPerPage} className="h-9 w-[5.5rem] bg-card tabular-nums">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZES.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option}
              </SelectItem>
            ))}
            <SelectItem value={ALL_ROWS}>{text.all}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {count > 1 && (
        <nav aria-label={text.pagination} className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={text.previous} title={text.previous}>
            <ChevronLeft aria-hidden />
          </Button>
          {pageRange(page, count).map((item, index) =>
            item === "gap" ? (
              <span key={`gap-${index}`} aria-hidden className="flex size-9 items-center justify-center text-muted-foreground">
                …
              </span>
            ) : (
              <Button
                key={item}
                variant={item === page ? "outline" : "ghost"}
                size="icon-sm"
                aria-label={text.page(item)}
                aria-current={item === page ? "page" : undefined}
                onClick={() => onPage(item)}
                className={cn("min-w-9 w-auto px-2 tabular-nums", item === page && "border-primary bg-primary-light text-primary hover:bg-primary-light hover:text-primary")}
              >
                {item}
              </Button>
            ),
          )}
          <Button variant="outline" size="icon-sm" disabled={page >= count} onClick={() => onPage(page + 1)} aria-label={text.next} title={text.next}>
            <ChevronRight aria-hidden />
          </Button>
        </nav>
      )}
    </div>
  );
}

// Chân bảng có trang / cỡ trong URL (?page=&size=), như bảng Người dùng: sang trang là một bước Back, đổi cỡ về trang 1.
// Chỉ hiện khi có dòng.
export function UrlTablePagination({ locale, paging, shown, total, setParams, defaults }: { locale: Locale; paging: Paging; shown: number; total: number; setParams: (patch: ParamPatch, mode?: HistoryMode, defaults?: Record<string, string>) => void; defaults: Record<string, string> }) {
  if (total <= 0) return null;
  return <TablePagination locale={locale} page={paging.page} size={paging.size} shown={shown} total={total} onPage={(next) => setParams({ page: next }, "push", defaults)} onSize={(next) => setParams({ size: next, page: null }, "push", defaults)} />;
}
