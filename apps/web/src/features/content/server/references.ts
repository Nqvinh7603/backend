import "server-only";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { contentApi } from "./api";
import { referenceText } from "./reference-text";

// Đẩy đáp án tham chiếu của câu phỏng vấn lên API (AI chấm, 12/12/2026): mỗi tiến trình một lần, chỉ những câu có hash
// khác hash API đang giữ, mỗi lần PUT tối đa CHUNK câu. Lỗi mạng thì lần làm mới sau thử lại.
const INTERVIEW_DIR = process.env.INTERVIEW_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "../../src/content/interview");
const CHUNK = 50;

type Reference = { slug: string; lang: "vi" | "en"; hash: string; body: string };

async function readReferences(): Promise<Reference[]> {
  const result: Reference[] = [];
  for (const lang of ["vi", "en"] as const) {
    const root = path.join(/*turbopackIgnore: true*/ INTERVIEW_DIR, lang);
    const topics = (await fs.readdir(root, { withFileTypes: true }).catch(() => [])).filter((entry) => entry.isDirectory());
    for (const topic of topics) {
      const dir = path.join(/*turbopackIgnore: true*/ root, topic.name);
      for (const file of (await fs.readdir(dir)).filter((name) => /^[^_].*\.md$/.test(name))) {
        const { content } = matter(await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, file), "utf8"));
        const body = referenceText(content);
        if (!body) continue;
        result.push({ slug: file.replace(/\.md$/, ""), lang, hash: createHash("sha256").update(body).digest("hex").slice(0, 32), body });
      }
    }
  }
  return result;
}

let synced: Promise<boolean> | null = null;

export function syncReferences(): Promise<boolean> {
  if (!synced) {
    synced = push().catch(() => false);
    synced.then((ok) => {
      if (!ok) synced = null;
    });
  }
  return synced;
}

async function push(): Promise<boolean> {
  const { origin, token } = contentApi();
  if (!token) return false;
  const headers = { "X-Content-Token": token, Accept: "application/json" };
  const response = await fetch(`${origin}/api/internal/content/references`, { headers, cache: "no-store", signal: AbortSignal.timeout(5_000) });
  if (!response.ok) return false;
  const stored = (await response.json()) as Record<string, string>;
  const changed = (await readReferences()).filter((ref) => stored[`${ref.slug}:${ref.lang}`] !== ref.hash);
  for (let i = 0; i < changed.length; i += CHUNK) {
    const put = await fetch(`${origin}/api/internal/content/references`, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ items: changed.slice(i, i + CHUNK) }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!put.ok) return false;
  }
  return true;
}
