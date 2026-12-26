import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { QuestionCard } from "./deck";
import { InterviewScreen } from "./interview-screen";
import { practiceAreas, practiceCards } from "./practice-deck";
import { carryIndex } from "./practice-store";
import { QuizScreen } from "./quiz-screen";
import { ReviewScreen } from "./review-screen";
import { SkimScreen } from "./skim-screen";
import { interviewStrings } from "./strings";

const card = (topic: string, slug: string, more: Partial<QuestionCard> = {}): QuestionCard => ({ id: `kb-${slug}`, title: slug, level: "junior", access: "free", topic, href: `/interview/${topic}/${slug}/`, ...more });
const extended = { extended: true as const };
// Câu mở rộng đứng đầu, để màn nào quên lọc thì lộ ngay ở câu đầu tiên.
const cards = [
  card("devops", "k8s-operator", extended),
  card("devops", "docker-image"),
  card("devops", "aws-vpc", { ...extended, level: "senior" }),
  card("ai-llm", "rag-basics", extended),
  card("behavioral", "introduce-yourself"),
  card("automation-testing", "selenium-waits", extended),
];
const topic = (id: string, questionCount: number, coreCount: number) => ({ id, title: id, questionCount, coreCount });
const areas = practiceAreas(
  [
    { id: "devops-security", title: "DevOps & Cloud", coreCount: 1, topics: [topic("devops", 3, 1)] },
    { id: "ai-soft-skills", title: "AI & soft skills", coreCount: 1, topics: [topic("ai-llm", 1, 0), topic("behavioral", 1, 1)] },
    { id: "qa", title: "Tester & QA", coreCount: 0, topics: [topic("automation-testing", 1, 0)] },
  ],
  "Mở rộng",
);
const titles = (area: string, level: Parameters<typeof practiceCards>[3] = "all") => practiceCards(cards, areas, area, level).map((item) => item.title);

describe("practiceAreas", () => {
  it("lists the groups, then one entry per topic with extended questions; an all-extended group is not repeated", () => {
    expect(areas.map((area) => area.id)).toEqual(["devops-security", "ai-soft-skills", "qa", "extended:devops", "extended:ai-llm"]);
    expect(areas.find((area) => area.id === "extended:devops")?.label).toBe("Mở rộng: devops");
  });
});

describe("practiceCards", () => {
  it("Given no topic chosen, Then only common questions", () => {
    expect(titles("all")).toEqual(["docker-image", "introduce-yourself"]);
  });

  it("Given a group with both tiers, Then only its common questions", () => {
    expect(titles("devops-security")).toEqual(["docker-image"]);
    expect(titles("ai-soft-skills")).toEqual(["introduce-yourself"]);
  });

  it("Given an extended topic, Then only its extended questions", () => {
    expect(titles("extended:devops")).toEqual(["k8s-operator", "aws-vpc"]);
    expect(titles("extended:ai-llm")).toEqual(["rag-basics"]);
  });

  it("Given a group that is extended as a whole, Then its questions", () => {
    expect(titles("qa")).toEqual(["selenium-waits"]);
  });

  it("Given a level with no common question left, Then nothing, not extended ones instead", () => {
    expect(titles("devops-security", "senior")).toEqual([]);
    expect(titles("extended:devops", "senior")).toEqual(["aws-vpc"]);
  });
});

describe("carryIndex", () => {
  it("Given a position saved in the full deck, Then it lands on the same question, or the next common one", () => {
    const deck = practiceCards(cards, areas, "all", "all");
    expect([0, 1, 2, 4, cards.length].map((index) => deck[carryIndex(cards, deck, index)]?.title)).toEqual(["docker-image", "docker-image", "introduce-yourself", "introduce-yourself", undefined]);
  });
});

describe("practice screens before anything is chosen", () => {
  const text = interviewStrings("vi");

  it("Lướt nhanh opens on a common question and counts only those", () => {
    const html = renderToStaticMarkup(<SkimScreen locale="vi" questions={cards} topics={areas} />);
    expect(html).toContain(text.skim.counter(1, 2));
    expect(html).toContain("docker-image");
    expect(html).not.toContain("k8s-operator");
  });

  it("Trắc nghiệm counts only common questions", () => {
    expect(renderToStaticMarkup(<QuizScreen locale="vi" questions={cards} topics={areas} />)).toContain(text.quiz.counter(1, 2));
  });

  it("Phỏng vấn thử draws only from common questions", () => {
    expect(renderToStaticMarkup(<InterviewScreen locale="vi" questions={cards} topicTitles={{}} areas={areas} />)).toContain(text.available(2));
  });

  it("Ôn lại still counts every question, extended ones included", () => {
    expect(renderToStaticMarkup(<ReviewScreen locale="vi" questions={cards} topics={areas} />)).toContain(text.review.start(cards.length));
  });
});
