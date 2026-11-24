"use client";

import { FileText, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

export type SearchItem = { title: string; href: string; group: string };

// Bảng lệnh tìm bài (phím "/" hoặc ⌘K). Danh sách bài đi kèm trang, lọc ngay trên máy.
export function SearchCommand({ items, placeholder, label }: { items: SearchItem[]; placeholder: string; label: string }) {
  const [isOpen, setOpen] = useState(false);
  const router = useRouter();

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

  const groups = [...new Set(items.map((item) => item.group))];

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
              {items
                .filter((item) => item.group === group)
                .map((item) => (
                  <CommandItem
                    key={item.href}
                    value={item.title}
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
