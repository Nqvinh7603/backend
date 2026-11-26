---
title: "Mẫu bài viết"
description: "Bài nháp mẫu theo khung \"Vấn đề trước, thời AI\", chỉ hiện khi chạy dev. Quy tắc từng phần ở src/content/posts/README.md."
date: 2026-11-08
tags: [mau, java, system-design]
draft: true
---

> Cụm bài **Tên cụm**: **1. Bài này** · [2. Bài sau](/posts/mau-bai-viet)

:::summary
```mermaid
flowchart LR
  P["Vấn đề"] --> W["Vì sao xảy ra"]
  W --> M["Cách nghĩ để chọn"]
  M --> J["Làm trong Java"]
  J --> A["Duyệt code AI viết"]
```

- Ý 1: vấn đề là gì, bằng một câu có số.
- Ý 2: bản chất, không gắn ngôn ngữ.
- Ý 3: quy tắc chọn công cụ.
- Ý 4: bẫy số 1.
- Ý 5: điều phải tự kiểm khi AI viết code.

**Đọc tiếp nếu:** bạn đang gặp tình huống X hoặc sắp duyệt code có Y.
:::

## 1. Vấn đề thật

Tối đa 3 dòng: một tình huống ai cũng nhận ra, có số. Không định nghĩa, không code.

## 2. Vì sao xảy ra

**Ý chính:** bản chất vấn đề trong một câu.

```mermaid
flowchart LR
  Client --> LB[Load balancer]
  LB --> A[Service A]
  LB --> B[Service B]
  A --> DB[(PostgreSQL)]
  B --> DB
```

| Dạng | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Dạng 1 | thấy gì ở production | vì sao |

## 3. Mô hình tư duy

**Ý chính:** câu hỏi cần tự đặt ra trước khi chọn.

| Cách làm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cache-aside | đọc nhiều, chấp nhận dữ liệu cũ vài giây | cần đọc ngay giá trị vừa ghi |
| Write-through | cần dữ liệu mới | ghi nhiều, ghi chậm không chấp nhận được |

## 4. Trong Java

**Ý chính:** công cụ chuẩn và cú pháp tối thiểu.

```java
public record Order(long id, String status) {
    boolean isPaid() {
        return "PAID".equals(status);
    }
}
```

Ngôn ngữ khác: Go …; C# …; Node.js ….

::::deep[Demo đầy đủ và kết quả chạy]
Code dài, bảng tra cứu, kết quả chạy để ở đây.
::::

:::pitfall[Tiêu đề bẫy là một câu khẳng định]{level=mid}
Nội dung ngắn, có số.
:::

## 5. Làm việc với AI

**Ý chính:** AI làm tốt phần nào, phần nào phải tự kiểm.

**Giao cho AI:** sinh test, sinh dữ liệu, tóm tắt log dài.

**Tự kiểm trong code AI viết:**

- [ ] Mục kiểm được bằng mắt hoặc bằng lệnh.
- [ ] …

**Prompt mẫu:**

```text
Ngữ cảnh, yêu cầu, ràng buộc, và "chưa sửa code cho tới khi tôi đồng ý".
```

## 6. Bài tập thời AI

### Bài 1: Duyệt đoạn code AI viết

Đoạn code có một lỗi tinh vi, kèm mô tả tự tin của AI.

::::deep[Lời giải Bài 1]
Lỗi, test chứng minh, bản sửa.
::::

### Bài 2: Chọn giữa hai thiết kế

::::deep[Lời giải Bài 2]
Lựa chọn, lý do, điều kiện làm lựa chọn đổi.
::::

## Ghi nhớ

- [ ] Giải thích được vấn đề bằng một tình huống có số.
- [ ] Chọn đúng công cụ theo bảng ở mục 3.
- [ ] Duyệt code AI viết theo checklist ở mục 5.
