import type { Notebook } from "../types";

// Ba cuốn chưa viết trang nào: có trong mục lục (tên, giá, danh sách trang "Sắp ra") để người đọc thấy cả bộ.
export const javaConcurrency: Notebook = {
  id: "java-concurrency",
  title: { vi: "Java concurrency", en: "Java concurrency" },
  summary: {
    vi: "Thread, synchronized và volatile, executor, CompletableFuture, virtual thread.",
    en: "Threads, synchronized and volatile, executors, CompletableFuture, virtual threads.",
  },
  priceVnd: 59_000,
  pages: [
    {
      id: "threads",
      title: { vi: "Thread", en: "Threads" },
      topics: ["concurrency"],
      soon: true,
    },
    {
      id: "synchronized-volatile",
      title: {
        vi: "synchronized và volatile",
        en: "synchronized and volatile",
      },
      topics: ["concurrency"],
      soon: true,
    },
    {
      id: "executors",
      title: {
        vi: "Executor và thread pool",
        en: "Executors and thread pools",
      },
      topics: ["concurrency"],
      soon: true,
    },
    {
      id: "completable-future",
      title: { vi: "CompletableFuture", en: "CompletableFuture" },
      topics: ["concurrency"],
      soon: true,
    },
    {
      id: "virtual-threads",
      title: { vi: "Virtual thread", en: "Virtual threads" },
      topics: ["concurrency", "jvm"],
      soon: true,
    },
  ],
};

export const systemDesign: Notebook = {
  id: "system-design",
  title: { vi: "System design", en: "System design" },
  summary: {
    vi: "Cache, hàng đợi, mở rộng hệ thống và nhất quán dữ liệu.",
    en: "Caching, queues, scaling and data consistency.",
  },
  priceVnd: 79_000,
  pages: [
    {
      id: "caching",
      title: { vi: "Cache", en: "Caching" },
      topics: ["caching-redis"],
      soon: true,
    },
    {
      id: "queues",
      title: { vi: "Hàng đợi", en: "Queues" },
      topics: ["messaging-kafka"],
      soon: true,
    },
    {
      id: "scaling",
      title: { vi: "Mở rộng hệ thống", en: "Scaling" },
      topics: ["system-design"],
      soon: true,
    },
    {
      id: "consistency",
      title: { vi: "Nhất quán dữ liệu", en: "Consistency" },
      topics: ["microservices", "system-design"],
      soon: true,
    },
  ],
};

export const dockerDevops: Notebook = {
  id: "docker-devops",
  title: { vi: "Docker và DevOps", en: "Docker and DevOps" },
  summary: {
    vi: "Image và container, Docker Compose, CI/CD cơ bản.",
    en: "Images and containers, Docker Compose, CI/CD basics.",
  },
  priceVnd: 39_000,
  pages: [
    {
      id: "images-containers",
      title: { vi: "Image và container", en: "Images and containers" },
      topics: ["devops"],
      soon: true,
    },
    {
      id: "compose",
      title: { vi: "Docker Compose", en: "Docker Compose" },
      topics: ["devops"],
      soon: true,
    },
    {
      id: "ci-cd",
      title: { vi: "CI/CD cơ bản", en: "CI/CD basics" },
      topics: ["devops"],
      soon: true,
    },
  ],
};
