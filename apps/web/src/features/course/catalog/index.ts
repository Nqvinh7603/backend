import type { Locale } from "@/lib/i18n";
import type { CourseSlug } from "../gate";
import { ewallet } from "./ewallet";
import { git } from "./git";
import { review } from "./review";
import type { CourseContent, CourseEntry } from "./types";

const COURSES: Record<CourseSlug, CourseEntry> = { ewallet, git, review };

export const courseContent = (slug: CourseSlug, locale: Locale): CourseContent => COURSES[slug][locale];
