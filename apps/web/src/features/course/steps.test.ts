import { expect, test } from "vitest";
import { splitSteps, stepOfHash, stepOfParam } from "./steps";

const headings = [
  { id: "mot", text: "Một", depth: 2 as const },
  { id: "con", text: "Con", depth: 3 as const },
  { id: "hai", text: "Hai", depth: 2 as const },
];
const html = '<p>Mở đầu</p><h2 id="mot">Một</h2><h3 id="con">Con</h3><h2 id="hai">Hai</h2><p>x</p>';

test("each H2 is a step, and the opening stays with the first one", () => {
  const steps = splitSteps(html, headings);
  expect(steps.map((step) => step.title)).toEqual(["Một", "Hai"]);
  expect(steps[0].html).toBe('<p>Mở đầu</p><h2 id="mot">Một</h2><h3 id="con">Con</h3>');
  expect(steps.map((step) => step.html).join("")).toBe(html);
});

test("a chapter that opens with an H2 or has none loses nothing", () => {
  expect(splitSteps('<h2 id="mot">Một</h2>', headings.slice(0, 1))).toHaveLength(1);
  expect(splitSteps("<p>Chỉ chữ</p>", [])).toEqual([{ id: "", title: "", html: "<p>Chỉ chữ</p>" }]);
});

test("an anchor opens the step that holds it", () => {
  const steps = splitSteps(html, headings);
  expect(["", "#hai", "#con", "#la", "#%"].map((hash) => stepOfHash(steps, hash))).toEqual([0, 1, 0, 0, 0]);
});

test("the part number in the address is read safely", () => {
  expect([null, "", "1", "2", "3", "99", "0", "-4", "x"].map((value) => stepOfParam(value, 3))).toEqual([0, 0, 0, 1, 2, 2, 0, 0, 0]);
});
