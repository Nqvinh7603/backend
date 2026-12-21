import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { parseProperties } from "@/features/practice/properties";
import catalog from "@/features/sql-practice/server/catalog.generated.json";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
// Trạng thái nội dung (ẩn / chỉ thành viên) bình thường hỏi API; ở đây mọi bài công khai.
vi.mock("@/features/content/server/visibility", () => ({
  visibilitySets: async () => ({ hidden: new Set(), members: new Set(), featured: new Set(), pro: new Set(), proOnly: new Set(), max: new Set(), version: "" }),
  contentVisibility: async () => ({ hidden: [], members: [], featured: [], pro: [], version: "" }),
}));

const { getCodePreview, getFlowPreview, getLabPreview, getSqlPreview, PREVIEW_STEPS } = await import("./data");
const { orderedFlows } = await import("@/features/simulations/layout");
const { getAllLabs, getRenderedLab } = await import("@/features/labs/server/labs");
const { labAccess } = await import("@/features/labs/access");
const { SUMMARY_MAX } = await import("../summary");

const LOCALES = ["vi", "en"] as const;
const EXERCISES = path.resolve(__dirname, "../../../../../api/src/main/resources/exercises");
const read = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
const walk = (dir: string): string[] => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name)) : []);
// Dòng đặc trưng của một văn bản bí mật: đủ dài và không có trong phần công khai (để không báo nhầm dòng chung như "}").
const markers = (secret: string, publicText: string, min = 16) => [...new Set(secret.split("\n").map((line) => line.trim()))].filter((line) => line.length >= min && !publicText.includes(line));

// Bản xem trước là thứ duy nhất đi vào HTML / RSC của khách: không có bước sau, lời giải, gợi ý, test ẩn, kết quả đúng.
describe("guest previews: no member or Pro content", () => {
  it.each(LOCALES)("Given every simulation (%s), When building its preview, Then only the first steps are in it", async (locale) => {
    for (const flow of orderedFlows) {
      const preview = (await getFlowPreview(locale, flow.id))!;
      expect(preview.steps.length).toBe(Math.min(PREVIEW_STEPS, flow.steps.length));
      expect(preview.totalSteps).toBe(flow.steps.length);
      const json = JSON.stringify(preview);
      const shown = flow.steps.slice(0, PREVIEW_STEPS).map((step) => step.text[locale]);
      for (const step of flow.steps.slice(PREVIEW_STEPS)) {
        if (shown.includes(step.text[locale])) continue;
        expect(json, `${flow.id}: step "${step.text[locale]}"`).not.toContain(step.text[locale]);
      }
      expect(preview.diagram.nodes.length).toBe(flow.nodes.length);
    }
  });

  it.each(LOCALES)("Given every Java exercise (%s), When building its preview, Then no solution, hint or hidden test; Pro has no starter; pro_only has no statement", async (locale) => {
    const slugs = fs.readdirSync(EXERCISES).filter((slug) => fs.existsSync(path.join(EXERCISES, slug, "exercise.properties")));
    expect(slugs.length).toBeGreaterThan(10);
    let free = 0;
    for (const slug of slugs) {
      const dir = path.join(EXERCISES, slug);
      const props = parseProperties(read(path.join(dir, "exercise.properties")));
      const preview = (await getCodePreview(locale, slug))!;
      const json = JSON.stringify(preview);
      const starter = read(path.join(dir, "Main.java"));
      const statement = read(path.join(dir, `statement.${locale}.md`));
      const publicText = preview.access === "free" ? `${starter}\n${statement}` : `${statement}`;
      const solution = read(path.join(dir, "solution/Main.java"));
      expect(solution.length, `${slug} has a solution`).toBeGreaterThan(0);
      for (const line of markers(solution, publicText)) expect(json, `${slug}: solution line "${line}"`).not.toContain(JSON.stringify(line).slice(1, -1));
      for (const [key, value] of Object.entries(props)) if (key.startsWith("hint.")) expect(json, `${slug}: ${key}`).not.toContain(JSON.stringify(value.trim()).slice(1, -1));
      for (const file of walk(path.join(dir, "hidden"))) for (const line of markers(read(file), publicText, 14)) expect(json, `${slug}: hidden test "${line}"`).not.toContain(JSON.stringify(line).slice(1, -1));
      expect(preview.access).toBe(props.access);
      expect(preview.summary.length, `${slug}: one-line summary`).toBeLessThanOrEqual(SUMMARY_MAX);
      if (preview.access === "free") {
        free++;
        expect(preview.starter).toBe(starter);
      } else expect(preview.starter, `${slug} is Pro`).toBeNull();
      if (preview.access === "pro_only") {
        // Chỉ tên, độ khó, thẻ, một dòng tóm tắt: không đề, không lời AI, không code mẫu.
        expect(preview.statement).toBeNull();
        expect(preview.aiClaim).toBeNull();
        for (const line of markers(statement, preview.summary)) expect(json, `${slug}: pro_only statement "${line}"`).not.toContain(JSON.stringify(line).slice(1, -1));
        for (const line of markers(starter, preview.summary, 20)) expect(json, `${slug}: pro_only starter "${line}"`).not.toContain(JSON.stringify(line).slice(1, -1));
      } else expect(preview.statement).toBe(statement);
    }
    expect(free).toBeGreaterThan(0);
  });

  it.each(LOCALES)("Given every SQL exercise (%s), When building its preview, Then no solution, explanation, hint or expected result; Pro has no starter; pro_only has no prompt or tables", (locale) => {
    for (const entry of catalog.exercises) {
      const preview = getSqlPreview(locale, entry.slug)!;
      const json = JSON.stringify(preview);
      for (const key of ["solution", "explain", "hints", "expected", "hintCount"]) expect(Object.keys(preview)).not.toContain(key);
      for (const line of markers(entry.solution, `${entry.starter[locale]}\n${entry.prompt[locale]}`, 12)) expect(json, `${entry.slug}: solution "${line}"`).not.toContain(JSON.stringify(line).slice(1, -1));
      expect(json).not.toContain(JSON.stringify(entry.explain[locale]).slice(1, -1));
      for (const hint of entry.hints) expect(json, `${entry.slug}: hint`).not.toContain(JSON.stringify(hint[locale]).slice(1, -1));
      expect(preview.summary.length).toBeLessThanOrEqual(SUMMARY_MAX);
      if (entry.access === "free") expect(preview.starter).toBe(entry.starter[locale]);
      else expect(preview.starter).toBeNull();
      if (entry.access === "pro_only") {
        expect(preview.prompt).toBeNull();
        expect(preview.tables).toEqual([]);
        for (const line of markers(entry.prompt[locale], preview.summary)) expect(json, `${entry.slug}: pro_only prompt "${line}"`).not.toContain(JSON.stringify(line).slice(1, -1));
        for (const line of markers(entry.starter[locale], preview.summary, 20)) expect(json, `${entry.slug}: pro_only starter "${line}"`).not.toContain(JSON.stringify(line).slice(1, -1));
      }
    }
  });

  it.each(LOCALES)("Given every MiniWallet lab (%s), When building its preview, Then only the task, no steps, expected output or agent questions", async (locale) => {
    const labs = await getAllLabs(locale);
    expect(labs.length).toBeGreaterThan(0);
    for (const lab of labs) {
      const preview = (await getLabPreview(locale, lab.slug))!;
      const full = (await getRenderedLab(locale, lab.slug))!;
      const json = JSON.stringify(preview);
      expect(preview.stepCount).toBe(full.steps.length);
      expect(preview.access).toBe(labAccess(lab.slug));
      if (preview.access === "pro_only") {
        expect(preview.task).toBeNull();
        expect(json).not.toContain(JSON.stringify(full.task).slice(1, -1));
      }
      for (const html of [...full.steps, ...full.questions, full.expected ?? "", full.breakIt ?? ""].filter((item) => item && item !== full.task)) {
        expect(json, `${lab.slug}: member section`).not.toContain(JSON.stringify(html).slice(1, -1));
      }
    }
  });

  it("Given an unknown slug, When building a preview, Then there is none (404)", async () => {
    expect(await getFlowPreview("vi", "nope")).toBeNull();
    expect(await getCodePreview("vi", "nope")).toBeNull();
    expect(getSqlPreview("vi", "nope")).toBeNull();
    expect(await getLabPreview("vi", "nope")).toBeNull();
  });
});
