import { describe, expect, it } from "vitest";
import { canonicalTechs, cardPath, cardText, headlineTechs, isCardVariant, logoTechs, LOGO_MAX, parseCardTechs } from "./share-card";

describe("share card text", () => {
  it("Given Spring Boot, Kafka, Redis, When building the text, Then it reads like the owner's example", () => {
    const text = cardText("vi", ["kafka", "spring-boot", "redis"], 207, "steelreed.com");
    expect(text.headline).toBe("Spring Boot · Redis · Kafka");
    expect(text.shareText).toBe("Dự án của tôi: Spring Boot · Redis · Kafka — 207 câu sẽ bị hỏi · steelreed.com");
    expect(text.more).toBeNull();
    expect(text.count).toBe("207");
  });

  it("Given an English locale, Then the text is English", () => {
    expect(cardText("en", ["spring-boot"], 12, "steelreed.com").shareText).toBe("My project: Spring Boot — 12 interview questions I will get · steelreed.com");
  });

  it("Given techs sharing a logo, Then the headline names one per logo, max 3, and counts the rest", () => {
    const ids = ["spring-boot", "spring-web", "validation", "postgresql", "redis", "kafka", "junit"];
    expect(headlineTechs(ids)).toEqual(["spring-boot", "postgresql", "redis"]);
    expect(cardText("vi", ids, 100, "steelreed.com").more).toBe("+4 công nghệ");
  });

  it("Given anything that is not a known tech code (project name, email), Then it never reaches the card text or URL", () => {
    const pii = ["My Secret Bank App", "an@example.com", "<script>", "spring-boot"];
    const everything = JSON.stringify(cardText("vi", pii, 10, "steelreed.com")) + cardPath("vi", "wide", pii);
    for (const value of pii.slice(0, 3)) expect(everything).not.toContain(value);
    expect(everything).not.toMatch(/example|secret/i);
    expect(cardPath("vi", "wide", pii)).toBe("/card/stack/vi/wide/spring-boot");
  });

  it("Given a negative or fractional count, Then the count is a whole number ≥ 0", () => {
    expect(cardText("vi", ["redis"], -3, "x").count).toBe("0");
    expect(cardText("vi", ["redis"], 7.9, "x").count).toBe("7");
  });

  it("Given only icon-only techs, Then the headline falls back to their names and no logo tile is drawn", () => {
    expect(headlineTechs(["lombok", "mapstruct"])).toEqual(["lombok", "mapstruct"]);
    expect(logoTechs(["lombok", "mapstruct"])).toEqual([]);
  });
});

describe("share card URL", () => {
  it("Given the same stack in any order with duplicates, Then the URL is canonical (one cache entry)", () => {
    expect(cardPath("en", "tall", ["redis", "kafka", "spring-boot", "redis"])).toBe("/card/stack/en/tall/spring-boot_redis_kafka");
    expect(parseCardTechs("redis_kafka_spring-boot_nope")).toEqual(["spring-boot", "redis", "kafka"]);
    expect(canonicalTechs([])).toEqual([]);
  });

  it("Given many logos, Then at most LOGO_MAX tiles", () => {
    expect(logoTechs(["spring-boot", "postgresql", "redis", "kafka", "docker", "kubernetes", "nginx", "prometheus"])).toHaveLength(LOGO_MAX);
  });

  it("only accepts the two sizes", () => {
    expect(isCardVariant("wide")).toBe(true);
    expect(isCardVariant("tall")).toBe(true);
    expect(isCardVariant("square")).toBe(false);
  });
});
