import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PostSignupCard } from "./signup-card";

const session = vi.hoisted(() => ({ value: { user: null as { id: number } | null, isLoading: false } }));
vi.mock("@/features/auth/current-user", () => ({ useCurrentUser: () => session.value }));
vi.mock("next/navigation", () => ({ usePathname: () => "/posts/kafka-lag/" }));

const render = (topic?: string) => renderToStaticMarkup(<PostSignupCard locale="vi" topic={topic} questions={3} hasQuick />);

describe("sign-up card at the end of a free post", () => {
  beforeEach(() => {
    session.value = { user: null, isLoading: false };
  });

  it("Given a guest, Then one button signs up and comes back to this post", () => {
    const html = render("Kafka");
    expect(html).toContain(`next=${encodeURIComponent("/posts/kafka-lag/")}`);
    expect(html).toContain("Kafka");
    expect(html.match(/data-slot="button"/g)).toHaveLength(1);
  });

  it("Given a post without interview questions, Then the card makes no claim about any", () => {
    expect(render()).not.toContain("3 câu");
  });

  it("Given a member, Then nothing is drawn", () => {
    session.value = { user: { id: 1 }, isLoading: false };
    expect(render("Kafka")).toBe("");
  });

  it("Given the session is not known yet, Then the card is in the HTML but hidden from returning members", () => {
    session.value = { user: null, isLoading: true };
    expect(render("Kafka")).toContain('class="guest-only"');
  });
});
