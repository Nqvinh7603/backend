import { describe, expect, test } from "vitest";
import { wideBlocks } from "./notebook-sheet";
import { NOTEBOOKS, localNotebook } from "./catalog";
import type { LocalBlock } from "./types";

const block = (id: string, options: Partial<{ locked: boolean; wide: boolean }> = {}) => ({ id, ...options }) as unknown as LocalBlock;

describe("wideBlocks", () => {
  test("Given an odd open block before the locked ones, Then it takes the whole row", () => {
    const wide = wideBlocks([block("a"), block("b"), block("c"), block("d", { locked: true }), block("e", { locked: true })]);
    expect([...wide]).toEqual(["c"]);
  });

  test("Given a preview of any notebook, Then no row pairs an open block with a locked one", () => {
    for (const book of NOTEBOOKS)
      for (const page of localNotebook(book, "vi", { preview: true }).pages) {
        if (!("blocks" in page) || !page.blocks) continue;
        const wide = wideBlocks(page.blocks);
        let row: LocalBlock[] = [];
        for (const item of page.blocks) {
          if (wide.has(item.id)) {
            expect(row, `${book.id}/${page.id}: half row before ${item.id}`).toHaveLength(0);
            continue;
          }
          row.push(item);
          if (row.length < 2) continue;
          expect(Boolean(row[0].locked), `${book.id}/${page.id}: ${row[0].id} + ${row[1].id}`).toBe(Boolean(row[1].locked));
          row = [];
        }
        expect(row, `${book.id}/${page.id}: half row at the end`).toHaveLength(0);
      }
  });
});
