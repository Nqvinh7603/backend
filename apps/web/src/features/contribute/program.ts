import { localePath, type Locale } from "@/lib/i18n";
import { MAX_BODY, MAX_CONTEXT, MAX_CREDIT, MAX_TITLE } from "./strings";

// Logic thuần của chương trình đóng góp (test được): đọc `contributor:` trong frontmatter, kiểm form trước khi gửi,
// dựng body gửi API và link tới nội dung đã lên trang.

export type ProgramType = "QUESTION" | "POST";
export type Level = "junior" | "mid" | "senior";

// Frontmatter `contributor: <tên>` (docs/content-style.md): chuỗi 1–60 ký tự sau khi bỏ khoảng trắng; sai dạng thì bỏ qua.
export function parseContributor(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = value.trim().replace(/\s+/g, " ");
  return name && name.length <= MAX_CREDIT ? name : undefined;
}

export type SubmissionForm = {
  type: ProgramType;
  topic: string;
  level: Level;
  title: string;
  body: string;
  context: string;
  creditName: string;
  anonymous: boolean;
  acceptTerms: boolean;
};

export type SubmissionError = "title" | "body" | "topic" | "context" | "credit" | "terms";

// Lỗi theo trường, cùng luật với API (ContributionController.ProgramSubmissionRequest + NewContribution).
export function validateSubmission(form: SubmissionForm): SubmissionError[] {
  const errors: SubmissionError[] = [];
  const title = form.title.trim();
  if (!title || title.length > MAX_TITLE) errors.push("title");
  if (!form.body.trim() || form.body.length > MAX_BODY[form.type]) errors.push("body");
  if (form.type === "QUESTION" && !form.topic) errors.push("topic");
  if (form.context.length > MAX_CONTEXT) errors.push("context");
  if (!form.anonymous && form.creditName.trim().length > MAX_CREDIT) errors.push("credit");
  if (!form.acceptTerms) errors.push("terms");
  return errors;
}

export function submissionBody(form: SubmissionForm, locale: Locale, termsVersion: string) {
  const credit = form.anonymous ? "" : form.creditName.trim();
  return {
    type: form.type,
    topic: form.topic || undefined,
    level: form.level,
    locale,
    title: form.title.trim(),
    body: form.body,
    context: form.context.trim() || undefined,
    creditName: credit || undefined,
    acceptTerms: form.acceptTerms,
    termsVersion,
  };
}

// Link tới nội dung một đóng góp đã thành (quản trị điền content_slug): câu hỏi theo chủ đề, bài viết theo slug.
export function contentHref(locale: Locale, item: { type: string; topic?: string | null; contentSlug?: string | null }): string | undefined {
  if (!item.contentSlug) return undefined;
  if (item.type === "POST") return localePath(locale, `/posts/${item.contentSlug}/`);
  if (item.type === "QUESTION" && item.topic) return localePath(locale, `/interview/${item.topic}/${item.contentSlug}/`);
  return undefined;
}
