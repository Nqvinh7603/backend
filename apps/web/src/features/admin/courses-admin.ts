// Màn Khoá học của khu quản trị (26/12/2026): bao nhiêu người tham gia và những ai. Phần thuần, có test. Kiểu dữ liệu của
// GET /api/admin/courses/stats và /learners, bộ lọc trong URL (?course=&via=&q=&page=&size=).
import { readEnum } from "@/lib/url-state";
import { pagingQuery, readPaging, type Paging } from "./table-state";

export const LEARNER_VIAS = ["all", "FREE", "BOUGHT", "MAX", "TRIAL", "STAFF"] as const;
export type LearnerVia = Exclude<(typeof LEARNER_VIAS)[number], "all">;
export type CourseStats = { course: string; title: string; free: boolean; chapters: number; joined: number; joined7d: number; bought: number; max: number; trial: number; started: number; finished: number };
export type Learner = { userId: number; name?: string | null; email: string; course: string; via: LearnerVia; joinedAt: string; done: number; chapters: number; lastChapter?: number | null; lastReadAt?: string | null };
export type LearnerPage = { items: Learner[]; total: number; page: number; size: number };

export const LEARNERS_DEFAULTS = { course: "all", via: "all", page: "1" };
export type LearnersView = { course: string; via: (typeof LEARNER_VIAS)[number]; query: string; paging: Paging };

type Params = { get(name: string): string | null };

export function readLearnersView(params: Params): LearnersView {
  const course = params.get("course") ?? "all";
  return { course: /^[a-z0-9-]{2,32}$/.test(course) ? course : "all", via: readEnum(params, "via", LEARNER_VIAS, "all"), query: params.get("q") ?? "", paging: readPaging(params) };
}

export function learnersPath({ course, via, query, paging }: LearnersView): string {
  const request = new URLSearchParams(pagingQuery(paging));
  if (course !== "all") request.set("course", course);
  if (via !== "all") request.set("via", via);
  if (query.trim()) request.set("q", query.trim().slice(0, 100));
  return `/admin/courses/learners?${request}`;
}

export const hasLearnerFilters = ({ course, via, query }: LearnersView) => course !== "all" || via !== "all" || query.trim() !== "";
export const donePercent = ({ done, chapters }: Pick<Learner, "done" | "chapters">) => (chapters > 0 ? Math.min(100, Math.round((done / chapters) * 100)) : 0);
