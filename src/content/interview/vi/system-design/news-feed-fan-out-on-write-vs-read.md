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

Fan-out on write (push) chèn post id vào inbox từng follower lúc đăng: đọc nhanh, ghi tốn. Fan-out on read (pull) gom bài lúc mở feed. Hệ thống lớn dùng cả hai.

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

## 1. Push ghi 5.000 inbox cho một bài đăng

Tác giả có 5.000 follower bấm đăng. Với push, worker chèn post id vào 5.000 inbox, mỗi follower mở feed chỉ cần đọc một inbox. Với pull, bài chỉ được ghi một lần, nhưng ai theo dõi 300 người thì mỗi lần mở feed phải lấy bài từ 300 nguồn rồi trộn.

Đa số người dùng đọc nhiều, đăng ít, nên chọn push. Riêng celebrity có 10 triệu follower thì một bài thành 10 triệu lần ghi, nhóm này để pull.

## 2. Inbox trong Redis chỉ lưu post id

Inbox là sorted set `feed:{user_id}`, giữ khoảng 800 id mới nhất. Nếu lưu cả nội dung thì bài trên có 5.000 bản sao, tác giả sửa một chữ là phải sửa 5.000 chỗ. Lưu id thì chỉ sửa bản gốc, đổi lại lúc đọc phải lấy thêm nội dung theo danh sách id.

## 3. `OFFSET` làm trang 2 lặp bài

Người dùng đang đọc 20 bài đầu thì có 3 bài mới chèn lên trên. `OFFSET 20` đếm lại từ đầu danh sách, nên trang 2 hiện lại 3 bài đã xem. Nếu có bài bị xoá thì lại sót bài. Cursor là id bài cuối của trang trước, lấy tiếp các bài cũ hơn id đó nên không bị lệch.

## Câu hỏi nối tiếp

- **Fan-out chạy ở đâu?** Chạy bất đồng bộ: đăng bài phát sự kiện Kafka, worker đọc rồi ghi inbox theo lô.
- **Cuộn quá 800 bài thì sao?** Chuyển sang pull cho phần cũ hơn.
- **Bẫy:** Chỉ dùng push cho mọi tác giả thì một bài của celebrity làm nghẽn hàng đợi, và bài của người khác cũng tới muộn.
