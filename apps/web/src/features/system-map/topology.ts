import type { Locale } from "@/lib/i18n";

// Bản đồ hệ thống của SteelReed (làm mới giao diện 22/12/2026): một hệ thống bán hàng nhỏ, cùng một hình ở mọi nơi. Chủ đề đang
// học là một vị trí trên bản đồ: ký hiệu nhỏ (locator.tsx) tô đặc đúng khối, bản lớn (system-map.tsx) chạy được từng tình huống.
export const PARTS = ["client", "lb", "api1", "ci", "api2", "redis", "db", "kafka", "worker"] as const;
export type PartId = (typeof PARTS)[number];
export type EdgeId = "in" | "lb1" | "lb2" | "deploy" | "redis" | "db" | "kafka" | "work";
export type Text = Record<Locale, string>;

export const PART_NAMES: Record<PartId, Text> = {
  client: { vi: "Người dùng", en: "Users" },
  lb: { vi: "Load balancer", en: "Load balancer" },
  api1: { vi: "Order API 1", en: "Order API 1" },
  ci: { vi: "CI/CD", en: "CI/CD" },
  api2: { vi: "Order API 2", en: "Order API 2" },
  redis: { vi: "Redis", en: "Redis" },
  db: { vi: "PostgreSQL", en: "PostgreSQL" },
  kafka: { vi: "Kafka", en: "Kafka" },
  worker: { vi: "Worker", en: "Worker" },
};

const API: readonly PartId[] = ["api1", "api2"];

// Chủ đề phỏng vấn nằm ở khối nào. Rỗng = ngoài hệ thống (làm việc với AI, câu hỏi hành vi): ký hiệu chỉ có nét, không khối nào tô.
export const TOPIC_PARTS: Record<string, readonly PartId[]> = {
  "java-core": API,
  "collections-dsa": API,
  concurrency: API,
  jvm: API,
  "oop-design": API,
  "web-api": ["lb", ...API],
  "spring-boot": API,
  "jpa-hibernate": [...API, "db"],
  testing: ["ci"],
  "automation-testing": ["ci"],
  "sql-queries": ["db"],
  transactions: ["db"],
  "data-modeling": ["db"],
  "caching-redis": ["redis"],
  "messaging-kafka": ["kafka", "worker"],
  microservices: ["api1", "api2", "worker"],
  "system-design": ["lb", "api1", "api2", "redis", "db", "kafka"],
  devops: ["ci"],
  security: ["lb"],
  "ai-llm": [],
  behavioral: [],
};

export const partsOfTopics = (topics: readonly string[]): PartId[] => PARTS.filter((part) => topics.some((topic) => TOPIC_PARTS[topic]?.includes(part)));

// Hình học: x là phần trăm bề ngang khung, y là px, nên bản đồ giãn theo khung mà chữ không co. `wide` cho khung rộng,
// `tall` cho điện thoại và cột hẹp (chọn bằng container query trong system-map.css).
export type Box = { x: number; y: number; w: number };
export type Line = { edge: EdgeId | null; from: readonly [number, number]; to: readonly [number, number] };
export type Layout = { height: number; nodeHeight: number; boxes: Record<PartId, Box>; lines: readonly Line[] };

export const WIDE: Layout = {
  height: 270,
  nodeHeight: 60,
  boxes: {
    client: { x: 0, y: 135, w: 12 },
    lb: { x: 18.5, y: 135, w: 13 },
    api1: { x: 41, y: 31, w: 14 },
    ci: { x: 41, y: 135, w: 14 },
    api2: { x: 41, y: 239, w: 14 },
    redis: { x: 67, y: 31, w: 14 },
    db: { x: 67, y: 135, w: 14 },
    kafka: { x: 67, y: 239, w: 14 },
    worker: { x: 88, y: 239, w: 12 },
  },
  lines: [
    { edge: "in", from: [12, 135], to: [18.5, 135] },
    { edge: "in", from: [31.5, 135], to: [36.5, 135] },
    { edge: "lb1", from: [36.5, 135], to: [36.5, 31] },
    { edge: "lb1", from: [36.5, 31], to: [41, 31] },
    { edge: "lb2", from: [36.5, 135], to: [36.5, 239] },
    { edge: "lb2", from: [36.5, 239], to: [41, 239] },
    { edge: "deploy", from: [48, 105], to: [48, 61] },
    { edge: "deploy", from: [48, 165], to: [48, 209] },
    { edge: null, from: [55, 31], to: [61, 31] },
    { edge: null, from: [55, 239], to: [61, 239] },
    { edge: null, from: [61, 31], to: [61, 239] },
    { edge: "redis", from: [61, 31], to: [67, 31] },
    { edge: "db", from: [61, 135], to: [67, 135] },
    { edge: "kafka", from: [61, 239], to: [67, 239] },
    { edge: "work", from: [81, 239], to: [88, 239] },
  ],
};

export const TALL: Layout = {
  height: 344,
  nodeHeight: 52,
  boxes: {
    client: { x: 0, y: 27, w: 42 },
    lb: { x: 58, y: 27, w: 42 },
    api1: { x: 0, y: 125, w: 31 },
    ci: { x: 34.5, y: 125, w: 31 },
    api2: { x: 69, y: 125, w: 31 },
    redis: { x: 0, y: 231, w: 31 },
    db: { x: 34.5, y: 231, w: 31 },
    kafka: { x: 69, y: 231, w: 31 },
    worker: { x: 69, y: 317, w: 31 },
  },
  lines: [
    { edge: "in", from: [42, 27], to: [58, 27] },
    { edge: "in", from: [79, 53], to: [79, 76] },
    { edge: "lb1", from: [79, 76], to: [15.5, 76] },
    { edge: "lb1", from: [15.5, 76], to: [15.5, 99] },
    { edge: "lb2", from: [79, 76], to: [84.5, 76] },
    { edge: "lb2", from: [84.5, 76], to: [84.5, 99] },
    { edge: "deploy", from: [34.5, 125], to: [31, 125] },
    { edge: "deploy", from: [65.5, 125], to: [69, 125] },
    { edge: null, from: [15.5, 151], to: [15.5, 178] },
    { edge: null, from: [84.5, 151], to: [84.5, 178] },
    { edge: null, from: [15.5, 178], to: [84.5, 178] },
    { edge: "redis", from: [15.5, 178], to: [15.5, 205] },
    { edge: "db", from: [50, 178], to: [50, 205] },
    { edge: "kafka", from: [84.5, 178], to: [84.5, 205] },
    { edge: "work", from: [84.5, 257], to: [84.5, 291] },
  ],
};
