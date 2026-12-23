import type { CoverId } from "@/features/notebook/notebook-cover";

export type Tier = "free" | "pro" | "max";

// Màu của ba gói (bìa Sổ tay, data-nb-book): dùng ở bảng "gói này mở gì", thẻ gói và đầu cột bảng so sánh.
export const TIER_COVERS: Record<Tier, CoverId> = { free: "database", pro: "java-core", max: "java-concurrency" };
