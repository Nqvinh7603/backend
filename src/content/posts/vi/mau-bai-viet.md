---
title: "Mẫu bài viết"
description: "Bài nháp mẫu, chỉ hiện khi chạy dev. Xem file này để biết Markdown hỗ trợ những gì."
date: 2026-11-08
tags: [mau, java, system-design]
draft: true
---

Bài này để `draft: true` nên không xuất hiện trên site thật. Bỏ dòng đó đi là bài được đăng.

## Khối code

```java
public record Order(long id, String status) {
    boolean isPaid() {
        return "PAID".equals(status);
    }
}
```

## Sơ đồ

Viết sơ đồ bằng khối `mermaid`:

```mermaid
flowchart LR
  Client --> LB[Load balancer]
  LB --> A[Service A]
  LB --> B[Service B]
  A --> DB[(PostgreSQL)]
  B --> DB
```

## Bảng và trích dẫn

| Cách làm | Ưu điểm | Nhược điểm |
| --- | --- | --- |
| Cache-aside | Đơn giản | Dữ liệu có thể cũ |
| Write-through | Dữ liệu mới | Ghi chậm hơn |

> Một câu cần nhớ thì để ở đây.

### Danh sách

- Mục thứ nhất
- Mục thứ hai có [liên kết](https://portfolio.vinhnq.com)

1. Bước một
2. Bước hai
