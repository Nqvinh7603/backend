"use client";

import { LockKeyhole, Plus, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { StackItem } from "./document";
import type { ProjectStrings } from "./strings";
import { TechLogo, techName } from "./tech-logo";
import { GROUP_ORDER, hasQuestions, techById, TECHS } from "./techs";

// Mảnh giao diện dùng chung của Hồ sơ dự án.

export function Bar({ value, max, className }: { value: number; max: number; className?: string }) {
  const percent = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <span className={cn("block h-1.5 w-full bg-muted", className)} aria-hidden="true">
      <span className="block h-full bg-primary" style={{ width: `${percent}%` }} />
    </span>
  );
}

// Dải mời Pro: ổ khoá, một câu, một nút. Khung kẻ tóc như mọi khung khác (không nền màu).
export function ProBanner({ title, lead, locale, t, className, hasAction = true }: { title: string; lead: string; locale: Locale; t: ProjectStrings; className?: string; hasAction?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-3 border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between", className)}>
      <div className="flex min-w-0 items-start gap-3">
        <LockKeyhole className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-ui font-semibold text-foreground">{title}</p>
          <p className="text-desc text-muted-foreground">{lead}</p>
        </div>
      </div>
      {hasAction && (
        <Link href={localePath(locale, "/me/pro/")} className={cn(buttonVariants(), "w-full sm:w-auto")}>
          {t.seePro}
        </Link>
      )}
    </div>
  );
}

// Chip một công nghệ: logo, tên, phiên bản nhạt; nút × để bỏ (khi sửa được). `title` là nơi tìm thấy trong file.
export function TechChip({ item, sources, onRemove, t }: { item: StackItem; sources?: string[]; onRemove?: () => void; t: ProjectStrings }) {
  const name = techName(item.id);
  return (
    <span className={cn("inline-flex h-8 max-w-full items-center gap-1.5 border border-border bg-card pl-2.5 text-tag text-foreground", onRemove ? "pr-1" : "pr-2.5")} title={sources?.join("\n")}>
      <TechLogo id={item.id} size={14} />
      <span className="truncate">
        {name}
        {item.ver && <span className="text-muted-foreground"> {item.ver}</span>}
      </span>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={t.removeTech(name)} className="grid size-6 shrink-0 place-items-center text-muted-foreground hover:bg-item-hover hover:text-foreground">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

// Chip theo nhóm (Framework, Dữ liệu…) rồi dòng "Không có câu hỏi riêng" cho công nghệ không có câu nào, rồi nút thêm.
export function StackGroups({ stack, sources, onRemove, onAdd, t, editable = true }: { stack: StackItem[]; sources?: Record<string, string[]>; onRemove: (id: string) => void; onAdd: (id: string) => void; t: ProjectStrings; editable?: boolean }) {
  const mapped = stack.filter((item) => hasQuestions(item.id));
  const unmapped = stack.filter((item) => !hasQuestions(item.id));
  const groups = GROUP_ORDER.map((group) => ({ group, items: mapped.filter((item) => techById(item.id)?.group === group) })).filter((entry) => entry.items.length > 0);
  return (
    <div className="grid gap-4">
      {groups.map(({ group, items }) => (
        <div key={group} className="grid gap-2">
          <p className="text-label text-muted-foreground">{t.groups[group]}</p>
          <div className="flex flex-wrap gap-2">
            {items.map((item) => (
              <TechChip key={item.id} item={item} sources={sources?.[item.id]} onRemove={editable ? () => onRemove(item.id) : undefined} t={t} />
            ))}
          </div>
        </div>
      ))}
      {unmapped.length > 0 && (
        <div className="grid gap-2">
          <p className="text-label text-muted-foreground">{t.noQuestions}</p>
          <p className="text-desc text-muted-foreground">{unmapped.map((item) => techName(item.id)).join(", ")}</p>
        </div>
      )}
      {editable && (
        <div>
          <AddTech exclude={stack.map((item) => item.id)} onAdd={onAdd} t={t} />
        </div>
      )}
    </div>
  );
}

export function AddTech({ exclude, onAdd, t }: { exclude: string[]; onAdd: (id: string) => void; t: ProjectStrings }) {
  const [open, setOpen] = useState(false);
  const options = useMemo(() => TECHS.filter((tech) => !exclude.includes(tech.id)), [exclude]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex h-8 items-center gap-1.5 border border-dashed border-border-strong px-2.5 text-tag text-muted-foreground hover:bg-item-hover hover:text-foreground">
          <Plus className="size-3.5" aria-hidden="true" />
          {t.addTech}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0">
        <Command>
          <CommandInput placeholder={t.searchTech} />
          <CommandList>
            <CommandEmpty>{t.noTech}</CommandEmpty>
            {GROUP_ORDER.map((group) => {
              const items = options.filter((tech) => tech.group === group);
              if (items.length === 0) return null;
              return (
                <CommandGroup key={group} heading={t.groups[group]}>
                  {items.map((tech) => (
                    <CommandItem
                      key={tech.id}
                      value={`${tech.name} ${tech.id}`}
                      onSelect={() => {
                        onAdd(tech.id);
                        setOpen(false);
                      }}
                    >
                      <TechLogo id={tech.id} size={16} />
                      {tech.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// Dải logo gọn của một hồ sơ: tối đa `max` công nghệ, còn lại "+n". Công nghệ có câu hỏi riêng đứng trước; dải chỉ có
// logo thì bỏ logo trùng (Spring Boot và Spring Web cùng một lá) để nhận ra stack bằng mắt.
export function stripOrder(stack: string[], dedupeLogos: boolean) {
  const ordered = [...stack].sort((a, b) => Number(hasQuestions(b)) - Number(hasQuestions(a)) || Number(Boolean(techById(b)?.logo)) - Number(Boolean(techById(a)?.logo)));
  if (!dedupeLogos) return ordered;
  const seen = new Set<string>();
  return ordered.filter((id) => {
    const mark = techById(id)?.logo ?? id;
    if (seen.has(mark)) return false;
    seen.add(mark);
    return true;
  });
}

export function StackStrip({ stack, max = 6, size = 18, withNames }: { stack: string[]; max?: number; size?: number; withNames?: boolean }) {
  const ordered = stripOrder(stack, !withNames);
  const shown = ordered.slice(0, max);
  const more = stack.length - shown.length;
  return (
    <span className={cn("flex flex-wrap items-center gap-y-2", withNames ? "gap-x-3" : "gap-x-2")}>
      {shown.map((id) =>
        withNames ? (
          <span key={id} className="inline-flex items-center gap-1.5 text-tag text-foreground">
            <TechLogo id={id} size={14} />
            {techName(id)}
          </span>
        ) : (
          <span key={id} title={techName(id)} className="inline-flex">
            <TechLogo id={id} size={size} />
          </span>
        ),
      )}
      {more > 0 && <span className="text-meta text-muted-foreground">+{more}</span>}
    </span>
  );
}
