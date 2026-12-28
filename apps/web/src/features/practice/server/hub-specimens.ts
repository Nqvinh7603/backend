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
    java: { task: javaTask(exercises.find((item) => item.slug === sampleSlug("java"))?.statement ?? ""), code: (starter ?? "").trim() },
    labs: labs.slice(0, 5).map((lab) => lab.title),
  };
}

// Đề SQL viết theo khuôn: đoạn dưới tiêu đề đậm thứ nhất là yêu cầu, dòng cuối liệt kê các cột phải trả về.
export function sqlSpecimen(prompt: string): SpecimenData["sql"] {
  const [, task = ""] = /\*\*[^*\n]+\*\*\n\n([^\n]+)\n\n\*\*[^*\n]+\*\*\n\n- /.exec(prompt) ?? [];
  const lastLine = prompt.trim().split("\n").at(-1) ?? "";
  return { task: task.replace(/[*`]/g, ""), columns: [...lastLine.matchAll(/`([^`]+)`/g)].map((match) => match[1]) };
}

// Đề Java mở đầu bằng một đoạn tình huống, rồi "**Yêu cầu**" và một đoạn nói phải làm gì: khung xem mẫu chỉ cần đoạn sau.
export function javaTask(statement: string): string {
  const [, task = ""] = /\*\*[^*\n]+\*\*\n\n([^\n]+)/.exec(statement) ?? [];
  return task.replace(/[*`]/g, "");
}
