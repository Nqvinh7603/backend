import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomeHeroActions } from "./home-start";

const session = vi.hoisted(() => ({ value: { user: null as { id: number } | null, isLoading: false } }));
vi.mock("@/features/auth/current-user", () => ({ useCurrentUser: () => session.value }));

const render = (hasQuick = true) => renderToStaticMarkup(<HomeHeroActions locale="vi" hasQuick={hasQuick} />);
const firstLink = (html: string) => /href="([^"]+)"/.exec(html)?.[1];

describe("home hero buttons", () => {
  beforeEach(() => {
    session.value = { user: null, isLoading: false };
  });

  it("Given a guest, Then the main button opens the no-login test, the second link opens the job-ad page, and neither asks for an account", () => {
    const html = render();
    expect(firstLink(html)).toMatch(/^\/level-test\/quick/);
    expect(html).toMatch(/href="\/jd\/?"/);
    expect(html).not.toMatch(/\/(login|signup)/);
  });

  it("Given no quick test, Then the main button still leads to a page a guest can open", () => {
    expect(firstLink(render(false))).toMatch(/^\/level-test\/?$/);
  });

  // Hero chỉ khách thấy (.guest-only ở trang chủ). Hàng nút từng đổi sang bản thành viên thấp hơn ngay khi /api/me về, một khung hình
  // trước khi hero bị ẩn: sơ đồ bên dưới nhảy 120px (CLS 0,09 ở 390px). Nay hàng nút không phụ thuộc phiên.
  it("Given the session resolves to a member, Then the row is unchanged, so the hero keeps its height until CSS hides it", () => {
    const guest = render();
    session.value = { user: { id: 1 }, isLoading: false };
    expect(render()).toBe(guest);
    session.value = { user: null, isLoading: true };
    expect(render()).toBe(guest);
  });
});
