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

## Đề mục gọi tên chuyện của bài này

Người đọc thử cách đầu tiên họ nghĩ ra, và nó gãy ở đâu đó. Cho họ thấy chỗ gãy.

```java
record Order(long id, String status) {
    boolean isPaid() { return "PAID".equals(status); }
}
new Order(1, "PAID").isPaid();   // true
```

Rồi mới tới khái niệm, vì giờ họ đã cần nó. Hai cách làm thì so bằng lời, nói rõ mình chọn cách nào và lúc nào thì đổi ý.

## Bài tập

### Bài 1: một việc người đi làm gặp thật

Đề bài.

::::deep[Lời giải Bài 1]
Lời giải.
::::
