"use client";

import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import type { Locale } from "@/lib/i18n";
import { useFromRoadmap } from "@/features/learn/from-roadmap";
import { cn } from "@/lib/utils";
import { COLUMN_SPLIT, readSplit, ROW_SPLIT, SPLIT_KEYS, splitFromKey, splitFromPointer, writeSplit, type SplitBounds } from "./split-size";
import { workspaceStrings } from "./strings";
import { enterWorkspaceSidebar } from "./workspace-state";

export type PaneTab = "statement" | "help" | "submissions";
export type ConsoleTab = "tests" | "result";
type MobileView = "statement" | "code" | "result";

export type WorkspaceNav = {
  listHref: string;
  // Mặc định là "danh sách bài"; bài tập của một bài học thì dẫn về bài học đó.
  listLabel?: string;
  position: string;
  prev?: { href: string; title: string };
  next?: { href: string; title: string };
  // Dùng thay cho cả thanh khi người làm mở bài từ Lộ trình (?from=roadmap).
  roadmap?: WorkspaceNav;
};

type Props = {
  locale: Locale;
  nav: WorkspaceNav;
  panes: Record<PaneTab, ReactNode>;
  // Tab đang mở ở cột đề, khi component cha giữ: màn nào dựng khung này hai lần (lúc chờ API và lúc có dữ liệu, như
  // practice-workspace.tsx) truyền xuống để tab người dùng vừa bấm không bật về "Đề bài" khi dữ liệu về.
  paneTab?: PaneTab;
  onPaneTab?: (tab: PaneTab) => void;
  submissionsCount?: number;
  editorBar: ReactNode;
  editor: ReactNode;
  consoleTab: ConsoleTab;
  onConsoleTab: (tab: ConsoleTab) => void;
  tests: ReactNode;
  result: ReactNode;
  resultMark?: "pass" | "fail" | null;
  footerStatus?: ReactNode;
  actions: ReactNode;
  onRun: () => void;
  onSubmit: () => void;
  // Đổi số này (sau mỗi lần chạy) để điện thoại tự chuyển sang khung Kết quả.
  resultVersion: number;
};

// Khung làm bài dùng chung cho Java và SQL: cao đúng một màn hình dưới header của site (không cuộn cả trang).
// Từ lg: trái là đề (tab Đề bài / Gợi ý & lời giải / Bài nộp), phải là editor trên, console dưới (tab Test case / Kết quả,
// nút Chạy / Nộp ở góc phải dưới). Hai vạch chia kéo được (chuột, chạm, bàn phím), kích thước nhớ theo trình duyệt.
// Dưới lg: một khung một lúc, chuyển bằng thanh Đề bài / Code / Kết quả. Sidebar của site tự thu gọn (workspace-state.ts).
export function ExerciseWorkspace(props: Props) {
  const isFromRoadmap = useFromRoadmap();
  const nav = (isFromRoadmap && props.nav.roadmap) || props.nav;
  const { locale, panes, consoleTab, onConsoleTab, onRun, onSubmit, resultVersion } = props;
  const text = workspaceStrings(locale);
  const root = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const [ownTab, setOwnTab] = useState<PaneTab>("statement");
  const tab = props.paneTab ?? ownTab;
  const setTab = props.onPaneTab ?? setOwnTab;
  const [mobile, setMobile] = useState<MobileView>("statement");
  const [columns, setColumns] = useStoredSplit(SPLIT_KEYS.columns, COLUMN_SPLIT);
  const [rows, setRows] = useStoredSplit(SPLIT_KEYS.rows, ROW_SPLIT);
  const [dragging, setDragging] = useState(false);
  const shortcuts = useRef({ onRun, onSubmit });
  useEffect(() => {
    shortcuts.current = { onRun, onSubmit };
  });

  // Sidebar của site: thu gọn khi vào, nhớ lựa chọn riêng của màn làm bài, trả lại khi rời.
  useLayoutEffect(() => {
    const html = document.documentElement;
    const session = enterWorkspaceSidebar(html, safeLocalStorage());
    const observer = new MutationObserver(() => session.toggled(html.dataset.sidebar === "collapsed"));
    observer.observe(html, {
      attributes: true,
      attributeFilter: ["data-sidebar"],
    });
    return () => {
      observer.disconnect();
      session.leave();
    };
  }, []);

  // ⌘/Ctrl + Enter chạy, thêm Shift là nộp, ở bất cứ đâu trong trang. Editor tự xử lý ⌘ + Enter của nó (defaultPrevented).
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey) || event.defaultPrevented || event.altKey) return;
      event.preventDefault();
      if (event.shiftKey) shortcuts.current.onSubmit();
      else shortcuts.current.onRun();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const [seenVersion, setSeenVersion] = useState(resultVersion);
  if (seenVersion !== resultVersion) {
    setSeenVersion(resultVersion);
    if (mobile === "code") setMobile("result");
  }

  const style = {
    "--ws-left": `${columns}%`,
    "--ws-top": `${rows}%`,
  } as CSSProperties;

  return (
    <div ref={root} data-workspace="" style={style} className={cn("flex min-h-0 flex-1 flex-col bg-background lg:flex-row", dragging && "cursor-grabbing select-none")}>
      <div role="tablist" aria-label={text.mobileLabel} className="grid h-11 shrink-0 grid-cols-3 border-b border-border px-2 py-1 lg:hidden">
        {(["statement", "code", "result"] as const).map((view) => (
          <button
            key={view}
            type="button"
            role="tab"
            aria-selected={mobile === view}
            onClick={() => setMobile(view)}
            className={cn("rounded-lg text-ui font-semibold transition-colors", mobile === view ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {text.mobile[view]}
          </button>
        ))}
      </div>

      <section aria-label={text.tabsLabel} className={cn("min-h-0 min-w-0 flex-col lg:flex lg:shrink-0 lg:grow-0 lg:basis-[var(--ws-left)]", mobile === "statement" ? "flex flex-1" : "hidden")}>
        <div className="flex h-10 shrink-0 items-center gap-1 border-b border-border pr-1.5 pl-2">
          <Link href={nav.listHref} className="inline-flex h-8 min-w-0 items-center gap-1.5 rounded-lg px-2 text-ui font-semibold text-foreground transition-colors hover:bg-item-hover">
            <ArrowLeft className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{nav.listLabel ?? text.list}</span>
          </Link>
          <span className="ml-auto min-w-0 truncate pr-1 text-meta whitespace-nowrap text-muted-foreground tabular-nums">{nav.position}</span>
          <NavArrow href={nav.prev?.href} label={nav.prev ? `${text.prev}: ${nav.prev.title}` : text.prev} rel="prev">
            <ChevronLeft className="size-4" />
          </NavArrow>
          <NavArrow href={nav.next?.href} label={nav.next ? `${text.next}: ${nav.next.title}` : text.next} rel="next">
            <ChevronRight className="size-4" />
          </NavArrow>
        </div>
        <TabBar
          label={text.tabsLabel}
          idPrefix="ws-pane"
          value={tab}
          onChange={setTab}
          items={[
            { value: "statement", label: text.tabs.statement },
            { value: "help", label: text.tabs.help },
            {
              value: "submissions",
              label: text.tabs.submissions,
              count: props.submissionsCount,
            },
          ]}
        />
        {(["statement", "help", "submissions"] as const).map((value) => (
          <div key={value} id={`ws-pane-${value}`} role="tabpanel" aria-labelledby={`ws-pane-${value}-tab`} hidden={tab !== value} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="px-4 py-5 sm:px-6">{panes[value]}</div>
          </div>
        ))}
      </section>

      <Splitter orientation="vertical" container={root} value={columns} bounds={COLUMN_SPLIT} storageKey={SPLIT_KEYS.columns} onChange={setColumns} onDragging={setDragging} label={text.resizeColumns} />

      <div ref={right} className={cn("min-h-0 min-w-0 flex-1 flex-col", mobile === "statement" ? "hidden lg:flex" : "flex")}>
        <div className={cn("min-h-0 flex-col bg-card lg:flex lg:shrink-0 lg:grow-0 lg:basis-[var(--ws-top)]", mobile === "code" ? "flex flex-1" : "hidden")}>
          <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-muted pr-1.5 pl-3.5">{props.editorBar}</div>
          <div className="min-h-0 flex-1">{props.editor}</div>
        </div>

        <Splitter orientation="horizontal" container={right} value={rows} bounds={ROW_SPLIT} storageKey={SPLIT_KEYS.rows} onChange={setRows} onDragging={setDragging} label={text.resizeRows} />

        <section aria-label={text.consoleLabel} className={cn("flex min-h-0 flex-col border-border lg:flex-1 max-lg:border-t", mobile === "code" ? "flex-none" : "flex-1")}>
          <div className={cn(mobile === "code" && "max-lg:hidden")}>
            <TabBar
              label={text.consoleLabel}
              idPrefix="ws-console"
              value={consoleTab}
              onChange={onConsoleTab}
              items={[
                { value: "tests", label: text.console.tests },
                {
                  value: "result",
                  label: text.console.result,
                  mark: props.resultMark ?? null,
                },
              ]}
            />
          </div>
          <div id={`ws-console-${consoleTab}`} role="tabpanel" aria-labelledby={`ws-console-${consoleTab}-tab`} className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", mobile === "code" && "max-lg:hidden")}>
            {consoleTab === "tests" ? props.tests : props.result}
          </div>
          <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1 border-t border-border px-3 py-1.5">
            <div className="mr-auto min-w-0 text-meta text-muted-foreground" aria-live="polite">
              {props.footerStatus ?? <span className="hidden xl:inline">{text.shortcuts}</span>}
            </div>
            <div className="flex gap-2">{props.actions}</div>
          </div>
        </section>
      </div>
    </div>
  );
}

function NavArrow({ href, label, rel, children }: { href?: string; label: string; rel: "prev" | "next"; children: ReactNode }) {
  const className = "inline-flex size-8 items-center justify-center text-muted-foreground";
  if (!href)
    return (
      <span className={cn(className, "opacity-40")} aria-hidden="true">
        {children}
      </span>
    );
  return (
    <Link href={href} rel={rel} aria-label={label} title={label} className={cn(className, "rounded-lg transition-colors hover:bg-item-hover hover:text-foreground")}>
      {children}
    </Link>
  );
}

type TabItem<T extends string> = {
  value: T;
  label: string;
  count?: number;
  mark?: "pass" | "fail" | null;
};

// Thanh tab gạch chân (cùng kiểu tab gạch dưới của site), mũi tên trái / phải chuyển tab.
export function TabBar<T extends string>({ label, idPrefix, value, onChange, items }: { label: string; idPrefix: string; value: T; onChange: (value: T) => void; items: TabItem<T>[] }) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const index = items.findIndex((item) => item.value === value);
    const next = items[(index + (event.key === "ArrowRight" ? 1 : items.length - 1)) % items.length];
    onChange(next.value);
    document.getElementById(`${idPrefix}-${next.value}-tab`)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex h-10 shrink-0 items-stretch gap-1 overflow-x-auto border-b border-border px-2 scrollbar-clean">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            id={`${idPrefix}-${item.value}-tab`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`${idPrefix}-${item.value}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            className={cn(
              "relative inline-flex items-center gap-1.5 px-2.5 text-ui whitespace-nowrap transition-colors after:absolute after:inset-x-2 after:bottom-0 after:h-0.5",
              active ? "font-semibold text-foreground after:bg-primary" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.mark && <span className={cn("size-1.5 rounded-full", item.mark === "pass" ? "bg-success" : "bg-destructive")} aria-hidden="true" />}
            {item.label}
            {item.count ? <span className="text-meta text-muted-foreground tabular-nums">{item.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

type SplitterProps = {
  orientation: "vertical" | "horizontal";
  container: RefObject<HTMLDivElement | null>;
  value: number;
  bounds: SplitBounds;
  storageKey: string;
  onChange: (value: number, saved?: boolean) => void;
  onDragging: (dragging: boolean) => void;
  label: string;
};

// Vạch chia kéo được: role="separator" có giá trị, nhận chuột / chạm (pointer capture) và bàn phím; nhấp đúp về mặc định.
function Splitter({ orientation, container, value, bounds, storageKey, onChange, onDragging, label }: SplitterProps) {
  const vertical = orientation === "vertical";
  const save = (next: number) => onChange(writeSplit(safeLocalStorage(), storageKey, next, bounds), true);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const rect = container.current?.getBoundingClientRect();
    if (!rect) return;
    onChange(splitFromPointer(vertical ? event.clientX - rect.left : event.clientY - rect.top, vertical ? rect.width : rect.height, bounds));
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={bounds.min}
      aria-valuemax={bounds.max}
      title={label}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        onDragging(true);
      }}
      onPointerMove={move}
      onPointerUp={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        event.currentTarget.releasePointerCapture(event.pointerId);
        onDragging(false);
        save(value);
      }}
      onPointerCancel={() => onDragging(false)}
      onDoubleClick={() => save(bounds.fallback)}
      onKeyDown={(event) => {
        const next = splitFromKey(value, event.key, event.shiftKey, orientation, bounds);
        if (next === null) return;
        event.preventDefault();
        save(next);
      }}
      className={cn(
        "group relative hidden shrink-0 touch-none bg-border outline-none lg:block",
        vertical ? "w-px cursor-col-resize" : "h-px cursor-row-resize",
        // Vùng bắt chuột rộng 9px, vạch hiện 1px; rê chuột / focus thì vạch đậm lên màu nhấn.
        vertical ? "before:absolute before:inset-y-0 before:-left-1 before:w-[9px]" : "before:absolute before:inset-x-0 before:-top-1 before:h-[9px]",
        "after:absolute after:bg-primary after:opacity-0 after:transition-opacity hover:after:opacity-100 focus-visible:after:opacity-100",
        vertical ? "after:inset-y-0 after:-left-px after:w-[3px]" : "after:inset-x-0 after:-top-px after:h-[3px]",
      )}
      style={{ zIndex: 5 }}
    />
  );
}

// Kích thước đã lưu đọc qua useSyncExternalStore (HTML dựng sẵn dùng mặc định, trình duyệt đọc localStorage khi gắn);
// trong lúc kéo giữ giá trị tạm, thả ra thì ghi và báo cho mọi khung đang mở.
const splitListeners = new Set<() => void>();
function subscribeSplit(listener: () => void) {
  splitListeners.add(listener);
  return () => splitListeners.delete(listener);
}

function useStoredSplit(key: string, bounds: SplitBounds) {
  const stored = useSyncExternalStore(
    subscribeSplit,
    () => readSplit(safeLocalStorage(), key, bounds),
    () => bounds.fallback,
  );
  const [live, setLive] = useState<number | null>(null);
  const set = (value: number, saved?: boolean) => {
    if (saved) {
      setLive(null);
      splitListeners.forEach((listener) => listener());
    } else setLive(value);
  };
  return [live ?? stored, set] as const;
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
