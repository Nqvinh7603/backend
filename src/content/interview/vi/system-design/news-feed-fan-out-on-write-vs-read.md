---
title: "Fan-out on write và fan-out on read khác nhau thế nào khi thiết kế news feed?"
level: mid
access: pro
order: 530
subtopic: classic-designs
tags: [classic-design, news-feed, fan-out]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-celebrity-and-read-path, design-chat-system-discord]
quiz:
  question: "Người dùng đọc feed nhiều lần mỗi ngày nhưng hiếm khi đăng bài. Fan-out on write (push) cho được gì và trả giá gì?"
  options:
    - "Đọc feed rất nhanh, đổi lại mỗi lần đăng tốn O(số follower)"
    - "Đăng bài rất rẻ, đổi lại mỗi lần mở feed phải gom bài"
    - "Không trả giá gì, nên hệ thống thật chỉ dùng push"
    - "Đọc chậm hơn, nhưng inbox lưu được toàn bộ nội dung bài"
  answer: 0
  why: "Push chèn post id vào inbox từng follower lúc đăng, nên đọc chỉ là lấy inbox. Ghi rẻ, đọc đắt là mô tả của pull; với celebrity, giá ghi của push lớn tới mức phải dùng hybrid."
  wrong:
    - "Đây là mô tả của fan-out on read (pull): ghi rẻ, lúc đọc mới phải gom bài."
    - "Push tốn một lần ghi cho mỗi follower. Với celebrity giá đó quá lớn nên hệ thống thật dùng hybrid."
    - "Push làm đọc nhanh hơn chứ không chậm hơn. Và inbox thường chỉ giữ post id, không giữ nội dung bài."
---

## Trả lời ngắn

**Fan-out on write** (push) chèn post id vào **inbox** của từng follower khi đăng: đọc rất nhanh, ghi tốn. **Fan-out on read** (pull) gom bài khi mở feed: ghi rẻ, đọc chậm. Hệ thống thật dùng **hybrid**.

```mermaid
flowchart TD
  P["Đăng bài"] --> Q{"Tác giả có<br/>rất nhiều follower?"}
  Q -->|"không"| W["Push: post id<br/>vào inbox follower"]
  Q -->|"có, celebrity"| R["Pull: gom lúc đọc"]
  W --> F["Mở feed: trộn,<br/>phân trang cursor"]
  R --> F
```




**3 ý phải nói:**

1. Push đọc nhanh, ghi O(số follower).
2. Inbox chỉ lưu post id.
3. Phân trang bằng cursor.

## 1. Hai cách so với nhau thế nào?

Giống phát báo: push là giao báo tận nhà mỗi sáng, pull là mỗi người tự ra sạp gom báo.

| | Fan-out on write | Fan-out on read |
|---|---|---|
| Khi đăng | O(số follower) lần ghi | 1 lần ghi |
| Khi đọc | 1 lần đọc inbox | Gom từ N người, trộn |
| Hợp với | User thường, đọc nhiều | Celebrity |

## 2. Vì sao inbox chỉ lưu post id?

Một bài nằm trong hàng nghìn inbox: lưu cả nội dung tốn **gấp nghìn lần**, sửa bài phải sửa nghìn chỗ. Inbox là Redis sorted set `feed:{user_id}` ~800 id; lúc đọc mới lấy nội dung.

## 3. Vì sao cursor thay vì offset?

Bài mới liên tục chèn lên đầu: với `OFFSET 20`, trang 2 bị lệch, người dùng **thấy lại** hoặc **bỏ sót** bài. Cursor là id bài cuối của trang trước.

## Câu hỏi nối tiếp

- **Fan-out chạy ở đâu?** Bất đồng bộ: sự kiện Kafka → worker ghi inbox theo lô.
- **Cuộn sâu hơn 800 bài?** Chuyển sang pull.
- **Bẫy:** "Chọn một trong hai cho cả hệ thống." Gần như mọi mạng xã hội lớn dùng hybrid.
