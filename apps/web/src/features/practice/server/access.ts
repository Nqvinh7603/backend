import fs from "node:fs";
import path from "node:path";
import { parseProperties } from "../properties";
import { ACCESS, type ExerciseAccess } from "../types";

// Truy cập của một bài Luyện code (access= trong exercise.properties) cho proxy: đọc đồng bộ một lần mỗi tiến trình
// (lúc dev đọc lại sau 5 giây), không qua "use cache". Bài lạ hay giá trị sai: pro (đóng cửa khi nghi ngờ).
const exercisesDir = () => process.env.EXERCISES_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "../api/src/main/resources/exercises");

let cached: { at: number; map: Map<string, ExerciseAccess> } | null = null;

function load(): Map<string, ExerciseAccess> {
  const map = new Map<string, ExerciseAccess>();
  const dir = exercisesDir();
  let entries: string[] = [];
  try {
    entries = fs.readdirSync(/*turbopackIgnore: true*/ dir);
  } catch {
    return map;
  }
  for (const slug of entries) {
    if (!/^[a-z0-9-]{1,120}$/.test(slug)) continue;
    try {
      const props = parseProperties(fs.readFileSync(path.join(/*turbopackIgnore: true*/ dir, slug, "exercise.properties"), "utf8"));
      const access = props.access?.trim();
      map.set(slug, (ACCESS as readonly string[]).includes(access) ? (access as ExerciseAccess) : "pro");
    } catch {
      // Không phải thư mục bài.
    }
  }
  return map;
}

export function practiceExerciseAccess(slug: string): ExerciseAccess {
  const isStale = process.env.NODE_ENV !== "production" && cached && Date.now() - cached.at > 5_000;
  if (!cached || isStale || cached.map.size === 0) cached = { at: Date.now(), map: load() };
  return cached.map.get(slug) ?? "pro";
}
