---
title: "TTL trong cache là gì? Đặt TTL quá ngắn hoặc quá dài gây ra vấn đề gì, và chọn TTL thế nào?"
level: junior
access: pro
order: 130
subtopic: cache-basics
tags: [cache, ttl, stale-data, stampede]
posts: [cache-aside-va-invalidation, su-co-cache-avalanche-breakdown-penetration]
related: [redis-ttl-expiration-eviction, cache-avalanche-breakdown, cache-invalidation-delete-vs-update, cache-aside-pattern]
quiz:
  question: "Đội đặt TTL 24 giờ cho giá sản phẩm và ghi DB thì xoá key. Một lần xoá thất bại. Hậu quả là gì?"
  options:
    - "Không sao, Redis tự phát hiện DB đổi và cập nhật key"
    - "Redis báo lỗi khi đọc key đã cũ hơn DB"
    - "DB quá tải vì TTL dài làm miss nhiều hơn"
    - "Giá cũ có thể hiển thị tới 24 giờ, đến khi TTL hết hạn"
  answer: 3
  why: "TTL là lưới an toàn khi xoá chủ động thất bại; TTL càng dài thì dữ liệu cũ sống càng lâu. TTL dài không làm miss tăng, DB gánh tải là cái hại của TTL quá ngắn."
  wrong:
    - "Redis không biết gì về DB. Key chỉ đổi khi app ghi, xoá hoặc khi TTL hết."
    - "Redis không so giá trị với DB, nên nó vẫn trả giá cũ như bình thường, không báo lỗi gì."
    - "TTL dài thì key sống lâu, miss ít đi. Miss nhiều làm DB quá tải là chuyện của TTL quá ngắn."
---

## Trả lời ngắn

**TTL quá ngắn**: DB gánh tải như không có cache; **quá dài**: dữ liệu cũ sống lâu khi xoá thất bại. Chọn theo mức cũ nghiệp vụ chấp nhận, **thêm jitter**.

```mermaid
flowchart TD
  Q["Cũ bao lâu thì chấp nhận?"] --> T["TTL gốc, ví dụ 10 phút"]
  T --> J["Cộng jitter ± 10%"]
  J --> W["Ghi DB thì xoá key"]
  W -->|"xoá lỡ thất bại"| S["TTL dọn bản cũ"]
```

**3 ý phải nói:**

1. Xoá key khi ghi; TTL là lưới an toàn.
2. Luôn cộng jitter vào TTL.
3. Key nóng thì làm mới sớm ở nền.

## 1. Quá ngắn và quá dài hỏng gì?

Giống hạn dùng trên hộp sữa: ngắn quá thì vứt sữa còn tốt, dài quá thì uống phải sữa hỏng.

| | TTL quá ngắn | TTL quá dài |
|---|---|---|
| Tải DB | gần như không giảm | thấp |
| Dữ liệu cũ | ít | cũ lâu khi xoá key thất bại |
| Bộ nhớ | ít | đầy key không ai đọc |

## 2. Chọn con số thế nào?

- Hỏi nghiệp vụ: danh mục sản phẩm cũ vài phút được, số dư tài khoản thì **không cache**.
- Key được đọc 1 lần/giờ mà TTL 5 phút thì cache gần như vô ích.
- Đo hit rate theo loại key.

## 3. Jitter và làm mới sớm giải quyết gì?

```java
Duration ttl = Duration.ofSeconds(600 + ThreadLocalRandom.current().nextLong(-60, 61)); // 9–11 phút
redis.opsForValue().set(key, value, ttl);
```

- **Jitter**: key nạp cùng lúc không hết hạn cùng lúc.
- **Làm mới sớm**: gần hết hạn thì một request nạp lại ở nền, key nóng không bao giờ trống.

## Câu hỏi nối tiếp

- **Không đặt TTL được không?** Chỉ khi việc xoá key tuyệt đối tin cậy (CDC); thực tế vẫn nên có TTL dài.
- **Gia hạn TTL mỗi lần đọc dùng khi nào?** Session, giỏ hàng; không hợp dữ liệu cần làm tươi.
- **Bẫy:** "TTL ngắn thì dữ liệu luôn mới." Vẫn cũ tới hết TTL; muốn đúng ngay thì phải xoá key chủ động.
