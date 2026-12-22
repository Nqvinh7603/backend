import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AWS_SAMPLE, INCIDENT_SAMPLE, REVIEW_SAMPLE, SAMPLE_TITLES } from "./content";

// Bài mẫu mở cho khách: không được chứa gì của bài thuộc gói (đề, code, lỗi, gợi ý, lời giải).
const RESOURCES = path.join(process.cwd(), "../api/src/main/resources");
const filesIn = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesIn(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
const read = (file: string) => fs.readFileSync(file, "utf8");
const normalize = (text: string) => text.replace(/\\n/g, "\n").replace(/\\"/g, '"');
const strings = (value: unknown): string[] => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []);

// Câu và dòng code đủ dài để là nội dung riêng, không phải cú pháp chung như "@Service".
const pieces = (value: unknown) => strings(value).flatMap((text) => text.split("\n")).map((text) => text.trim()).filter((text) => text.length >= 32);

describe("open practice samples", () => {
  it("Given the Review PR and incident samples, When compared with every paid exercise, Then no sentence or code line is shared", () => {
    const paid = ["review-pr", "incident-labs"].flatMap((dir) => filesIn(path.join(RESOURCES, dir))).map((file) => normalize(read(file)));
    const own = [...pieces(REVIEW_SAMPLE), ...pieces(REVIEW_SAMPLE.lines.map((line) => line.text)), ...pieces(INCIDENT_SAMPLE), ...pieces([SAMPLE_TITLES["review-pr"], SAMPLE_TITLES["incident-labs"]])];
    expect(own.length).toBeGreaterThan(20);
    expect(own.filter((piece) => paid.some((text) => text.includes(piece)))).toEqual([]);
  });

  it("Given the AWS sample, Then it is the free lab: same title, task, starter and check names", () => {
    const dir = path.join(RESOURCES, "aws-labs", AWS_SAMPLE.slug);
    const lab = JSON.parse(read(path.join(dir, "lab.json")));
    expect(lab.access).toBe("FREE");
    expect(SAMPLE_TITLES["aws-labs"]).toEqual(lab.title);
    expect(AWS_SAMPLE.task).toEqual(lab.task);
    expect(AWS_SAMPLE.starter.trim()).toBe(read(path.join(dir, "starter.sh")).trim());
    expect(AWS_SAMPLE.checks.map((check) => check.title)).toEqual(lab.checks.map((check: { title: unknown }) => check.title));
  });

  it("Given the AWS sample, Then no hint, explanation, takeaway or solution line is in it, not even of the free lab", () => {
    const shown = JSON.stringify(AWS_SAMPLE);
    for (const slug of fs.readdirSync(path.join(RESOURCES, "aws-labs"))) {
      const dir = path.join(RESOURCES, "aws-labs", slug);
      const lab = JSON.parse(read(path.join(dir, "lab.json")));
      const starter = fs.readdirSync(dir).filter((name) => name.startsWith("starter")).map((name) => read(path.join(dir, name))).join("\n");
      const solution = fs.readdirSync(dir).filter((name) => name.startsWith("solution")).flatMap((name) => read(path.join(dir, name)).split("\n"));
      const secret = [...strings(lab.hints), ...strings(lab.takeaway), ...lab.checks.flatMap((check: { explain: unknown }) => strings(check.explain)), ...solution.filter((row) => row.trim().length >= 20 && !starter.includes(row.trim()))];
      expect(secret.length).toBeGreaterThan(0);
      expect(secret.filter((text) => shown.includes(JSON.stringify(text.trim()).slice(1, -1))), slug).toEqual([]);
    }
  });

  it("Given the review sample, Then every finding points at lines the PR added", () => {
    for (const finding of REVIEW_SAMPLE.findings) {
      const rows = REVIEW_SAMPLE.lines.slice(finding.from - 1, finding.to);
      expect(rows).toHaveLength(finding.to - finding.from + 1);
      expect(rows.every((row) => row.kind === "ADD")).toBe(true);
    }
  });

  it("Given the incident sample, Then exactly one option is the root cause and every option explains itself in both languages", () => {
    expect(INCIDENT_SAMPLE.options.filter((option) => option.id === INCIDENT_SAMPLE.answer)).toHaveLength(1);
    for (const option of INCIDENT_SAMPLE.options) expect(option.reply.vi && option.reply.en).toBeTruthy();
  });
});
