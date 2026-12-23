import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LevelPicker, LevelReveal } from "./level-dial";

const needle = (html: string) => Number(/--turn:(-?[\d.]+)deg/.exec(html)?.[1]);
const active = (html: string) => [...html.matchAll(/<g [^>]*data-active="true"[^>]*>.*?<text[^>]*>([^<]+)</g)].map((match) => match[1]);

describe("level dial", () => {
  it("Given a score of the 20-question test, Then the needle points at it on a half circle and its level is the lit one", () => {
    const html = renderToStaticMarkup(<LevelReveal level="middle" score={63} />);
    expect(needle(html)).toBeCloseTo(63 * 1.8 - 90, 1);
    expect(active(html)).toEqual(["Middle"]);
    expect(html).toContain(">75<");
  });

  it("Given the 8-question estimate, Then the dial shows no 0–100 marks, because there is no such score", () => {
    const html = renderToStaticMarkup(<LevelReveal level="junior" />);
    expect(needle(html)).toBeLessThan(0);
    expect(active(html)).toEqual(["Junior"]);
    expect(html).not.toContain(">75<");
  });

  it("Given the start screen, Then three real buttons, one pressed, and only its note is read out", () => {
    const html = renderToStaticMarkup(<LevelPicker locale="vi" />);
    expect(html.match(/aria-pressed="(true|false)"/g)).toHaveLength(3);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/<p [^>]*aria-hidden="false"/g)).toHaveLength(1);
  });
});
