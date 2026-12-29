---
title: "Mẫu bài viết"
access: pro
description: "Bài nháp để thử hiển thị, chỉ hiện khi chạy dev. Cách viết ở src/content/posts/README.md."
date: 2026-11-08
tags: [mau, java, system-design]
draft: true
---

> Cụm bài **Tên cụm**: **1. Bài này** · [2. Bài sau](/posts/mau-bai-viet)

:::summary
Hai tới bốn câu, đọc riêng vẫn hiểu bài nói gì và khuyên gì. Không gạch đầu dòng.
:::

Mở bằng một chuyện cụ thể xảy ra với một người, có số. Đọc xong đoạn này người đọc phải muốn biết vì sao.

## Tên mục có tên kỹ thuật, ví dụ: So sánh chuỗi bằng equals

Bắt đầu từ cách đầu tiên người đọc nghĩ ra, rồi chỉ cho họ thấy cách đó sai ở đâu.

```java
record Order(long id, String status) {
    boolean isPaid() { return "PAID".equals(status); }
}
new Order(1, "PAID").isPaid();   // true
```

Sau đó mới giải thích khái niệm, vì lúc này người đọc đã cần nó. Nếu có hai cách làm thì so sánh bằng lời, nói rõ mình chọn cách nào và khi nào thì chọn cách kia.

## Bài tập

### Bài 1: Tên việc cần làm, có tên kỹ thuật

Đề bài là một việc người đi làm gặp thật.

::::deep[Lời giải Bài 1]
Lời giải.
::::
