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
  why: "TTL là lưới an toàn khi xoá chủ động thất bại; TTL càng dài thì dữ liệu cũ sống càng lâu. TTL dài không làm miss tăng, DB nhận nhiều truy vấn là cái hại của TTL quá ngắn."
  wrong:
    - "Redis không biết gì về DB. Key chỉ đổi khi app ghi, xoá hoặc khi TTL hết."
    - "Redis không so giá trị với DB, nên nó vẫn trả giá cũ như bình thường, không báo lỗi gì."
    - "TTL dài thì key sống lâu, miss ít đi. Miss nhiều làm DB quá tải là chuyện của TTL quá ngắn."
---

## Trả lời ngắn

TTL là hạn sống của key. Ngắn quá thì DB vẫn gánh tải, dài quá thì dữ liệu cũ nằm lại lâu khi xoá key lỗi. Chọn theo nghiệp vụ.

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

## 1. Hậu quả của TTL quá dài và quá ngắn

Shop hạ giá từ 250.000 xuống 199.000 lúc 9:00. DB ghi xong, lệnh xoá key bị timeout. Nếu key vừa được nạp trước đó với TTL 24 giờ thì tới gần 9:00 hôm sau khách vẫn thấy 250.000. TTL 10 phút thì chậm nhất 9:10 giá mới hiện ra.

Ngắn quá lại hỏng kiểu khác: key mỗi giờ mới có người đọc mà TTL 5 phút thì lần nào cũng miss.

## 2. Chọn TTL theo mức dữ liệu cũ chấp nhận được

Câu cần hỏi là "cũ bao lâu thì chưa ai thiệt?". Danh mục sản phẩm cũ vài phút không sao. Số dư tài khoản thì đừng cache. Chạy rồi thì đo hit rate theo từng loại key, thấp quá thì nới TTL.

## 3. Thêm jitter để key không hết hạn cùng lúc

Nạp 1.000 key trong một lượt với TTL đúng 600 giây thì 600 giây sau cả 1.000 key cùng mất và mọi lượt đọc dồn vào DB. Cộng một khoảng ngẫu nhiên (jitter) để chúng rải ra trong hai phút:

```java
Duration ttl = Duration.ofSeconds(600 + ThreadLocalRandom.current().nextLong(-60, 61)); // 9–11 phút
redis.opsForValue().set(key, value, ttl);
```

Key rất nóng thì trước khi hết hạn, cho một request nạp lại ở nền.

## Câu hỏi nối tiếp

- **Không đặt TTL được không?** Chỉ khi việc xoá key tuyệt đối tin cậy (CDC); thực tế vẫn nên có TTL dài.
- **Gia hạn TTL mỗi lần đọc dùng khi nào?** Session, giỏ hàng; không hợp dữ liệu cần làm tươi.
- **Bẫy:** Đặt TTL ngắn rồi thôi xoá key khi ghi. Người dùng vẫn thấy bản cũ tới lúc hết hạn, nên cần đúng ngay thì phải xoá key.
