import { describe, expect, it } from "vitest";
import { pickNextUp, type NextUpJava, type NextUpLab, type NextUpSql } from "./next-up";

const java = (status: NextUpJava["status"][]): NextUpJava[] => status.map((value, index) => ({ slug: `j${index}`, title: `J${index}`, status: value }));
const sql = (solved: boolean[]): NextUpSql[] => solved.map((value, index) => ({ slug: `s${index}`, title: `S${index}`, solved: value }));
const labs = (done: [number, number][]): NextUpLab[] => done.map(([d, total], index) => ({ slug: `l${index}`, title: `L${index}`, done: d, total }));

describe("thẻ Tiếp tục", () => {
  it("Given một bài Java đang làm và một lab tick dở, When chọn, Then bài Java đang làm trước", () => {
    expect(pickNextUp({ java: java(["done", "todo", "attempted"]), sql: sql([false]), labs: labs([[2, 5]]) })).toEqual({ track: "java", slug: "j2", title: "J2", started: true });
  });

  it("Given không bài Java nào dở nhưng một lab tick dở, When chọn, Then lab đó", () => {
    expect(pickNextUp({ java: java(["todo"]), sql: sql([false]), labs: labs([[0, 3], [3, 3], [1, 4]]) })).toMatchObject({ track: "lab", slug: "l2", started: true });
  });

  it("Given chưa làm gì (khách, trạng thái chưa tải), When chọn, Then bài Java đầu tiên", () => {
    expect(pickNextUp({ java: java([undefined, undefined]), sql: sql([false]), labs: labs([[0, 3]]) })).toMatchObject({ track: "java", slug: "j0", started: false });
  });

  it("Given Java xong hết, When chọn, Then bài SQL chưa đúng đầu tiên, rồi lab chưa xong", () => {
    expect(pickNextUp({ java: java(["done"]), sql: sql([true, false]), labs: labs([[0, 3]]) })).toMatchObject({ track: "sql", slug: "s1" });
    expect(pickNextUp({ java: java(["done"]), sql: sql([true]), labs: labs([[3, 3], [0, 2]]) })).toMatchObject({ track: "lab", slug: "l1", started: false });
  });

  it("Given mọi bài đã xong (lab không có bước thì bỏ qua), When chọn, Then null", () => {
    expect(pickNextUp({ java: java(["done"]), sql: sql([true]), labs: labs([[3, 3], [0, 0]]) })).toBeNull();
    expect(pickNextUp({ java: [], sql: [], labs: [] })).toBeNull();
  });
});
