import "server-only";
import { getAllLabs } from "@/features/labs/server/labs";
import { getSqlExercise } from "@/features/sql-practice/server/catalog";
import type { Locale } from "@/lib/i18n";
import type { SpecimenData } from "../hub-specimens";
import { HUB_ROWS, type HubRowKey } from "../practice-hub-model";
import { getPracticeExercises, getPracticeStarter } from "./catalog";

const sampleSlug = (key: HubRowKey) => HUB_ROWS.find((row) => row.key === key)!.samplePath.split("/").filter(Boolean).at(-1)!;

// Dữ liệu cho khung xem mẫu ở trang Luyện tập, lấy từ chính bài mẫu miễn phí của từng loại.
export async function getHubSpecimens(locale: Locale): Promise<SpecimenData> {
  const [exercises, starter, labs] = await Promise.all([getPracticeExercises(locale), getPracticeStarter(sampleSlug("java")), getAllLabs(locale)]);
  const sql = getSqlExercise(locale, sampleSlug("sql"));
  return {
    sql: sqlSpecimen(sql?.prompt ?? ""),
    java: { claim: exercises.find((item) => item.slug === sampleSlug("java"))?.aiClaim ?? "", code: methodOf(starter ?? "", "equals") },
    labs: labs.slice(0, 5).map((lab) => lab.title),
  };
}

// Đề SQL viết theo khuôn: đoạn dưới tiêu đề đậm thứ nhất là yêu cầu, dòng cuối liệt kê các cột phải trả về.
export function sqlSpecimen(prompt: string): SpecimenData["sql"] {
  const [, task = ""] = /\*\*[^*\n]+\*\*\n\n([^\n]+)\n\n\*\*[^*\n]+\*\*\n\n- /.exec(prompt) ?? [];
  const lastLine = prompt.trim().split("\n").at(-1) ?? "";
  return { task: task.replace(/[*`]/g, ""), columns: [...lastLine.matchAll(/`([^`]+)`/g)].map((match) => match[1]) };
}

// Một phương thức trong file mẫu (kèm annotation ngay trên), bỏ thụt lề chung.
export function methodOf(source: string, name: string): string {
  const lines = source.split("\n");
  const at = lines.findIndex((line) => new RegExp(`^\\s+public .*\\b${name}\\(`).test(line));
  if (at < 0) return "";
  const indent = lines[at].search(/\S/);
  const end = lines.findIndex((line, index) => index > at && line === `${" ".repeat(indent)}}`);
  const start = lines[at - 1]?.trim().startsWith("@") ? at - 1 : at;
  return lines.slice(start, end + 1).map((line) => line.slice(indent)).join("\n");
}
