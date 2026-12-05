import type { Locale } from "@/lib/i18n";
import type { ResourceBadge, ResourceTag } from "./data";

// Chữ của trang Kho tài nguyên. Để riêng vì chỉ màn này dùng.
const strings = {
  vi: {
    title: "Kho tài nguyên",
    lead: "Tài liệu chính thức, skill cho AI agent và công cụ cho người học Java backend, xếp theo bốn bước từ nền tảng tới phỏng vấn.",
    description: "Tài liệu chính thức, skill AI agent, MCP server và công cụ cho người học Java backend: Spring, PostgreSQL, Kafka, kiểm thử, phỏng vấn.",
    step: (number: number) => `Bước ${number}`,
    count: (count: number) => `${count} tài nguyên`,
    search: "Tìm tài nguyên…",
    clearSearch: "Xoá ô tìm",
    filterLabel: "Lọc theo loại",
    all: "Tất cả",
    empty: "Không có tài nguyên nào khớp.",
    reset: "Bỏ lọc",
    external: "mở tab mới",
    unlock: (total: number) => `Tạo tài khoản miễn phí để xem đủ ${total} tài nguyên`,
    hidden: (count: number) => `Còn ${count} tài nguyên nữa trong bước này`,
    tags: {
      steelreed: "SteelReed",
      java: "Java",
      spring: "Spring",
      data: "Database",
      messaging: "Messaging",
      devops: "Hạ tầng",
      security: "Bảo mật",
      ai: "AI agent",
      skill: "Skill",
      mcp: "MCP",
      testing: "Kiểm thử",
      tooling: "Công cụ",
      interview: "Phỏng vấn",
    } satisfies Record<ResourceTag, string>,
    badges: { free: "Miễn phí", oss: "Mã nguồn mở" } satisfies Record<ResourceBadge, string>,
  },
  en: {
    title: "Resources",
    lead: "Official docs, AI agent skills and tools for Java backend learners, in four steps from the foundations to the interview.",
    description: "Official docs, AI agent skills, MCP servers and tools for Java backend learners: Spring, PostgreSQL, Kafka, testing and interviews.",
    step: (number: number) => `Step ${number}`,
    count: (count: number) => `${count} ${count === 1 ? "resource" : "resources"}`,
    search: "Search resources…",
    clearSearch: "Clear search",
    filterLabel: "Filter by type",
    all: "All",
    empty: "No resources match.",
    reset: "Clear filters",
    external: "opens in a new tab",
    unlock: (total: number) => `Create a free account to see all ${total} resources`,
    hidden: (count: number) => `${count} more ${count === 1 ? "resource" : "resources"} in this step`,
    tags: {
      steelreed: "SteelReed",
      java: "Java",
      spring: "Spring",
      data: "Database",
      messaging: "Messaging",
      devops: "Infrastructure",
      security: "Security",
      ai: "AI agents",
      skill: "Skills",
      mcp: "MCP",
      testing: "Testing",
      tooling: "Tooling",
      interview: "Interview",
    } satisfies Record<ResourceTag, string>,
    badges: { free: "Free", oss: "Open source" } satisfies Record<ResourceBadge, string>,
  },
};

export type ResourceStrings = (typeof strings)["vi"];

export function resourceStrings(locale: Locale): ResourceStrings {
  return strings[locale];
}
