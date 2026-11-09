// Tạo khung bài mới: npm run new -- "Tiêu đề" [vi|en] [slug]
// Bản dịch phải dùng đúng slug của bài gốc thì nút chuyển ngôn ngữ mới hiện.
import { mkdir, writeFile } from "node:fs/promises";

const [title, locale = "vi", slugArg] = process.argv.slice(2);

if (!title || !["vi", "en"].includes(locale)) {
  console.error('Cách dùng: npm run new -- "Tiêu đề" [vi|en] [slug]');
  process.exit(1);
}

const slug = slugArg ?? title
  .normalize("NFD")
  .replace(/\p{Diacritic}/gu, "")
  .replace(/[đĐ]/g, "d")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const directory = new URL(`../src/content/posts/${locale}/`, import.meta.url);
const file = new URL(`${slug}.md`, directory);
const body = `---
title: ${JSON.stringify(title)}
description: ""
date: ${today}
tags: []
draft: true
---

`;

await mkdir(directory, { recursive: true });
try {
  await writeFile(file, body, { flag: "wx" });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.error(`Đã có bài này rồi: src/content/posts/${locale}/${slug}.md`);
  process.exit(1);
}
console.log(`src/content/posts/${locale}/${slug}.md`);
