import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UserMenu } from "./user-menu";

const session = vi.hoisted(() => ({ value: { user: null as object | null, realUser: null, isLoading: true }, pathname: "/vi/pro" }));
vi.mock("@/features/auth/current-user", () => ({ useCurrentUser: () => session.value, signOut: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => session.pathname }));

const labels = { signIn: "Đăng nhập", signUp: "Đăng ký miễn phí", signUpShort: "Đăng ký", signOut: "Đăng xuất", loginHref: "/login/", signupHref: "/signup/" };
const render = () => renderToStaticMarkup(<UserMenu locale="vi" labels={labels} />);

// 24/12/2026: khách thấy ô tròn xám, rồi hai nút hiện ra khi /api/me về và đẩy đầu trang (CLS 0,009 ở mọi trang).
describe("top bar for guests", () => {
  beforeEach(() => {
    session.value = { user: null, realUser: null, isLoading: true };
    session.pathname = "/vi/pro";
  });

  it("Given the page HTML before /api/me answers, Then the sign-up and sign-in links are already there, for guests only", () => {
    const html = render();
    expect(html).toContain('href="/signup/?next=%2Fpro%2F"');
    expect(html).toContain('href="/login/?next=%2Fpro%2F"');
    expect(html).toMatch(/class="[^"]*\bguest-only\b[^"]*"><a/);
  });

  it("Given a browser where a member was signed in last time, Then a grey avatar holds the place, hidden for guests", () => {
    expect(render()).toMatch(/class="hide-for-guests [^"]*\bsize-9\b/);
  });

  it("Given the browser path, Then the same links as in the server HTML", () => {
    const server = render();
    session.pathname = "/pro/";
    expect(render()).toBe(server);
  });

  it("Given /api/me says nobody is signed in, Then the links stay for everyone and the grey avatar is gone", () => {
    session.value = { user: null, realUser: null, isLoading: false };
    const html = render();
    expect(html).toContain('href="/signup/?next=%2Fpro%2F"');
    expect(html).not.toContain("guest-only");
    expect(html).not.toContain("hide-for-guests");
  });
});
