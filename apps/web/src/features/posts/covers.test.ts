import { describe, expect, it } from "vitest";
import { balanceLines, coverLogos, coverSeed, coverText, coverTheme, pickCoverIcon, postCoverTheme, resolvePostCover, sharedHeads, shortenCandidates } from "./covers";

const measure = (value: string) => value.length * 10;

describe("pickCoverIcon", () => {
  it("given a frontmatter override, when picking, then it wins and bare slugs mean Simple Icons", () => {
    expect(pickCoverIcon("kafka-producer", ["kafka"], "system-design", "nginx")).toBe("si:nginx");
    expect(pickCoverIcon("kafka-producer", [], undefined, "lucide:plane")).toBe("lucide:plane");
  });

  it("given keywords in slug or tags, when picking, then the most specific technology logo is used", () => {
    expect(pickCoverIcon("kafka-vi-sao-nhanh", [], "system-design")).toBe("si:apachekafka");
    expect(pickCoverIcon("bo-nho-ao-page-cache-va-jvm", ["page-cache"], "advanced-java")).toBe("si:openjdk");
    expect(pickCoverIcon("orm-va-jpa", [], "spring")).toBe("si:hibernate");
    expect(pickCoverIcon("thiet-ke-news-feed-threads", ["kafka", "fan-out"], "system-design")).toBe("lucide:rss");
    expect(pickCoverIcon("pet-project-thuc-hanh", ["redis"], "spring")).toBe("si:redis");
  });

  it("given no keyword, when picking, then the stage fallback is used", () => {
    expect(pickCoverIcon("mang-va-chuoi-java", [], "java-basics")).toBe("lucide:coffee");
    expect(pickCoverIcon("khong-co-gi", [], undefined)).toBe("lucide:book-open");
  });
});

describe("coverText", () => {
  const titles = ["Java cơ bản: mảng và chuỗi", "Java cơ bản: toán tử, if và switch", "Kafka trong thực tế (1): số partition", "Kafka trong thực tế (2): dual write", "Cron job: biểu thức cron", "Hello"];
  const shared = sharedHeads(titles);

  it("given a head shared by several posts, when splitting, then it becomes the kicker", () => {
    expect(coverText(titles[0], shared)).toEqual({ kicker: "Java cơ bản", main: "Mảng và chuỗi" });
    expect(coverText(titles[3], shared)).toEqual({ kicker: "Kafka trong thực tế (2)", main: "Dual write" });
  });

  it("given a unique head, when splitting, then it is the main line and the rest is the sub line", () => {
    expect(coverText(titles[4], shared)).toEqual({ main: "Cron job", sub: "Biểu thức cron" });
    expect(coverText("Hello", shared)).toEqual({ main: "Hello" });
  });
});

describe("balanceLines", () => {
  it("given text that fits, when breaking, then lines are balanced rather than greedy", () => {
    expect(balanceLines("aaaa bbbb cccc dddd eeee", 150, 3, measure)).toEqual(["aaaa bbbb cccc", "dddd eeee"]);
    const lines = balanceLines("aa bb cc dd ee ff gg", 140, 2, measure);
    expect(lines).toHaveLength(2);
    expect(Math.abs(lines![0].length - lines![1].length)).toBeLessThanOrEqual(3);
  });

  it("given text that cannot fit, when breaking, then it returns undefined", () => {
    expect(balanceLines("aaaa bbbb cccc dddd", 50, 2, measure)).toBeUndefined();
    expect(balanceLines("superlongword", 50, 3, measure)).toBeUndefined();
  });
});

describe("shortenCandidates", () => {
  it("given clauses, when shortening, then trailing clauses go first and the ellipsis is last resort", () => {
    const list = shortenCandidates("index, EXPLAIN, N+1 và soft delete");
    expect(list[0]).toBe("index, EXPLAIN, N+1 và soft delete");
    expect(list).toContain("index, EXPLAIN");
    expect(list.at(-1)!.endsWith("…")).toBe(true);
  });
});

describe("postCoverTheme", () => {
  it("given a post in the messaging area, when picking the theme, then the area theme wins over the stage", () => {
    expect(postCoverTheme("system-design", "messaging")).toEqual({ bg: "#155e75", motif: "pipeline" });
  });

  it("given an area without its own theme, when picking the theme, then the stage theme is used", () => {
    expect(postCoverTheme("system-design", "system-design")).toEqual(coverTheme("system-design"));
    expect(postCoverTheme(undefined, undefined)).toEqual(coverTheme(undefined));
  });
});

describe("resolvePostCover", () => {
  it("given an off-roadmap Selenium post, when resolving its cover, then it gets the testing family, the Selenium logo and no fallback", () => {
    const spec = resolvePostCover({ slug: "test-flaky-selenium-7-nguyen-nhan", tags: ["automation-test", "selenium", "java"], area: "devops-tooling" });
    expect(spec.family?.id).toBe("testing");
    expect(spec.icon).toBe("si:selenium");
    expect(spec.logos).toEqual(["si:openjdk"]);
    expect(spec.fallback).toBe(false);
  });

  it("given an off-roadmap AWS post, when resolving its cover, then it gets the cloud family with the orange accent", () => {
    const spec = resolvePostCover({ slug: "resize-ec2-khong-downtime", tags: ["aws", "ec2"], area: "devops-tooling" });
    expect(spec.family?.id).toBe("cloud");
    expect(spec.theme.accent).toBe("#ff9900");
    expect(spec.icon).toBe("lucide:server");
  });

  it("given an off-roadmap post only known by its area, when resolving its cover, then the area family is used", () => {
    expect(resolvePostCover({ slug: "gitops-va-argo-cd", tags: ["gitops", "argo-cd", "kubernetes"], area: "devops-tooling" })).toMatchObject({ family: { id: "devops" }, icon: "si:argo", logos: ["si:kubernetes"] });
  });

  it("given a roadmap post, when resolving its cover, then the stage theme still wins and no family is set", () => {
    const spec = resolvePostCover({ slug: "kafka-vi-sao-nhanh", tags: [], stageId: "system-design", area: "system-design" });
    expect(spec.theme).toEqual(coverTheme("system-design"));
    expect(spec.family).toBeUndefined();
  });

  it("given a post with no stage, area or keyword, when resolving its cover, then it is flagged as the generic fallback", () => {
    expect(resolvePostCover({ slug: "khong-co-gi", tags: [] }).fallback).toBe(true);
  });
});

describe("coverLogos and coverSeed", () => {
  it("given tags, when picking secondary logos, then only real logos other than the main one are kept, at most two, ignoring prototype keys", () => {
    expect(coverLogos(["constructor", "docker", "spring-boot", "docker-compose", "redis"], "si:gitlab")).toEqual(["si:docker", "si:springboot"]);
    expect(coverLogos(["docker"], "si:docker")).toEqual([]);
  });

  it("given the same slug, when seeding, then the seed is stable and different slugs differ", () => {
    expect(coverSeed("abc")).toBe(coverSeed("abc"));
    expect(coverSeed("abc")).not.toBe(coverSeed("abd"));
  });
});
