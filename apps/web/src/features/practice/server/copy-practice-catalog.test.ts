import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyPracticeCatalog } from "../../../../scripts/copy-practice-catalog.mjs";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const SOURCE = path.resolve(__dirname, "../../../../../api/src/main/resources/exercises");
const temps: string[] = [];
const temp = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "practice-catalog-"));
  temps.push(dir);
  return dir;
};
const listFiles = (dir: string): string[] => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/")).sort();

afterEach(() => {
  delete process.env.EXERCISES_DIR;
  for (const dir of temps.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

// Bản chép cho image chạy (Dockerfile, Dockerfile.ci qua platform.yml): chỉ metadata + đề, không lời giải hay test ẩn.
describe("copy-practice-catalog", () => {
  it("Given một bài có Main.java, solution/, examples/, hidden/, When chép, Then chỉ còn exercise.properties, statement.*.md và code mẫu Main.java (không solution/)", () => {
    const source = temp();
    const bai = path.join(source, "bai-mau");
    for (const dir of ["solution", "examples", "hidden"]) fs.mkdirSync(path.join(bai, dir), { recursive: true });
    for (const file of ["exercise.properties", "statement.vi.md", "statement.en.md", "Main.java", "solution/Main.java", "examples/1.in", "hidden/1.out", "notes.txt"]) fs.writeFileSync(path.join(bai, file), "x");
    fs.writeFileSync(path.join(source, "README.md"), "x");
    fs.mkdirSync(path.join(source, "chua-co-metadata"));
    fs.writeFileSync(path.join(source, "chua-co-metadata", "statement.vi.md"), "x");

    const target = path.join(temp(), "exercises");
    expect(copyPracticeCatalog(source, target)).toEqual(["bai-mau"]);
    expect(listFiles(target)).toEqual(["bai-mau/Main.java", "bai-mau/exercise.properties", "bai-mau/statement.en.md", "bai-mau/statement.vi.md"]);
  });

  it("Given thư mục nguồn không có hoặc rỗng, When chép, Then ném lỗi (build image hỏng thay vì image không có bài)", () => {
    expect(() => copyPracticeCatalog(path.join(temp(), "khong-co"), path.join(temp(), "out"))).toThrow();
    expect(() => copyPracticeCatalog(temp(), path.join(temp(), "out"))).toThrow();
  });

  it("Given bộ bài thật của API, When chép rồi đọc danh mục từ bản chép (như image chạy), Then đủ bài, không file lời giải nào", async () => {
    const target = path.join(temp(), "exercises");
    copyPracticeCatalog(SOURCE, target);
    expect(listFiles(target).every((file) => /^[a-z0-9-]+\/(exercise\.properties|statement\.[a-z]{2}\.md|Main\.java)$/.test(file))).toBe(true);

    process.env.EXERCISES_DIR = target;
    const { loadPracticeExercisesForTest: load } = await import("./catalog");
    const copied = await load("vi");
    delete process.env.EXERCISES_DIR;
    const original = await load("vi");
    expect(copied.length).toBeGreaterThanOrEqual(10);
    expect(copied).toEqual(original);
  });

  it("Given EXERCISES_DIR trỏ tới chỗ không có, When đọc danh mục, Then ném lỗi thay vì trả danh sách rỗng", async () => {
    process.env.EXERCISES_DIR = path.join(temp(), "khong-co");
    const { loadPracticeExercisesForTest: load } = await import("./catalog");
    await expect(load("vi")).rejects.toThrow(/EXERCISES_DIR/);
    process.env.EXERCISES_DIR = temp();
    await expect(load("vi")).rejects.toThrow(/no exercise/);
  });
});
