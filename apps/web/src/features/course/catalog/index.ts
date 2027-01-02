import type { Locale } from "@/lib/i18n";
import type { CourseSlug } from "../gate";
import { enterprise } from "./enterprise";
import { ewallet } from "./ewallet";
import { git } from "./git";
import { kafkaRedis } from "./kafka-redis";
import { review } from "./review";
import { security } from "./security";
import { springAi } from "./spring-ai";
import { sql } from "./sql";
import type { CourseContent, CourseEntry } from "./types";

const COURSES: Record<CourseSlug, CourseEntry> = { ewallet, enterprise, sql, security, "kafka-redis": kafkaRedis, "spring-ai": springAi, git, review };

export const courseContent = (slug: CourseSlug, locale: Locale): CourseContent => COURSES[slug][locale];

// Tên khoá khi vẽ ở tiêu đề: "Spring Boot" không bị cắt làm đôi lúc xuống dòng.
export const headingTitle = (title: string) => title.replaceAll("Spring Boot", "Spring\u00a0Boot");
