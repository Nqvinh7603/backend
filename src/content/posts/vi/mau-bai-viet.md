---
title: "Mẫu bài viết"
access: pro
description: "Bài nháp mẫu theo khung v2 \"Gọn, dễ hiểu\", chỉ hiện khi chạy dev. Quy tắc từng phần ở src/content/posts/README.md."
date: 2026-11-08
tags: [mau, java, system-design]
draft: true
---

> Cụm bài **Tên cụm**: **1. Bài này** · [2. Bài sau](/posts/mau-bai-viet)

:::summary
```mermaid
flowchart LR
  P["Vấn đề"] --> I["Ý chính"]
  I --> J["Trong Java"]
  J --> A["Duyệt code AI viết"]
```

- Ý 1: vấn đề là gì, bằng một câu có số.
- Ý 2: bản chất, không gắn ngôn ngữ.
- Ý 3: quy tắc chọn công cụ.
- Ý 4: bẫy số 1.
- Ý 5: điều phải tự kiểm khi AI viết code.

**Đọc tiếp nếu:** bạn đang gặp tình huống X hoặc sắp duyệt code có Y.
:::

## 1. Vấn đề

Tối đa 3 dòng: một tình huống thật, có số. Không định nghĩa, không code.

## 2. Ý chính

Giải thích bằng lời thường, mỗi câu một ý. **In đậm** từ khoá; thuật ngữ tiếng Anh lần đầu kèm giải nghĩa.

### 2.1 Câu hỏi người đọc sẽ hỏi?

| Dạng | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Dạng 1 | thấy gì ở production | vì sao |

### 2.2 Chọn gì?

| Cách làm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cache-aside | đọc nhiều, chấp nhận dữ liệu cũ vài giây | cần đọc ngay giá trị vừa ghi |
| Write-through | cần dữ liệu mới | ghi nhiều, ghi chậm không chấp nhận được |

## 3. Trong Java

Một câu nêu công cụ chuẩn.

```java
record Order(long id, String status) {
    boolean isPaid() { return "PAID".equals(status); }
}
new Order(1, "PAID").isPaid();   // true
```

Ngôn ngữ khác: Go …; Node.js ….

::::deep[Tên mô tả nội dung gập]
Tối đa hai khối gập như thế này. Chỉ để thứ kỹ sư thật sự cần mà không vừa phần trên.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh test, sinh dữ liệu, tóm tắt log dài.

**Tự kiểm trong code AI viết:**

- [ ] Mục kiểm được bằng mắt hoặc bằng lệnh.
- [ ] …
- [ ] …

## 5. Bài tập

### Bài 1: Duyệt đoạn code AI viết

Đoạn code có một lỗi tinh vi, kèm mô tả tự tin của AI.

::::deep[Lời giải Bài 1]
Lỗi, test chứng minh, bản sửa.
::::

## Tóm tắt

- Ý đọc thuộc 1.
- Ý đọc thuộc 2.
- Ý đọc thuộc 3.
