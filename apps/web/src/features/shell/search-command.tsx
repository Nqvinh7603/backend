"use client";

import { FileText, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

export type SearchItem = { title: string; href: string; group: string };

// Bảng lệnh tìm (phím "/" hoặc ⌘K): bài viết, chủ đề phỏng vấn, mô phỏng, bài tập đi kèm trang; ~1.500 câu hỏi phỏng vấn
// (mỗi câu một URL) tải một lần từ `moreUrl` khi mở bảng lần đầu, để trang thường không phải mang theo. Lọc ngay trên máy.
const loaded = new Map<string, Promise<SearchItem[]>>();

function loadMore(url: string) {
  let pending = loaded.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => (response.ok ? (response.json() as Promise<SearchItem[]>) : []))
      .catch(() => []);
    loaded.set(url, pending);
  }
  return pending;
}

export function SearchCommand({ items, moreUrl, placeholder, label }: { items: SearchItem[]; moreUrl?: string; placeholder: string; label: string }) {
  const [isOpen, setOpen] = useState(false);
  const [more, setMore] = useState<SearchItem[]>([]);
  const router = useRouter();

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
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "/" || (event.key === "k" && (event.metaKey || event.ctrlKey))) {
        event.preventDefault();
        setOpen(true);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const all = more.length ? [...items, ...more] : items;
  const groups = [...new Set(all.map((item) => item.group))];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-9 w-72 cursor-pointer items-center gap-2 border border-border bg-card px-3 text-[14px] text-muted-foreground transition-colors hover:bg-item-hover md:flex"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">{placeholder}</span>
        <kbd className="border border-border px-1.5 font-sans text-xs">/</kbd>
      </button>
      <button type="button" onClick={() => setOpen(true)} aria-label={label} className="flex size-10 cursor-pointer items-center justify-center text-muted-foreground hover:bg-item-hover md:hidden">
        <Search className="size-5" />
      </button>
      <CommandDialog open={isOpen} onOpenChange={setOpen} title={label} description={placeholder}>
        {/* CommandDialog của shadcn bản này không tự bọc <Command>: thiếu nó thì ô nhập không có store của cmdk và trang sập. */}
        <Command>
        <CommandInput placeholder={placeholder} />
        <CommandList>
          <CommandEmpty>—</CommandEmpty>
          {groups.map((group) => (
            <CommandGroup key={group} heading={group}>
              {all
                .filter((item) => item.group === group)
                .map((item) => (
                  <CommandItem
                    key={item.href}
                    value={`${item.title} ${item.href}`}
                    onSelect={() => {
                      setOpen(false);
                      router.push(item.href);
                    }}
                  >
                    <FileText />
                    {item.title}
                  </CommandItem>
                ))}
            </CommandGroup>
          ))}
        </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
