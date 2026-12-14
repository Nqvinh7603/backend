import { describe, expect, it } from "vitest";
import { DESCRIPTION_PROSE, entersEditOnClick, NO_EDIT_SELECTOR } from "./description";

// Phần tử giả đủ dùng cho closest(): một chuỗi thẻ từ nút được bấm lên tới gốc mô tả (test chạy trên Node, không có DOM).
function element(...tagsFromTargetUp: string[]) {
  return {
    closest: (selector: string) => {
      const wanted = selector.split(",").map((item) => item.trim());
      return tagsFromTargetUp.find((tag) => wanted.includes(tag)) ?? null;
    },
  };
}

describe("board card description", () => {
  it("Given a click on plain description text, Then it enters edit mode", () => {
    expect(entersEditOnClick(element("p", "div"), "")).toBe(true);
    expect(entersEditOnClick(element("strong", "li", "ul", "div"), "")).toBe(true);
  });

  it("Given a click on a link (or text inside a link), Then it only follows the link and does not enter edit mode", () => {
    expect(entersEditOnClick(element("a", "p", "div"), "")).toBe(false);
    expect(entersEditOnClick(element("strong", "a", "li", "ul", "div"), "")).toBe(false);
  });

  it("Given a click inside a code block, inline code or a table, Then it does not enter edit mode", () => {
    expect(entersEditOnClick(element("code", "pre", "div"), "")).toBe(false);
    expect(entersEditOnClick(element("pre", "div"), "")).toBe(false);
    expect(entersEditOnClick(element("code", "p", "div"), "")).toBe(false);
    expect(entersEditOnClick(element("td", "tr", "tbody", "table", "div", "div"), "")).toBe(false);
  });

  it("Given the user has just selected text, Then releasing the mouse does not enter edit mode", () => {
    expect(entersEditOnClick(element("p", "div"), "kubectl rollout undo")).toBe(false);
    expect(entersEditOnClick(null, "")).toBe(false);
  });

  it("Given the read-only styles, Then code blocks scroll inside their box and long words wrap in the column", () => {
    for (const rule of ["a", "pre", "code", "table"]) expect(NO_EDIT_SELECTOR.split(", ")).toContain(rule);
    for (const cls of ["min-w-0", "grid-cols-[minmax(0,1fr)]", "wrap-anywhere", "[&_pre]:overflow-x-auto", "[&_pre]:max-w-full", "[&_:not(pre)>code]:bg-muted"]) expect(DESCRIPTION_PROSE).toContain(cls);
    expect(DESCRIPTION_PROSE).not.toContain("[&_code]:bg-muted");
  });
});
