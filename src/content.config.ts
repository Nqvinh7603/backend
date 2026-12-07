import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { LEVELS } from "./lib/callouts.mjs";
import { AREAS } from "./lib/taxonomy";

const posts = defineCollection({
  // Bài nằm ở vi/<slug>.md hoặc en/<slug>.md. Cùng slug nghĩa là bản dịch của nhau.
  loader: glob({ pattern: "{vi,en}/[^_]*.{md,mdx}", base: "./src/content/posts" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    // Khu vực trên roadmap, mỗi bài một khu vực. Danh sách khu vực nằm ở src/lib/taxonomy.ts.
    area: z.enum(AREAS).optional(),
    level: z.enum(LEVELS).optional(),
    // concept: bài kiến thức; til: điều mới học, ngắn; practice: bài tập, dự án.
    kind: z.enum(["concept", "til", "practice"]).default("concept"),
    series: z.string().optional(),
    tags: z.array(z.string().regex(/^[a-z0-9-]+$/, "Tag viết thường, nối bằng dấu gạch ngang")).default([]),
    // Biểu tượng ảnh bìa (bản web, apps/web/scripts/build-post-covers.mjs): slug Simple Icons ("kafka") hoặc "lucide:<tên>".
    coverIcon: z.string().optional(),
    draft: z.boolean().default(false),
    // Chương trình đóng góp: tên ghi công ("Duy N."), hiện "Đóng góp bởi …" dưới bài. Ẩn danh thì bỏ trường này.
    contributor: z.string().trim().min(1).max(60).optional(),
  }),
});

export const collections = { posts };
