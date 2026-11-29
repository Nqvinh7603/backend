import type { ExerciseStatus } from "./filters";

export type NextUpJava = { slug: string; title: string; status: ExerciseStatus | undefined };
export type NextUpSql = { slug: string; title: string; solved: boolean };
export type NextUpLab = { slug: string; title: string; done: number; total: number };
export type NextUp = { track: "java" | "sql" | "lab"; slug: string; title: string; started: boolean };

// Thẻ "Tiếp tục" trên /project/: việc đang dở trước (bài Java đang làm, rồi lab đã tick một phần), sau đó việc mới
// theo thứ tự trang (bài Java, bài SQL, lab). Mỗi danh sách đã theo thứ tự hiển thị. Hết việc thì null.
export function pickNextUp({ java, sql, labs }: { java: NextUpJava[]; sql: NextUpSql[]; labs: NextUpLab[] }): NextUp | null {
  const attempted = java.find((item) => item.status === "attempted");
  if (attempted) return { track: "java", slug: attempted.slug, title: attempted.title, started: true };
  const startedLab = labs.find((lab) => lab.done > 0 && lab.done < lab.total);
  if (startedLab) return { track: "lab", slug: startedLab.slug, title: startedLab.title, started: true };
  const javaTodo = java.find((item) => item.status !== "done");
  if (javaTodo) return { track: "java", slug: javaTodo.slug, title: javaTodo.title, started: false };
  const sqlTodo = sql.find((item) => !item.solved);
  if (sqlTodo) return { track: "sql", slug: sqlTodo.slug, title: sqlTodo.title, started: false };
  const labTodo = labs.find((lab) => lab.total > 0 && lab.done < lab.total);
  if (labTodo) return { track: "lab", slug: labTodo.slug, title: labTodo.title, started: false };
  return null;
}
