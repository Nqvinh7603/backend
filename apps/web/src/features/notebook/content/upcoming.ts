import type { Notebook } from "../types";

// Cuốn chưa viết trang nào: có trong mục lục (tên, giá, danh sách trang "Sắp ra") để người đọc thấy cả bộ.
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
