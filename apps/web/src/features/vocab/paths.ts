// Ba tab của Từ vựng, mỗi tab một URL (path không có /en). Dùng cho thanh tab và sitemap.
export type VocabTab = "terms" | "phrases" | "practice";
export const VOCAB_PATHS: Record<VocabTab, string> = { terms: "/vocab/", phrases: "/vocab/phrases/", practice: "/vocab/practice/" };
