import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { TARGET_LEVELS } from "@/features/plan/plan";
import { buildJdQuestions, OUTPUT_FILE } from "../../../scripts/build-jd-questions.mjs";
import generated from "./questions.generated.json";
import { readJd } from "./read-jd";
import { buildSchedule, MAX_QUESTIONS, questionsPerDay, wantedFrom, type JdQuestionMap, type Wanted } from "./schedule";
import { readLink, savePath, sharePath, signupPath } from "./share-link";
import { SKILLS, SOFT_SKILLS } from "./skills";

const map = generated as unknown as JdQuestionMap;
const TODAY = "2026-12-23";
const must = (...ids: string[]): Wanted[] => ids.map((id) => ({ id, strength: "must" }));
const plus = (...ids: string[]): Wanted[] => ids.map((id) => ({ id, strength: "plus" }));
const plan = (wanted: Wanted[], days = 7, level: (typeof TARGET_LEVELS)[number] = "middle") => buildSchedule(map, wanted, { level, days, today: TODAY, locale: "vi" });
const load = (schedule: ReturnType<typeof plan>, id: string) => schedule.loads.find((skill) => skill.id === id)?.count;

describe("questions.generated.json", () => {
  it("is up to date (run node scripts/build-jd-questions.mjs)", () => {
    expect(JSON.parse(fs.readFileSync(OUTPUT_FILE, "utf8"))).toEqual(buildJdQuestions());
  });

  it("names questions in plain words, without backticks", () => {
    expect(Object.values(map.q).filter(([vi, en]) => (vi + en).includes("`"))).toEqual([]);
  });

  it("gives every skill of the dictionary at least three questions, so no tile is empty", () => {
    for (const skill of SKILLS) expect([skill.id, (map.skill[skill.id]?.length ?? 0) >= 3]).toEqual([skill.id, true]);
  });

  it("has questions of its own for every product with a tag", () => {
    const tags = SKILLS.flatMap((skill) => skill.faces ?? []).flatMap((face) => face.tag ?? []);
    expect(Object.keys(map.product).sort()).toEqual(tags.sort());
    for (const tag of tags) expect([tag, map.product[tag].length >= 3]).toEqual([tag, true]);
  });
});

describe("buildSchedule", () => {
  const wanted = [...must("java", "spring-boot", "sql", "rest"), ...plus("docker", "messaging")];

  it.each([
    [1, 12],
    [2, 24],
    [3, 24],
    [5, 40],
    [7, 42],
    [14, 84],
  ])("Given %i days, Then %i questions, never more than the daily number", (days, total) => {
    const schedule = plan(wanted, days);
    expect(schedule.total).toBe(total);
    expect(schedule.days).toHaveLength(days);
    for (const day of schedule.days) expect(day.questions.length).toBeLessThanOrEqual(questionsPerDay(days));
    expect(schedule.days.flatMap((day) => day.questions)).toEqual(schedule.questions);
  });

  it("dates the days from today", () => {
    expect(plan(wanted, 3).days.map((day) => day.date)).toEqual(["2026-12-23", "2026-12-24", "2026-12-25"]);
  });

  it("never repeats a question, even when two skills share a topic", () => {
    const { questions } = plan(must("java", "dsa", "docker", "kubernetes", "cicd", "cloud", "terraform"), 30);
    expect(new Set(questions.map((question) => question.key)).size).toBe(questions.length);
  });

  it("gives a required skill about twice the questions of a preferred one", () => {
    const schedule = plan(wanted, 7);
    expect(load(schedule, "spring-boot")! / load(schedule, "docker")!).toBeGreaterThanOrEqual(1.5);
  });

  it("Given one day and many required skills, Then every one of them still gets a question before any gets a third", () => {
    const schedule = plan(must("java", "oop", "concurrency", "rest", "spring-boot", "jpa", "security", "sql", "redis"), 1);
    for (const skill of schedule.loads) expect(skill.count).toBeGreaterThanOrEqual(1);
    expect(Math.max(...schedule.loads.map((skill) => skill.count))).toBeLessThanOrEqual(2);
  });

  it("orders required before preferred, basics before what builds on them, easy before hard, soft skills last", () => {
    const { questions } = plan([...plus("docker"), ...must("sql", "java")], 7);
    const order = [...new Set(questions.map((question) => question.skill))];
    expect(order).toEqual(["java", "sql", "docker", SOFT_SKILLS]);
    const levels = questions.filter((question) => question.skill === "java").map((question) => "jms".indexOf(question.level));
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
  });

  it("asks a senior harder questions than a junior", () => {
    const hard = (level: "junior" | "senior") => plan(wanted, 7, level).questions.filter((question) => question.level === "s").length;
    expect(hard("senior")).toBeGreaterThan(hard("junior") + 5);
    expect(plan(must("java", "spring-boot"), 3, "junior").questions.filter((question) => question.skill !== SOFT_SKILLS && question.level === "s")).toEqual([]);
  });

  it("shows free questions early, so a guest can read some at once", () => {
    expect(plan(wanted, 7).free).toBeGreaterThanOrEqual(8);
  });

  it("stays within the API limit for a long plan and spreads a small pool", () => {
    expect(plan(SKILLS.map((skill) => ({ id: skill.id, strength: "must" as const })), 30).total).toBe(MAX_QUESTIONS);
    const small = plan(must("grpc"), 30);
    expect(small.total).toBe(6);
    expect(small.days.filter((day) => day.questions.length > 0)).toHaveLength(6);
  });

  it("Given nothing to study, Then the schedule is empty", () => {
    expect(plan([], 7).total).toBe(0);
    expect(plan(must("no-such-skill"), 7).total).toBe(0);
  });

  describe("a product with its own questions", () => {
    const isOracle = (question: { key: string }) => map.product.oracle.includes(question.key);
    const sqlOf = (jd: string, days = 7) => plan(wantedFrom(readJd(jd).skills), days).questions.filter((question) => question.skill === "sql");

    it("Given an ad that names Oracle, Then every second SQL question is about Oracle", () => {
      const sql = sqlOf("Yêu cầu:\n- Java, Spring Boot, REST API\n- PostgreSQL hoặc Oracle\n- Docker, Redis, Kafka");
      expect(sql.length).toBeGreaterThanOrEqual(4);
      expect(sql.filter(isOracle)).toHaveLength(Math.floor(sql.length / 2));
    });

    it("Given an ad that names another database, Then no Oracle question comes up, however long the plan", () => {
      expect(sqlOf("Yêu cầu:\n- PostgreSQL, MySQL", 30).filter(isOracle)).toEqual([]);
    });
  });

  describe("extended questions", () => {
    const isExtended = (question: { key: string }) => map.q[question.key][4] === "x";

    const broad = must("java", "oop", "concurrency", "jvm", "rest", "spring-boot", "jpa", "security", "testing", "sql", "data-modeling", "redis", "messaging", "microservices", "system-design");

    it.each(["junior", "middle"] as const)("Given a %s JD of broad skills, Then only common questions, however long the plan", (level) => {
      const { questions } = plan(broad, 30, level);
      expect(questions.length).toBeGreaterThan(100);
      expect(questions.filter(isExtended)).toEqual([]);
    });

    it("Given a senior JD of broad skills, Then the extended questions it adds are all senior ones", () => {
      const extended = plan(broad, 30, "senior").questions.filter(isExtended);
      expect(extended.length).toBeGreaterThan(0);
      expect(extended.filter((question) => question.level !== "s")).toEqual([]);
    });

    it.each(["docker", "network", "observability"])("Given a JD that names %s, Then within a level its common questions are studied before the extended ones", (id) => {
      const own = plan(must(id), 14).questions.filter((question) => question.skill === id);
      expect(own.some(isExtended)).toBe(true);
      const ranks = own.map((question) => "jms".indexOf(question.level) * 2 + Number(isExtended(question)));
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    });

    it("Given a senior plan, Then a skill's common senior questions come before its extended ones", () => {
      for (const { id } of broad) {
        const own = plan(must(id), 7, "senior").questions.filter((question) => question.skill === id && question.level === "s");
        const common = map.skill[id].filter((key) => map.q[key][2] === "s" && map.q[key][4] !== "x");
        if (own.some(isExtended)) expect(own.slice(0, common.length).map((question) => question.key).sort()).toEqual([...common].sort());
      }
    });

    it("Given a senior JD that does not name MongoDB or Oracle, Then neither comes up, however long the plan", () => {
      const named = new Set([...map.skill.nosql.filter((key) => map.q[key][4] === "x"), ...map.product.oracle]);
      expect(plan(must("sql", "data-modeling"), 30, "senior").questions.filter((question) => named.has(question.key))).toEqual([]);
    });

    it.each(["kubernetes", "cloud", "terraform", "mybatis", "elasticsearch", "ai", "automation-testing"])("Given a JD that names %s, Then its extended questions come in, and only its own", (id) => {
      const extended = plan(must("java", id), 14).questions.filter(isExtended);
      expect(extended.length).toBeGreaterThan(0);
      expect(new Set(extended.map((question) => question.skill))).toEqual(new Set([id]));
    });

    it("asks the common questions of a named technology before its extended ones of the same level", () => {
      const { questions } = plan(must("docker"), 1);
      const own = questions.filter((question) => question.skill === "docker");
      for (const { level } of own.filter(isExtended)) {
        const common = map.skill.docker.filter((key) => map.q[key][2] === level && map.q[key][4] !== "x");
        expect(own.map((question) => question.key)).toEqual(expect.arrayContaining(common));
      }
    });
  });

  it("puts what the JD repeats first when days are short", () => {
    const { skills } = readJd("Yêu cầu:\n- Java\n- Kafka, Kafka Streams, RabbitMQ\nƯu tiên:\n- Docker, Docker Compose, Dockerfile");
    expect(wantedFrom(skills)).toEqual([...must("messaging", "java"), ...plus("docker")]);
  });
});

describe("share link", () => {
  const wanted = [...must("messaging", "java"), ...plus("docker")];

  it("opens the same plan for the reader", () => {
    const path = sharePath("vi", { wanted, level: "senior", days: 5, ref: "jd" });
    expect(path).toBe("/jd/?k=messaging_java&p=docker&l=senior&d=5&ref=jd");
    expect(readLink(path.slice(path.indexOf("?")), TODAY)).toEqual({ wanted, level: "senior", date: "2026-12-28", isSaving: false });
  });

  it("keeps the product the ad names", () => {
    const named: Wanted[] = [{ id: "sql", strength: "must", product: "oracle" }, ...must("spring-boot")];
    const path = sharePath("vi", { wanted: named, level: "middle", days: 7 });
    expect(path).toBe("/jd/?k=sql-oracle_spring-boot&l=middle&d=7");
    expect(readLink(path.slice(path.indexOf("?")), TODAY)?.wanted).toEqual(named);
    expect(readLink("?k=sql-oracle_sql_java-oracle_oracle", TODAY)?.wanted).toEqual([named[0]]);
  });

  // Threads coi dấu chấm theo sau một chữ là hết link: lịch của người bấm chỉ còn kỹ năng đầu tiên.
  it("writes no dots, and still opens older dotted links", () => {
    expect(sharePath("vi", { wanted, level: "senior", days: 5 }).split("?")[1]).not.toContain(".");
    expect(readLink("?k=messaging.java&p=docker&l=senior&d=5", TODAY)).toEqual({ wanted, level: "senior", date: "2026-12-28", isSaving: false });
  });

  it("carries the interview date through sign-up and asks to save", () => {
    const path = savePath("en", { wanted, level: "middle", date: "2026-12-30" });
    expect(path).toBe("/en/jd/?k=messaging_java&p=docker&l=middle&on=2026-12-30&save=1");
    expect(readLink(path.slice(path.indexOf("?")), "2026-12-24")).toEqual({ wanted, level: "middle", date: "2026-12-30", isSaving: true });
    expect(signupPath("vi", { wanted, level: "middle", date: "2026-12-30" })).toBe(`/signup/?next=${encodeURIComponent("/jd/?k=messaging_java&p=docker&l=middle&on=2026-12-30&save=1")}`);
  });

  it("Given the interview date has passed, Then the plan opens but is not saved by itself", () => {
    expect(readLink("?k=java&on=2026-12-20&save=1", TODAY)).toEqual({ wanted: must("java"), level: "middle", date: "2026-12-30", isSaving: false });
  });

  it.each(["", "?k=", "?k=nope.%3Cscript%3E", "?p=soft-skills", "?utm_source=x"])("ignores %j", (search) => {
    expect(readLink(search, TODAY)).toBeNull();
  });

  it("drops unknown and repeated skills, bad levels and bad days", () => {
    expect(readLink("?k=java.java.nope&p=java.redis&l=boss&d=999", TODAY)).toEqual({ wanted: [...must("java"), ...plus("redis")], level: "middle", date: "2026-12-30", isSaving: false });
  });
});
