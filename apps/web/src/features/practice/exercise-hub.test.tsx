import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HubHero, KindCardView, KindPanel, ProStrip, type HubModel } from "./exercise-hub";
import { kindCard, lockedByKind, lockedCount, type HubItem, type KindInput, type Viewer } from "./hub-model";

const item = (slug: string, patch: Partial<HubItem> = {}): HubItem => ({ slug, title: `Bài ${slug}`, href: `/practice/${slug}/`, access: "free", status: "todo", track: "java", difficulty: "easy", minutes: 10, preview: { file: "Main.java", lines: ["public class Main {", "}"], code: true }, ...patch });
const code = (viewer: Viewer): KindInput => ({ key: "code", items: [item("a", { status: viewer === "guest" ? "todo" : "done" }), item("b"), item("c", { access: "pro_only" })] });
const model = (viewer: Viewer | null, inputs: KindInput[]): HubModel => ({ viewer, cards: inputs.map((input) => kindCard(input, viewer ?? "guest")), locked: viewer ? lockedCount(inputs, viewer) : 0, lockedKinds: viewer ? lockedByKind(inputs, viewer) : [], entry: null });
// Thẻ (hàng tab) + đầu danh sách của loại đó (câu dẫn, miễn phí / Pro, nút làm tiếp).
const card = (m: HubModel) => renderToStaticMarkup(<><KindCardView locale="vi" card={m.cards[0]} href="#practice" isActive={false} /><KindPanel locale="vi" card={m.cards[0]} viewer={m.viewer} /></>);
const hero = (m: HubModel) => renderToStaticMarkup(<HubHero locale="vi" model={m} title="Bài tập" lead="Luyện code" />);

describe("Bài tập hub", () => {
  it("Given a guest, Then the card shows count + free marker + Bắt đầu, no progress, and the hero asks to log in", () => {
    const m = model("guest", [code("guest")]);
    const html = card(m);
    expect(html).toContain('<span class="tt-number">3</span>');
    expect(html).toContain("2 bài miễn phí");
    expect(html).toContain("Bắt đầu");
    expect(html).not.toContain("Đã xong");
    const top = hero(m);
    expect(top).toContain("Bài a");
    expect(top).toContain("Đăng nhập để lưu tiến độ");
    // next/link bỏ "/" cuối khi không có next.config (trailingSlash): chỉ kiểm đường dẫn và ref.
    expect(top).toMatch(/href="\/pro\/?\?ref=exercises"/);
  });

  it("Given a free member with progress, Then the card shows done/total, Làm tiếp to the next exercise, and the hero offers Mở bằng Pro", () => {
    const m = model("member", [code("member")]);
    const html = card(m);
    expect(html).toContain("Đã xong 1/3");
    expect(html).toContain("Làm tiếp");
    expect(html).toMatch(/href="\/practice\/b\/?"/);
    const top = hero(m);
    expect(top).toContain("Bài b");
    expect(top).toContain("Đã xong 1/3 bài");
    expect(top).toContain("Mở bằng Pro");
  });

  it("Given a Pro member, Then no tier marker and no Pro upsell anywhere", () => {
    const m = model("pro", [code("pro")]);
    expect(card(m)).not.toContain("miễn phí");
    const top = hero(m);
    expect(top).not.toContain("Mở bằng Pro");
    expect(top).toContain("public");
  });

  it("Given a gated kind still loading, Then the card keeps its place with no action button", () => {
    const m = model("member", [{ key: "review-pr", items: null }]);
    const html = card(m);
    expect(html).toContain("Review PR");
    expect(html).not.toContain("Bắt đầu");
  });

  it("Given the session is not known yet, Then the hero renders placeholders only (same box, no guessed exercise)", () => {
    const top = hero(model(null, [code("guest")]));
    expect(top).not.toContain("Bài a");
    expect(top).toContain("animate-pulse");
  });
});

describe("Bài tập hub: Pro strip", () => {
  const strip = (m: HubModel) => renderToStaticMarkup(<ProStrip locale="vi" model={m} />);
  it("Given a free member and a known 7-day price, Then the strip lists the real locked count and the price, linking to /pro/?ref=exercises", () => {
    const html = strip({ ...model("member", [code("member")]), entry: { priceVnd: 19000, days: 7 } });
    expect(html).toContain("Mở 1 bài code với Pro");
    expect(html).toContain("19k/7 ngày");
    expect(html).toMatch(/href="\/pro\/?\?ref=exercises"/);
  });

  it("Given the price is unknown, Then the strip still offers Pro without a made-up price", () => {
    const html = strip(model("guest", [code("guest")]));
    expect(html).toContain("Mở 1 bài code với Pro");
    expect(html).not.toContain("ngày");
  });

  it("Given a Pro member, Then the same box shows a neutral line and no offer", () => {
    const html = strip(model("pro", [code("pro")]));
    expect(html).toContain("Bạn đang có Pro: mở toàn bộ 3 bài");
    expect(html).not.toContain("/pro/");
  });

  it("Given the session is not known yet, Then the box is reserved but empty", () => {
    expect(strip(model(null, [code("guest")]))).toContain("h-16");
  });
});
