import { localePath, type Locale } from "@/lib/i18n";
import { automationTesting } from "./content/automation-testing";
import { database } from "./content/database";
import { dockerDevops } from "./content/docker-devops";
import { javaConcurrency } from "./content/java-concurrency";
import { javaCore } from "./content/java-core";
import { spring } from "./content/spring";
import { systemDesign } from "./content/system-design";
import type { Art, LocalArt, LocalBlock, LocalNotebook, LocalPage, LocalTreeNode, Notebook, NotebookPage, T, TreeNode, WrittenPage } from "./types";

// Bảy cuốn theo thứ tự học (automation-testing thêm 14/12/2026) (id ổn định: URL, mã sản phẩm NOTEBOOK_<ID>).
export const NOTEBOOKS: readonly Notebook[] = [javaCore, javaConcurrency, database, spring, systemDesign, dockerDevops, automationTesting];

// Mua cả bộ (mọi cuốn, kể cả cuốn ra sau), mua một lần dùng trọn đời.
export const NOTEBOOK_COMBO = { id: "all", priceVnd: 99_000 } as const;

// Bản xem trước (người chưa mua): trang đã viết đầu tiên mở FREE_BLOCKS khối đầu; còn lại chỉ số + tiêu đề.
export const FREE_BLOCKS = 3;

const BY_ID = new Map(NOTEBOOKS.map((notebook) => [notebook.id, notebook]));

export function isNotebookId(id: string) {
  return BY_ID.has(id);
}

export const isWritten = (page: NotebookPage): page is WrittenPage => !page.soon;

export function notebookHref(locale: Locale, id?: string, page?: string) {
  return localePath(locale, `/notebooks/${id ? `${id}/` : ""}${page ? `#${page}` : ""}`);
}

// Mã sản phẩm cho luồng đơn hàng VietQR/SePay sẵn có (TODO(notebook-purchase), làm ở PR API sau): NOTEBOOK_JAVA_CORE…, NOTEBOOK_ALL.
export function notebookProductCode(id: string) {
  return `NOTEBOOK_${id.toUpperCase().replace(/-/g, "_")}`;
}

export function formatVnd(amount: number, locale: Locale) {
  return locale === "vi" ? `${amount.toLocaleString("vi-VN")} ₫` : `${amount.toLocaleString("en-US")} VND`;
}

// Sổ tay dạy nền cho một chủ đề Phỏng vấn: cuốn + trang đã viết đầu tiên khớp chủ đề (trang chưa viết thì không dẫn tới).
export function notebookForTopic(topic: string): { notebook: Notebook; page: WrittenPage } | undefined {
  for (const notebook of NOTEBOOKS) {
    const page = notebook.pages.filter(isWritten).find((item) => item.topics.includes(topic));
    if (page) return { notebook, page };
  }
  return undefined;
}

const text = (value: T, locale: Locale) => (typeof value === "string" ? value : value[locale]);
const maybe = (value: T | undefined, locale: Locale) => (value === undefined ? undefined : text(value, locale));

const localNode = (node: TreeNode, locale: Locale): LocalTreeNode => ({
  label: text(node.label, locale),
  note: maybe(node.note, locale),
  children: node.children?.map((child) => localNode(child, locale)),
});

function localArt(art: Art, locale: Locale): LocalArt {
  switch (art.kind) {
    case "table":
      return {
        kind: "table",
        head: art.head.map((cell) => text(cell, locale)),
        rows: art.rows.map((row) => row.map((cell) => text(cell, locale))),
      };
    case "code":
      return {
        kind: "code",
        lines: art.lines.map((line) => ({
          code: line.code,
          note: maybe(line.note, locale),
        })),
      };
    case "flow":
      return {
        kind: "flow",
        steps: art.steps.map((step) => text(step, locale)),
      };
    case "layers":
      return {
        kind: "layers",
        items: art.items.map((item) => ({
          label: text(item.label, locale),
          note: maybe(item.note, locale),
        })),
      };
    case "compare":
      return {
        kind: "compare",
        sides: art.sides.map((side) => ({ name: text(side.name, locale), items: side.items.map((item) => text(item, locale)) })),
      };
    case "tree":
      return { kind: "tree", root: localNode(art.root, locale) };
    case "lanes":
      return {
        kind: "lanes",
        lanes: art.lanes.map((lane) => text(lane, locale)),
        steps: art.steps.map((step) => ({ ...step, text: text(step.text, locale) })),
      };
    case "slots":
      return {
        kind: "slots",
        rows: art.rows.map((row) => ({ label: text(row.label, locale), items: row.items.map((item) => text(item, locale)) })),
      };
    case "bars":
      return {
        kind: "bars",
        bars: art.bars.map((bar) => ({ label: text(bar.label, locale), value: bar.value, show: text(bar.show, locale) })),
      };
  }
}

// preview = người chưa mua. Khối khoá chỉ còn id, số, tiêu đề: chữ, bảng, code của nó không bao giờ vào HTML / RSC
// (cắt ở dữ liệu trên server, không ẩn bằng CSS; test preview.test.ts giữ). Chân trang (câu hỏi, Ôn nhanh) cũng bỏ.
export function localNotebook(notebook: Notebook, locale: Locale, { preview = false } = {}): LocalNotebook {
  const firstWritten = notebook.pages.findIndex(isWritten);
  const pages: LocalPage[] = notebook.pages.map((page, index) => {
    const base = {
      id: page.id,
      index,
      title: text(page.title, locale),
      topics: page.topics,
    };
    if (!isWritten(page)) return { ...base, soon: true, blocks: [], questions: [], recall: [] };
    const openCount = !preview ? page.blocks.length : index === firstWritten ? FREE_BLOCKS : 0;
    const blocks: LocalBlock[] = page.blocks.map((block, blockIndex) => {
      const head = {
        id: block.id,
        number: blockIndex + 1,
        title: text(block.title, locale),
      };
      if (blockIndex >= openCount) return { ...head, locked: true };
      return {
        ...head,
        key: text(block.key, locale),
        points: block.points.map((point) => text(point, locale)),
        hook: maybe(block.hook, locale),
        art: block.art && localArt(block.art, locale),
        wide: block.wide,
      };
    });
    const isOpen = openCount === page.blocks.length;
    return {
      ...base,
      soon: false,
      picture: page.picture,
      blocks,
      questions: isOpen
        ? page.questions.map((item) => ({
            q: text(item.q, locale),
            a: text(item.a, locale),
            href: item.question && localePath(locale, `/interview/${item.question.topic}/${item.question.slug}/`),
          }))
        : [],
      recall: isOpen ? page.recall.map((line) => text(line, locale)) : [],
    };
  });
  return {
    id: notebook.id,
    title: notebook.title[locale],
    summary: notebook.summary[locale],
    priceVnd: notebook.priceVnd,
    pages,
    locale,
    preview,
  };
}

export function getNotebook(locale: Locale, id: string, options?: { preview?: boolean }): LocalNotebook | undefined {
  const notebook = BY_ID.get(id);
  return notebook && localNotebook(notebook, locale, options);
}
