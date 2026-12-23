import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { projectPhases } from "@shared/data/project";
import { phaseKitCommand, phaseKitUrl, phaseZipName } from "../phase-kit-files";
import { buildPhaseZip, phaseZipFiles } from "./phase-zip";

vi.mock("server-only", () => ({}));

const ROOT = path.resolve(__dirname, "../../../../../..");
const PROJECT = "projects/miniwallet";

// Đọc lại zip qua central directory, không dùng code đang được kiểm.
function readZip(zip: Buffer) {
  const files = new Map<string, { data: Buffer; mode: number }>();
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    expect(zip.readUInt32LE(at)).toBe(0x02014b50);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    const local = zip.readUInt32LE(at + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    files.set(name, { data: inflateRawSync(zip.subarray(start, start + size)), mode: zip.readUInt32LE(at + 38) >>> 16 });
    at += 46 + nameLength;
  }
  return files;
}

// File git theo dõi của một chặng (kèm quyền chạy), đặt dưới thư mục gốc của zip.
function tracked(phaseId: string) {
  const out = execFileSync("git", ["ls-files", "-s", "--", `${PROJECT}/.gitattributes`, `${PROJECT}/.gitignore`, `${PROJECT}/${phaseId}`], { cwd: ROOT, encoding: "utf8" });
  return out.trim().split("\n").map((line) => {
    const [meta, file] = line.split("\t");
    return { file, mode: meta.split(" ")[0], name: `miniwallet-${phaseId}/${file.slice(PROJECT.length + 1).replace(`${phaseId}/`, "")}` };
  });
}

describe("MiniWallet phase zips", () => {
  it.each(projectPhases.map((phase) => phase.id))("Given %s, When zipping, Then the zip holds exactly the tracked files with their content and modes", (phaseId) => {
    const files = readZip(buildPhaseZip(phaseZipName(phaseId))!);
    const expected = tracked(phaseId);
    expect([...files.keys()].sort()).toEqual(expected.map((item) => item.name).sort());
    for (const { file, name, mode } of expected) {
      expect(files.get(name)!.data.equals(fs.readFileSync(path.join(ROOT, file))), name).toBe(true);
      expect(files.get(name)!.mode.toString(8), name).toBe(mode);
    }
    for (const part of ["README.md", "starter/pom.xml", "starter/mvnw", "solution/pom.xml"]) expect(files.has(`miniwallet-${phaseId}/${part}`), part).toBe(true);
  });

  it("Given the same files, When zipping twice, Then the bytes are identical", () => {
    const file = phaseZipName("phase-0");
    expect(buildPhaseZip(file)!.equals(buildPhaseZip(file)!)).toBe(true);
  });

  it("Given an unknown name, When asking for it, Then there is no zip", () => {
    expect(buildPhaseZip("miniwallet-phase-99.zip")).toBeNull();
    expect(buildPhaseZip("../package.json")).toBeNull();
  });

  it("Given the exercise page, Then its link is a built file and its command starts in the unzipped folder", () => {
    for (const { id } of projectPhases) {
      expect(phaseZipFiles()).toContain(phaseKitUrl(id).split("/").pop());
      const folder = phaseKitCommand(id).match(/^cd (\S+) && \.\/mvnw verify$/)![1];
      expect(readZip(buildPhaseZip(phaseZipName(id))!).has(`${folder}/mvnw`)).toBe(true);
    }
  });
});
