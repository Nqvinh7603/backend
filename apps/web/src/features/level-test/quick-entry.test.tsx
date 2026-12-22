import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LevelTestHome } from "./level-test-home";

const session = vi.hoisted(() => ({ value: { user: null as { id: number } | null, isLoading: false, viewAs: null } }));
vi.mock("@/features/auth/current-user", () => ({ useCurrentUser: () => session.value, isProUser: () => false }));

const render = (hasQuick = true) => renderToStaticMarkup(<LevelTestHome locale="vi" quickAreas={hasQuick ? 7 : 0} />);

describe("level test entry", () => {
  beforeEach(() => {
    session.value = { user: null, isLoading: false, viewAs: null };
  });

  it("Given a guest, or a page whose session is not known yet, Then the main button opens the quick test without login", () => {
    expect(render()).toContain('href="/level-test/quick');
    session.value = { ...session.value, isLoading: true };
    expect(render()).toContain('href="/level-test/quick');
  });

  it("Given a guest, Then the page talks about 8 questions in 3 minutes, not about the 45-minute exam", () => {
    const html = render();
    expect(html).toContain("8 câu trong khoảng 3 phút");
    expect(html).toContain("cần tài khoản miễn phí");
    expect(html).not.toContain("~45 phút");
  });

  it("Given a member, Then the band still describes the two rounds", () => {
    session.value = { ...session.value, user: { id: 1 } };
    expect(render()).toContain("~45 phút cả hai vòng");
  });

  it("Given a member, Then the page is as before: the button leads to the action card, no quick test", () => {
    session.value = { ...session.value, user: { id: 1 } };
    const html = render();
    expect(html).toContain('href="#lt-start"');
    expect(html).not.toContain("/level-test/quick/");
  });

  it("Given no quick test available, Then a guest is only invited to sign up", () => {
    const html = render(false);
    expect(html).not.toContain("/level-test/quick/");
    expect(html).toContain("/signup?next=");
  });
});
