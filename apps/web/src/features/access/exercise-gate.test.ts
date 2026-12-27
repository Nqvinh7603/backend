import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allLabSlugs, labAccess } from "@/features/labs/access";
import { parseProperties } from "@/features/practice/properties";
import { practiceExerciseAccess } from "@/features/practice/server/access";
import { oneLine, SUMMARY_MAX } from "@/features/previews/summary";
import catalog from "@/features/sql-practice/server/catalog.generated.json";
import { exercisePageGate, sqlDataGate } from "./exercise-gate";

const EXERCISES = path.resolve(__dirname, "../../../../api/src/main/resources/exercises");
const javaSlugs = fs.readdirSync(EXERCISES).filter((slug) => fs.existsSync(path.join(EXERCISES, slug, "exercise.properties")));
const javaProps = (slug: string) => parseProperties(fs.readFileSync(path.join(EXERCISES, slug, "exercise.properties"), "utf8"));

describe("exercise gate (members)", () => {
  it("Given a Pro member, When opening any exercise page or SQL data, Then it is open", () => {
    for (const kind of ["practice", "sql", "project"] as const) for (const access of ["free", "pro", "pro_only"] as const) expect(exercisePageGate({ kind, access, isPro: true })).toBe("open");
    expect(sqlDataGate({ access: "pro_only", isPro: true })).toBe("open");
  });

  it("Given a member without Pro, When the exercise is free, Then it is open", () => {
    for (const kind of ["practice", "sql", "project"] as const) expect(exercisePageGate({ kind, access: "free", isPro: false })).toBe("open");
    expect(sqlDataGate({ access: "free", isPro: false })).toBe("open");
  });

  it("Given a member without Pro and a pro exercise, When opening it, Then Java / SQL pages stay readable, a lab and SQL grading take a trial", () => {
    expect(exercisePageGate({ kind: "practice", access: "pro", isPro: false })).toBe("open");
    expect(exercisePageGate({ kind: "sql", access: "pro", isPro: false })).toBe("open");
    expect(exercisePageGate({ kind: "project", access: "pro", isPro: false })).toBe("trial");
    expect(sqlDataGate({ access: "pro", isPro: false })).toBe("trial");
  });

  it("Given a member without Pro and a pro_only exercise, When opening it, Then it is locked and no trial is asked for", () => {
    for (const kind of ["practice", "sql", "project"] as const) expect(exercisePageGate({ kind, access: "pro_only", isPro: false })).toBe("locked");
    expect(sqlDataGate({ access: "pro_only", isPro: false })).toBe("locked");
  });
});

describe("exercise access mix (about 25% free, 20% pro_only)", () => {
  const share = (values: string[]) => ({ free: values.filter((v) => v === "free").length / values.length, proOnly: values.filter((v) => v === "pro_only").length / values.length });

  it("Given every Java exercise, Then the proxy reads the same access as exercise.properties, and the mix holds per kind", () => {
    const byKind = new Map<string, string[]>();
    for (const slug of javaSlugs) {
      const props = javaProps(slug);
      expect(practiceExerciseAccess(slug), slug).toBe(props.access);
      // Bài "hoc-*" thuộc bài học của Lộ trình từ số 0 (27/12/2026): mở cho mọi người, không tính vào tỉ lệ.
      if (slug.startsWith("hoc-")) {
        expect(props.access, slug).toBe("free");
        continue;
      }
      byKind.set(props.kind, [...(byKind.get(props.kind) ?? []), props.access]);
    }
    const all = share([...byKind.values()].flat());
    // 12 bài tự viết thêm ngày 27/12/2026 đều là pro (chủ dự án quyết), nên hai ngưỡng dưới thấp hơn mức nhắm 25% / 20%.
    expect(all.free).toBeGreaterThanOrEqual(0.18);
    expect(all.free).toBeLessThanOrEqual(0.3);
    expect(all.proOnly).toBeGreaterThanOrEqual(0.14);
    expect(all.proOnly).toBeLessThanOrEqual(0.25);
    for (const [kind, values] of byKind) {
      expect(values.filter((v) => v === "free").length, `${kind} has a free exercise`).toBeGreaterThan(0);
      expect(values.filter((v) => v === "pro_only").length, `${kind} has a pro_only exercise`).toBeGreaterThan(0);
    }
    expect(practiceExerciseAccess("no-such-exercise")).toBe("pro");
  });

  it("Given the onboarding exercise, Then it stays free (linked from the onboarding checklist)", () => {
    expect(javaProps("sua-ai-hashmap-key-thieu-hashcode").access).toBe("free");
  });

  it("Given every SQL exercise, Then the mix holds and pro_only are the hard ones", () => {
    const values = catalog.exercises.filter((entry) => !entry.slug.startsWith("learn-")).map((entry) => entry.access);
    const mix = share(values);
    // 8 bài thêm ngày 27/12/2026 đều là pro (chủ dự án quyết), nên hai ngưỡng dưới thấp hơn mức nhắm 25% / 20%.
    expect(mix.free).toBeGreaterThanOrEqual(0.17);
    expect(mix.free).toBeLessThanOrEqual(0.3);
    expect(mix.proOnly).toBeGreaterThanOrEqual(0.14);
    expect(mix.proOnly).toBeLessThanOrEqual(0.25);
    for (const entry of catalog.exercises.filter((item) => item.access === "pro_only")) expect(entry.difficulty, entry.slug).toBe("hard");
    for (const entry of catalog.exercises.filter((item) => item.access === "free")) expect(entry.difficulty, entry.slug).not.toBe("hard");
  });

  it("Given every MiniWallet lab, Then the mix holds and the first phase opens free", () => {
    const slugs = allLabSlugs();
    const mix = share(slugs.map(labAccess));
    expect(mix.free).toBeGreaterThanOrEqual(0.2);
    expect(mix.free).toBeLessThanOrEqual(0.3);
    expect(mix.proOnly).toBeGreaterThanOrEqual(0.15);
    expect(mix.proOnly).toBeLessThanOrEqual(0.25);
    expect(labAccess(slugs[0])).toBe("free");
    expect(labAccess("unknown-lab")).toBe("pro");
  });
});

describe("one-line summary", () => {
  it("Given a long first paragraph with Markdown, When summarising, Then it is plain, at most 160 chars and cut at a word", () => {
    const long = `**Yêu cầu** ${"một hai ba bốn ".repeat(30)}\n\nĐoạn hai bí mật.`;
    const summary = oneLine(long);
    expect(summary.length).toBeLessThanOrEqual(SUMMARY_MAX);
    expect(summary.endsWith("…")).toBe(true);
    expect(summary).not.toContain("**");
    expect(summary).not.toContain("Đoạn hai");
    expect(oneLine("Ngắn gọn.\n\nPhần sau")).toBe("Ngắn gọn.");
  });
});
