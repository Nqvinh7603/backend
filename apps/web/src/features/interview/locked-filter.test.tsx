import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QuestionCard } from "./deck";
import { QuizScreen } from "./quiz-screen";
import { SkimScreen } from "./skim-screen";
import { interviewStrings } from "./strings";

const me = vi.hoisted(() => ({ current: { user: null as object | null, isLoading: false } }));
vi.mock("@/features/auth/current-user", async (original) => ({ ...(await original<object>()), useCurrentUser: () => me.current }));

// Ngoài Next, Link bỏ dấu / cuối địa chỉ.
const card = (slug: string, more: Partial<QuestionCard> = {}): QuestionCard => ({ id: slug, title: slug, level: "mid", access: "pro", topic: "java-core", href: `/interview/java-core/${slug}/`, ...more });
const max = { max: true as const };

describe.each([
  ["Lướt nhanh", SkimScreen, "skim"],
  ["Trắc nghiệm", QuizScreen, "quiz"],
] as const)("%s when nothing in the filter can be opened", (_, Screen, key) => {
  const render = (questions: QuestionCard[], locale: "vi" | "en" = "vi") => renderToStaticMarkup(<Screen locale={locale} questions={questions} topics={[]} />);
  beforeEach(() => {
    me.current = { user: null, isLoading: false };
  });

  it("says how many open with Pro, leaves Pro Max ones out of the count, and links to the plans once", () => {
    const html = render([card("a"), card("b"), card("c", max)]);
    expect(html).toContain("2 câu ở đây mở khi có Pro<");
    expect(html.match(/href="\/pro\/?"/g)).toHaveLength(1);
    expect(html).not.toContain(interviewStrings("vi")[key].proOnly(3));
    expect(html).not.toContain(interviewStrings("vi")[key].nothing);
  });

  it("speaks English on the English page", () => {
    const html = render([card("a")], "en");
    expect(html).toContain("1 question here opens with Pro<");
    expect(html).toMatch(/href="\/en\/pro\/?"/);
  });

  it("Given only Pro Max questions, Then it offers Pro Max", () => {
    const html = render([card("a", max)]);
    expect(html).toContain("1 câu ở đây mở khi có Pro Max<");
    expect(html).toMatch(/href="\/pro\/?#pro-max"/);
  });

  it("Given no question at all, Then the plain line and no offer", () => {
    const html = render([]);
    expect(html).toContain(interviewStrings("vi")[key].nothing);
    expect(html).not.toMatch(/href="\/pro/);
  });

  it("Given /api/me has not answered, Then no offer yet", () => {
    me.current = { user: null, isLoading: true };
    expect(render([card("a")])).not.toMatch(/href="\/pro/);
  });

  it("Given some free questions, Then the small line stays and there is no offer card", () => {
    const html = render([card("free", { access: "free" }), card("a")]);
    expect(html).toContain(interviewStrings("vi")[key].proOnly(1));
    expect(html).not.toContain("locked-filter-title");
  });
});
