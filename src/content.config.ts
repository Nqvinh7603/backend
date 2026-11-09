import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const posts = defineCollection({
  // Bài nằm ở vi/<slug>.md hoặc en/<slug>.md. Cùng slug nghĩa là bản dịch của nhau.
  loader: glob({ pattern: "{vi,en}/[^_]*.{md,mdx}", base: "./src/content/posts" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    tags: z.array(z.string().regex(/^[a-z0-9-]+$/, "Tag viết thường, nối bằng dấu gạch ngang")).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };
