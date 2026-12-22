import { describe, expect, it } from "vitest";
import { buildSheet, publicSheet } from "./sheet";

// Khung bài v2 (src/content/posts/README.md): "## Tóm tắt" / "## Summary" thay cho "## Ghi nhớ" ở cuối bài.
const post = (closing: string) => `---
title: x
---

:::summary
- Ý một
- Ý hai
:::

## 1. Vấn đề

Bán 114, kho còn -14.

## 2. Ý chính

Một dòng code là nhiều bước.

## ${closing}

- Ý để đọc thuộc
`;

describe("buildSheet", () => {
  it.each(["Tóm tắt", "Summary", "Ghi nhớ"])("bỏ mục cuối %s khỏi các ô, hộp ghi nhớ lấy từ thẻ 5 phút", (closing) => {
    const sheet = buildSheet(post(closing));
    expect(sheet.sections.map((section) => section.title)).toEqual(["Vấn đề", "Ý chính"]);
    expect(sheet.remember).toEqual(["Ý một", "Ý hai"]);
  });

  it("vẫn giữ mục có tên bắt đầu bằng Summary nhưng dài hơn", () => {
    const sheet = buildSheet(post("Summary of trade-offs"));
    expect(sheet.sections.map((section) => section.title)).toContain("Summary of trade-offs");
  });
});

describe("publicSheet", () => {
  const body = `Mở bài.

## 1. Phần ai cũng đọc được

Ý đầu tiên.

<!-- paywall -->

## 2. Phần của Pro

Ý chỉ có trong bài đủ.
`;

  it("bài miễn phí: cả bài vào sách", () => {
    expect(publicSheet({ body, access: "free" }).sections.map((section) => section.title)).toEqual(["Phần ai cũng đọc được", "Phần của Pro"]);
  });

  it.each(["pro", "pro_only"] as const)("bài %s: chỉ phần xem trước vào sách", (access) => {
    const sheet = publicSheet({ body, access });
    expect(sheet.sections.map((section) => section.title)).toEqual(["Phần ai cũng đọc được"]);
    expect(JSON.stringify(sheet)).not.toContain("Ý chỉ có trong bài đủ");
  });
});
