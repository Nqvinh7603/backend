// Where exercise files live: <root>/<slug>/Main.java. No `vscode` import, so it is tested in plain Node.
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

const SLUG = /^[a-z0-9-]{1,120}$/;

export function resolveRoot(setting: string | undefined, home = os.homedir()) {
  const value = (setting ?? "").trim() || "~/SteelReed";
  if (value === "~") return home;
  if (value.startsWith("~/") || value.startsWith("~\\")) return path.join(home, value.slice(2));
  return path.resolve(value);
}

export function mainFile(root: string, slug: string) {
  if (!SLUG.test(slug)) throw new Error(`Invalid exercise slug: ${slug}`);
  return path.join(root, slug, "Main.java");
}

// The exercise a file belongs to, or null when it is not <root>/<slug>/Main.java.
export function slugOf(root: string, file: string): string | null {
  const relative = path.relative(root, file);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) return null;
  const parts = relative.split(path.sep);
  return parts.length === 2 && parts[1] === "Main.java" && SLUG.test(parts[0]) ? parts[0] : null;
}

// The member already wrote something for this exercise (for example while Pro was active).
export async function hasCode(root: string, slug: string): Promise<boolean> {
  return fs.readFile(mainFile(root, slug), "utf8").then((text) => text.trim() !== "", () => false);
}

// Writes the starter only when the file does not exist yet, or is still blank (a Pro exercise opened before Pro has no
// starter): the user's code is never overwritten.
export async function ensureStarter(root: string, slug: string, starter: string): Promise<{ file: string; created: boolean }> {
  const file = mainFile(root, slug);
  await fs.mkdir(path.dirname(file), { recursive: true });
  try {
    await fs.writeFile(file, starter, { flag: "wx" });
    return { file, created: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    if (starter && !(await fs.readFile(file, "utf8")).trim()) {
      await fs.writeFile(file, starter);
      return { file, created: true };
    }
    return { file, created: false };
  }
}
