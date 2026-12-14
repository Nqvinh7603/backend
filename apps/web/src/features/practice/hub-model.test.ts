import { describe, expect, it } from "vitest";
import { heroNext, kindCard, lockedByKind, lockedCount, overall, tierOf, type HubItem } from "./hub-model";

const item = (slug: string, patch: Partial<HubItem> = {}): HubItem => ({ slug, title: slug, href: `/practice/${slug}/`, access: "free", status: "todo", track: "java", ...patch });
const items = [item("a", { status: "done" }), item("b"), item("c", { access: "pro" }), item("d", { access: "pro_only" })];

describe("exercise hub: kind card", () => {
  it("Given a guest, Then the card shows the count and free marker but no progress, and Bắt đầu goes to the first exercise", () => {
    const card = kindCard({ key: "code", items: items.map((i) => ({ ...i, status: "todo" as const })) }, "guest");
    expect(card).toMatchObject({ total: 4, done: null, action: "start", tier: { kind: "mixed", free: 2 } });
    expect(card.next?.slug).toBe("a");
  });

  it("Given a free member with one done, Then progress is 1/4 and Làm tiếp goes to the next exercise they can open", () => {
    const card = kindCard({ key: "code", items }, "member");
    expect(card).toMatchObject({ total: 4, done: 1, action: "continue" });
    expect(card.next?.slug).toBe("b");
  });

  it("Given an exercise in progress, Then it comes before new ones", () => {
    const card = kindCard({ key: "code", items: [item("a"), item("b", { status: "attempted" })] }, "member");
    expect(card.next?.slug).toBe("b");
    expect(card.action).toBe("continue");
  });

  it("Given a free member with only pro_only exercises left, Then the action is Mở bằng Pro", () => {
    const card = kindCard({ key: "aws-labs", items: [item("a", { status: "done" }), item("d", { access: "pro_only" })] }, "member");
    expect(card.next).toBeNull();
    expect(card.action).toBe("unlock");
  });

  it("Given a Pro member, Then pro_only exercises are next in line and there is no tier marker", () => {
    const card = kindCard({ key: "code", items: [item("a", { status: "done" }), item("d", { access: "pro_only" })] }, "pro");
    expect(card.next?.slug).toBe("d");
    expect(card.tier).toBeNull();
  });

  it("Given everything done, Then the action is Xem lại", () => {
    expect(kindCard({ key: "review-pr", items: [item("a", { status: "done" })] }, "pro").action).toBe("review");
  });

  it("Given the list is still loading, Then the card has no numbers to guess", () => {
    expect(kindCard({ key: "review-pr", items: null }, "member")).toMatchObject({ total: null, done: null, next: null, tier: null });
  });
});

describe("exercise hub: hero and totals", () => {
  it("Given an exercise in progress in a later kind, Then the hero picks it over a new one in the first kind", () => {
    const cards = [kindCard({ key: "code", items: [item("a")] }, "member"), kindCard({ key: "incident-labs", items: [item("x", { status: "attempted", track: "incident-labs" })] }, "member")];
    expect(heroNext(cards)?.slug).toBe("x");
  });

  it("Given a guest, Then there is no overall progress; a member gets the sum over every kind", () => {
    expect(overall([kindCard({ key: "code", items }, "guest")])).toBeNull();
    expect(overall([kindCard({ key: "code", items }, "member"), kindCard({ key: "project", items: [item("l", { status: "done" })] }, "member")])).toEqual({ done: 2, total: 5 });
  });

  it("Given a Pro member, Then nothing is locked; a member sees the non-free count", () => {
    expect(lockedCount([{ key: "code", items }], "pro")).toBe(0);
    expect(lockedCount([{ key: "code", items }], "member")).toBe(2);
  });

  it("Given all free / all paid exercises, Then the marker says Miễn phí / Pro", () => {
    expect(tierOf([item("a")], "member")).toEqual({ kind: "free" });
    expect(tierOf([item("a", { access: "pro" })], "guest")).toEqual({ kind: "pro" });
  });
});

describe("exercise hub: Pro strip counts", () => {
  const all = [item("a"), item("c", { access: "pro" }), item("d", { access: "pro_only" })];
  it("Given a member, Then each kind lists only its real locked count, in card order, and kinds with none are left out", () => {
    const inputs = [{ key: "code" as const, items: all }, { key: "review-pr" as const, items: [item("r")] }, { key: "aws-labs" as const, items: [item("x", { access: "pro_only" })] }, { key: "project" as const, items: null }];
    expect(lockedByKind(inputs, "member")).toEqual([{ key: "code", count: 2 }, { key: "aws-labs", count: 1 }]);
  });

  it("Given a Pro member, Then nothing is locked", () => {
    expect(lockedByKind([{ key: "code", items: all }], "pro")).toEqual([]);
  });
});
