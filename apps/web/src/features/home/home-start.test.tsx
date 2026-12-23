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

  it("Given a member, Then the main button opens the AI interview as before", () => {
    session.value = { user: { id: 1 }, isLoading: false };
    expect(firstLink(render())).toMatch(/^\/interview\/ai/);
  });
});
