"use client";

import { FileText, LoaderCircle, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import type { Locale } from "@/lib/i18n";
import { keyOf, searchItems, type Indexed } from "./search-filter";

import type { SearchItem } from "./search-filter";
export type { SearchItem };

// Bảng lệnh tìm (phím "/" hoặc ⌘K): bài viết, chủ đề phỏng vấn, mô phỏng, bài tập đi kèm trang; ~1.500 câu hỏi phỏng vấn
// (mỗi câu một URL) tải một lần từ `moreUrl` khi mở bảng lần đầu, để trang thường không phải mang theo. Lọc ngay trên máy.
const loaded = new Map<string, Promise<SearchItem[]>>();

function loadMore(url: string) {
  let pending = loaded.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => (response.ok ? (response.json() as Promise<SearchItem[]>) : []))
      .catch(() => {
        // Lỗi mạng: lần mở sau thử lại.
        loaded.delete(url);
        return [];
      });
    loaded.set(url, pending);
  }
  return pending;
}

const noSubscribe = () => () => {};

const TEXT = {
  vi: { empty: "Không thấy kết quả. Thử từ khác, hoặc bỏ dấu.", loading: "Đang tải câu hỏi phỏng vấn…", more: (count: number) => `và ${count} kết quả khác, gõ cụ thể hơn để thu hẹp` },
  en: { empty: "No results. Try another word.", loading: "Loading interview questions…", more: (count: number) => `and ${count} more, type more to narrow down` },
};
// Mỗi nhóm hiện tối đa ngần này dòng khi đang gõ: 1.600 mục mà vẽ hết thì mỗi phím một lần render nặng (INP).
const GROUP_LIMIT = 12;

export function SearchCommand({ locale, items, moreUrl, placeholder, label }: { locale: Locale; items: SearchItem[]; moreUrl?: string; placeholder: string; label: string }) {
  const text = TEXT[locale];
  const [isOpen, setOpen] = useState(false);
  const [more, setMore] = useState<SearchItem[] | null>(null);
  const [query, setQuery] = useState("");
  // Gõ luôn mượt: danh sách lọc theo giá trị trễ (React vẽ lại khi rảnh), không chặn phím đang gõ.
  const deferred = useDeferredValue(query);
  const router = useRouter();
  // Server và lần vẽ đầu hiện "/" (giống nhau mọi máy, không lệch hydrate); trình duyệt biết hệ điều hành thì hiện ⌘K / Ctrl K.
  const shortcut = useSyncExternalStore(noSubscribe, () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"), () => "/");

  useEffect(() => {
    if (!isOpen || !moreUrl) return;
    let isCancelled = false;
    void loadMore(moreUrl).then((list) => {
      if (!isCancelled) setMore(list);
    });
    return () => {
      isCancelled = true;
    };
  }, [isOpen, moreUrl]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // ⌘K / Ctrl+K mở (hoặc đóng) ở mọi chỗ, kể cả khi đang trong ô nhập; "/" chỉ khi không gõ chữ.
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        setOpen(true);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const indexed = useMemo(() => [...items, ...(more ?? [])].map((item) => ({ ...item, key: keyOf(item) })), [items, more]);
  const groups = useMemo(() => {
    const hits = searchItems(indexed, deferred);
    const isSearching = Boolean(deferred.trim());
    const map = new Map<string, Indexed[]>();
    for (const item of hits) map.set(item.group, [...(map.get(item.group) ?? []), item]);
    return [...map].map(([group, list]) => ({ group, items: isSearching ? list.slice(0, GROUP_LIMIT) : list, hidden: isSearching ? Math.max(0, list.length - GROUP_LIMIT) : 0 }));
  }, [indexed, deferred]);
  const isLoadingMore = Boolean(moreUrl) && isOpen && more === null;

  const onOpenChange = (open: boolean) => {
    setOpen(open);
    if (!open) setQuery("");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-keyshortcuts="Meta+K Control+K /"
        className="hidden h-9 w-72 cursor-pointer items-center gap-2 border border-border bg-card px-3 text-ui text-muted-foreground transition-colors outline-none hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 md:flex"
      >
        <Search className="size-4" />
        <span className="flex-1 truncate text-left">{placeholder}</span>
        <kbd className="border border-border px-1.5 font-sans text-xs">{shortcut}</kbd>
      </button>
      <button type="button" onClick={() => setOpen(true)} aria-label={label} title={label} className="flex size-10 cursor-pointer items-center justify-center text-muted-foreground outline-none hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 md:hidden">
        <Search className="size-5" />
      </button>
      <CommandDialog open={isOpen} onOpenChange={onOpenChange} title={label} description={placeholder}>
        {/* CommandDialog của shadcn bản này không tự bọc <Command>: thiếu nó thì ô nhập không có store của cmdk và trang sập.
            shouldFilter={false}: lọc ở searchItems (không dấu, giới hạn mỗi nhóm), cmdk chỉ lo phím mũi tên và Enter. */}
        <Command shouldFilter={false}>
          <CommandInput placeholder={placeholder} value={query} onValueChange={setQuery} />
          <CommandList>
            {!isLoadingMore && <CommandEmpty>{text.empty}</CommandEmpty>}
            {groups.map((group) => (
              <CommandGroup key={group.group} heading={group.group}>
                {group.items.map((item) => (
                  <CommandItem
                    key={item.href}
                    value={item.href}
                    title={item.title}
                    onSelect={() => {
                      onOpenChange(false);
                      router.push(item.href);
                    }}
                  >
                    <FileText />
                    <span className="truncate">{item.title}</span>
                  </CommandItem>
                ))}
                {group.hidden > 0 && <p className="px-2 py-1.5 text-meta text-muted-foreground">{text.more(group.hidden)}</p>}
              </CommandGroup>
            ))}
            {isLoadingMore && (
              <p className="flex items-center gap-2 px-3 py-3 text-ui text-muted-foreground" role="status">
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                {text.loading}
              </p>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
