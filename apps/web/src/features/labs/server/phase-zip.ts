import "server-only";
import fs from "node:fs";
import path from "node:path";
import { projectPhases } from "@shared/data/project";
import { phaseZipName } from "../phase-kit-files";
import { buildZip, type ZipEntry } from "./zip";

// Bộ mã của một chặng MiniWallet dưới dạng zip, đóng lúc next build từ projects/miniwallet (route
// /downloads/miniwallet/<file>.zip dựng tĩnh, không file nào phải commit). Trong zip: README, starter, acceptance,
// solution của chặng, cộng .gitignore và .gitattributes ở gốc dự án (để git init ngay trong thư mục giải nén).
const projectDir = () => path.join(/*turbopackIgnore: true*/ process.cwd(), "../../projects/miniwallet");
const ROOT_FILES = [".gitattributes", ".gitignore"];
// Như projects/miniwallet/.gitignore: rác của lần build / IDE ở máy mình không được lọt vào zip (test so với git ls-files).
const IGNORED = /^(target|\.idea|\.vscode|\.DS_Store|.*\.iml)$/;

function walk(dir: string, prefix: string): ZipEntry[] {
  return fs.readdirSync(/*turbopackIgnore: true*/ dir, { withFileTypes: true }).flatMap((entry) => {
    if (IGNORED.test(entry.name)) return [];
    const file = path.join(/*turbopackIgnore: true*/ dir, entry.name);
    return entry.isDirectory() ? walk(file, `${prefix}${entry.name}/`) : [read(file, `${prefix}${entry.name}`)];
  });
}

function read(file: string, name: string): ZipEntry {
  return { name, data: fs.readFileSync(/*turbopackIgnore: true*/ file), executable: (fs.statSync(/*turbopackIgnore: true*/ file).mode & 0o100) !== 0 };
}

export function phaseZipFiles() {
  return projectPhases.map((phase) => phaseZipName(phase.id));
}

export function buildPhaseZip(file: string): Buffer | null {
  const phase = projectPhases.find((item) => phaseZipName(item.id) === file);
  if (!phase) return null;
  const top = `miniwallet-${phase.id}/`;
  const root = projectDir();
  return buildZip([...ROOT_FILES.map((name) => read(path.join(/*turbopackIgnore: true*/ root, name), top + name)), ...walk(path.join(/*turbopackIgnore: true*/ root, phase.id), top)]);
}
