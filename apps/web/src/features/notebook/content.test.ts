import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { artTexts, treeNodes } from "./art-texts";
import { isWritten, localNotebook, NOTEBOOK_COMBO, NOTEBOOKS, notebookForTopic, notebookProductCode } from "./catalog";
import type { Notebook, NotebookBlock, T, TreeNode } from "./types";

// Nội dung Sổ tay (features/notebook/content): đủ vi + en, id không trùng, link câu phỏng vấn có thật, giá ở dữ liệu, và luật
// "ngắn, dễ nhớ" của chủ dự án (09/12/2026): mỗi khối một câu chốt, ≤ 3 ý, mỗi ý ≤ 12 từ (vi), Ôn nhanh ≤ 10 từ một dòng.
const INTERVIEW = path.join(__dirname, "../../../../../src/content/interview");
const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const IDS = ["java-core", "java-concurrency", "database", "spring", "system-design", "docker-devops", "automation-testing"];

const words = (text: string) => text.split(/\s+/).filter((word) => word && !/^[-–→=+·/*]$/.test(word)).length;
const vi = (value: T) => (typeof value === "string" ? value : value.vi);

const depth = (node: TreeNode): number => 1 + Math.max(0, ...(node.children ?? []).map(depth));

function texts(notebook: Notebook): T[] {
  const block = (value: NotebookBlock): T[] => [value.title, value.key, ...value.points, ...(value.hook ? [value.hook] : []), ...(value.art ? artTexts(value.art) : [])];
  return [
    notebook.title,
    notebook.summary,
    ...notebook.pages.flatMap((page) => [
      page.title,
      ...(isWritten(page) ? [...page.blocks.flatMap(block), ...page.questions.flatMap((item) => [item.q, item.a]), ...page.recall] : []),
    ]),
  ];
}

describe("notebook catalog", () => {
  it("Given the owner's catalog, Then the seven books exist in order with stable ids, prices in data and a combo", () => {
    expect(NOTEBOOKS.map((notebook) => notebook.id)).toEqual(IDS);
    expect(Object.fromEntries(NOTEBOOKS.map((notebook) => [notebook.id, notebook.priceVnd]))).toEqual({
      "java-core": 25_000,
      "java-concurrency": 19_000,
      database: 25_000,
      spring: 19_000,
      "system-design": 19_000,
      "docker-devops": 29_000,
      "automation-testing": 29_000,
    });
    expect(NOTEBOOK_COMBO.priceVnd).toBe(99_000);
    expect(notebookProductCode("java-core")).toBe("NOTEBOOK_JAVA_CORE");
  });

  it("Given an interview topic, Then it leads to the first written page that teaches it, never to a coming-soon page", () => {
    expect(notebookForTopic("collections-dsa")).toMatchObject({
      notebook: { id: "java-core" },
      page: { id: "collections" },
    });
    expect(notebookForTopic("transactions")).toMatchObject({
      notebook: { id: "database" },
      page: { id: "transactions" },
    });
    expect(notebookForTopic("spring-boot")).toMatchObject({
      notebook: { id: "spring" },
      page: { id: "ioc-di" },
    });
    expect(notebookForTopic("devops")).toMatchObject({
      notebook: { id: "docker-devops" },
      page: { id: "images-containers" },
    });
    expect(notebookForTopic("web-api")).toMatchObject({
      notebook: { id: "spring" },
      page: { id: "mvc-security" },
    });
    expect(notebookForTopic("automation-testing")).toMatchObject({
      notebook: { id: "automation-testing" },
      page: { id: "testing-basics" },
    });
    expect(notebookForTopic("no-such-topic")).toBeUndefined();
  });
});

describe.each(NOTEBOOKS.map((notebook) => [notebook.id, notebook] as const))("notebook %s", (id, notebook) => {
  const written = notebook.pages.filter(isWritten);
  const blocks = written.flatMap((page) => page.blocks);

  it("Given every text, Then it has both vi and en, and a shared (untranslated) string carries no Vietnamese", () => {
    for (const value of texts(notebook)) {
      if (typeof value === "string") {
        expect(value.trim(), id).not.toBe("");
        expect(VIETNAMESE.test(value), `shared string looks Vietnamese: ${value}`).toBe(false);
      } else {
        expect(value.vi.trim(), JSON.stringify(value)).not.toBe("");
        expect(value.en.trim(), JSON.stringify(value)).not.toBe("");
        expect(VIETNAMESE.test(value.en), `en text has Vietnamese: ${value.en}`).toBe(false);
      }
    }
  });

  it("Given page and block ids, Then none repeats within its scope and all are URL-safe", () => {
    const pages = notebook.pages.map((page) => page.id);
    expect(new Set(pages).size).toBe(pages.length);
    for (const page of written) {
      const ids = page.blocks.map((block) => block.id);
      expect(new Set(ids).size, page.id).toBe(ids.length);
    }
    for (const value of [id, ...pages, ...blocks.map((block) => block.id)]) expect(value).toMatch(/^[a-z0-9][a-z0-9-]*$/);
  });

  it("Given every page, Then the interview topics it teaches exist in vi and en", () => {
    for (const page of notebook.pages) {
      expect(page.topics.length, page.id).toBeGreaterThan(0);
      for (const topic of page.topics) for (const lang of ["vi", "en"]) expect(fs.existsSync(path.join(INTERVIEW, lang, topic, "_index.md")), `${lang}/${topic}`).toBe(true);
    }
  });

  it("Given a written page, Then it has 4–8 numbered blocks (fewer is better than padded)", () => {
    for (const page of written) {
      expect(page.blocks.length, page.id).toBeGreaterThanOrEqual(4);
      expect(page.blocks.length, page.id).toBeLessThanOrEqual(8);
    }
  });

  it("Given every block, Then a one-line takeaway, at most 3 bullets of at most 12 words each (vi), code boxes of at most 3 lines", () => {
    for (const block of blocks) {
      expect(words(vi(block.key)), `${block.id} key: ${vi(block.key)}`).toBeLessThanOrEqual(16);
      expect(block.points.length, block.id).toBeLessThanOrEqual(3);
      expect(block.points.length > 0 || block.art !== undefined || block.hook !== undefined, `${block.id} has only a takeaway`).toBe(true);
      for (const point of block.points) expect(words(vi(point)), `${block.id}: ${vi(point)}`).toBeLessThanOrEqual(12);
      if (block.art?.kind === "code") expect(block.art.lines.length, block.id).toBeLessThanOrEqual(3);
    }
  });

  it("Given a drawing, Then it stays small enough to read at a glance", () => {
    for (const page of written) expect(page.blocks.filter((block) => block.wide).length, page.id).toBeLessThanOrEqual(2);
    for (const { id: name, art } of blocks) {
      if (art?.kind === "compare") {
        for (const side of art.sides) {
          expect(side.items.length, name).toBeGreaterThanOrEqual(2);
          expect(side.items.length, name).toBeLessThanOrEqual(4);
          for (const item of side.items) expect(words(vi(item)), `${name}: ${vi(item)}`).toBeLessThanOrEqual(9);
        }
        expect(art.sides[0].items.length, name).toBe(art.sides[1].items.length);
      }
      if (art?.kind === "tree") {
        expect(treeNodes(art.root).length, name).toBeLessThanOrEqual(10);
        expect(depth(art.root), name).toBeLessThanOrEqual(3);
      }
      if (art?.kind === "lanes") {
        expect(art.steps.length, name).toBeGreaterThanOrEqual(3);
        expect(art.steps.length, name).toBeLessThanOrEqual(7);
        for (const step of art.steps) expect(words(vi(step.text)), `${name}: ${vi(step.text)}`).toBeLessThanOrEqual(9);
      }
      if (art?.kind === "slots") {
        expect(art.rows.length, name).toBeGreaterThanOrEqual(2);
        expect(art.rows.length, name).toBeLessThanOrEqual(6);
        for (const row of art.rows) expect(row.items.length, name).toBeLessThanOrEqual(5);
      }
      if (art?.kind === "bars") {
        expect(art.bars.length, name).toBeGreaterThanOrEqual(2);
        expect(art.bars.length, name).toBeLessThanOrEqual(6);
        for (const bar of art.bars) expect(bar.value, name).toBeGreaterThan(0);
      }
    }
  });

  it("Given every footer, Then 2–3 interview questions and 5–6 quick-recall lines of at most 10 words (vi)", () => {
    for (const page of written) {
      expect(page.questions.length).toBeGreaterThanOrEqual(2);
      expect(page.questions.length).toBeLessThanOrEqual(3);
      expect(page.recall.length).toBeGreaterThanOrEqual(5);
      expect(page.recall.length).toBeLessThanOrEqual(6);
      for (const line of page.recall) expect(words(vi(line)), vi(line)).toBeLessThanOrEqual(10);
    }
  });

  it("Given a linked interview question, Then the question exists in vi and en", () => {
    for (const item of written.flatMap((page) => page.questions)) {
      if (!item.question) continue;
      for (const lang of ["vi", "en"]) {
        const file = path.join(INTERVIEW, lang, item.question.topic, `${item.question.slug}.md`);
        expect(fs.existsSync(file), file).toBe(true);
      }
    }
  });
});

describe("localized notebook", () => {
  it("Given English, Then block numbers restart on every page and question links carry /en", () => {
    const notebook = localNotebook(NOTEBOOKS[0], "en");
    for (const page of notebook.pages) expect(page.blocks.map((block) => block.number)).toEqual(page.blocks.map((_, index) => index + 1));
    const first = notebook.pages.find((page) => !page.soon)!;
    expect(first.questions[0].href).toMatch(/^\/en\/interview\//);
  });
});
