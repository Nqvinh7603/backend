import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isGated } from "@/features/access/gate";
import { mentorStages } from "./stages";

const LOGOS = path.join(process.cwd(), "public/icons/logos");
// Bề ngang vừa điện thoại 390px (xem stages.ts).
const LINE_MAX = 40;
const CURSOR_LINE_MAX = 31;

describe.each(["vi", "en"] as const)("mentorStages(%s)", (locale) => {
  const stages = mentorStages(locale);

  it("Given twelve weeks, Then six parts of two weeks cover them without a gap", () => {
    expect(stages.map(({ weeks }) => weeks.split("–").map(Number))).toEqual([[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12]]);
  });

  it("Given each part, Then it says what is covered in four lines, what you have at the end and where to try for free", () => {
    for (const { title, points, end, free } of stages) {
      expect(points).toHaveLength(4);
      for (const text of [title, ...points, end, free.label]) expect(text.trim().length).toBeGreaterThan(3);
    }
  });

  it("Given the free link of a part, Then a guest can open it", () => {
    for (const { free } of stages) {
      expect(free.path).toMatch(/^\/.+\/$/);
      expect(isGated(free.path)).toBe(false);
      expect(isGated(`/en${free.path}`)).toBe(false);
    }
  });

  it("Given a logo name, Then the file exists", () => {
    for (const logo of stages.flatMap(({ logos }) => logos)) expect(fs.existsSync(path.join(LOGOS, `${logo}.svg`)), logo).toBe(true);
  });

  it("Given the shared sheet, Then every line fits a phone, the marked words are on the mentor's line and the two cursors are apart", () => {
    for (const { weeks, sheet } of stages) {
      expect(Math.max(...sheet.code.map((line) => line.length)), weeks).toBeLessThanOrEqual(LINE_MAX);
      for (const line of [sheet.mentorAt, sheet.youAt]) expect(sheet.code[line].length, weeks).toBeLessThanOrEqual(CURSOR_LINE_MAX);
      expect(sheet.mark, weeks).not.toBe("");
      expect(sheet.code[sheet.mentorAt], weeks).toContain(sheet.mark);
      expect(sheet.mentorAt, weeks).not.toBe(sheet.youAt);
      if (sheet.outAt !== undefined) expect(sheet.outAt, weeks).toBeLessThan(sheet.code.length);
    }
  });
});

it("Given both languages, Then the parts match in weeks, logos and links", () => {
  const shape = (locale: "vi" | "en") => mentorStages(locale).map(({ weeks, logos, art, free }) => ({ weeks, logos, art, path: free.path }));
  expect(shape("en")).toEqual(shape("vi"));
});
