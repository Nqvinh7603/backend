import { expect, test } from "vitest";
import { readingMinutes, splitSteps, stepOfHash, stepOfParam } from "./steps";

const headings = [
  { id: "mot", text: "Một", depth: 2 as const },
  { id: "con", text: "Con", depth: 3 as const },
  { id: "hai", text: "Hai x", depth: 2 as const },
];
const html = '<p>Mở đầu</p><h2 id="mot">Một</h2><h3 id="con">Con</h3><h2 id="hai">Hai <code>x</code></h2><p>x</p>';

test("Given a chapter, Then each H2 is a lesson, and the chapter's opening comes before the first lesson's title", () => {
  const steps = splitSteps(html, headings);
  expect(steps.map(({ id, title, opening, heading, html: body }) => [id, title, opening, heading, body])).toEqual([
    ["mot", "Một", "<p>Mở đầu</p>", "Một", '<h3 id="con">Con</h3>'],
    ["hai", "Hai x", "", "Hai <code>x</code>", "<p>x</p>"],
  ]);
});

test("Given a chapter that opens with an H2, has none, or does not match its headings, Then nothing is lost", () => {
  expect(splitSteps('<h2 id="mot">Một</h2><p>a</p>', headings.slice(0, 1))).toMatchObject([{ opening: "", heading: "Một", html: "<p>a</p>" }]);
  expect(splitSteps("<p>Chỉ chữ</p>", [])).toMatchObject([{ id: "", title: "", opening: "", heading: "", html: "<p>Chỉ chữ</p>" }]);
  expect(splitSteps(html, headings.slice(0, 1))).toMatchObject([{ id: "mot", heading: "", html }]);
});

test("Given a lesson, Then its minutes come from words and code, not from markup, drawings or attributes", () => {
  expect(readingMinutes("")).toBe(1);
  expect(readingMinutes(`<p>${"chữ ".repeat(660)}</p>`)).toBe(3);
  expect(readingMinutes(`<div data-query="${"a > b ".repeat(500)}"><svg><text>${"nhãn ".repeat(500)}</text></svg><p>một</p></div>`)).toBe(1);
});

test("an anchor opens the lesson that holds it", () => {
  const steps = splitSteps(html, headings);
  expect(["", "#hai", "#con", "#la", "#%"].map((hash) => stepOfHash(steps, hash))).toEqual([0, 1, 0, 0, 0]);
});

test("the lesson number in the address is read safely", () => {
  expect([null, "", "1", "2", "3", "99", "0", "-4", "x"].map((value) => stepOfParam(value, 3))).toEqual([0, 0, 0, 1, 2, 2, 0, 0, 0]);
});
