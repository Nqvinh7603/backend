---
title: "Fan-out on write và fan-out on read khác nhau thế nào khi thiết kế news feed?"
level: mid
access: free
order: 530
subtopic: classic-designs
tags: [classic-design, news-feed, fan-out]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-celebrity-and-read-path, design-chat-system-discord]
---

## Trả lời ngắn

**Fan-out on write** (push): đăng bài thì chèn post id vào **inbox** (feed tính sẵn) của từng follower: đọc rất nhanh, ghi tốn với người nhiều follower. **Fan-out on read** (pull): mở feed mới gom bài từ những người mình theo dõi: ghi rẻ, đọc chậm. Hệ thống thật dùng **hybrid**: push cho user thường, pull cho celebrity. Inbox **chỉ lưu post id**, phân trang bằng **cursor**.

## 1. Hai cách so với nhau thế nào?

| | Fan-out on write | Fan-out on read |
|---|---|---|
| Khi đăng | O(số follower) lần ghi | 1 lần ghi |
| Khi đọc | 1 lần đọc inbox | Gom từ N người, trộn, sắp |
| Latency đọc | Rất thấp | Cao, tăng theo số following |
| Lãng phí | Push cho người không mở app | Tính lại mỗi lần mở |
| Hợp với | User thường, read-heavy | Celebrity, user ít hoạt động |

## 2. Vì sao inbox chỉ lưu post id?

- Một bài nằm trong hàng nghìn inbox: lưu cả nội dung tốn **gấp nghìn lần** bộ nhớ.
- Sửa/xoá bài phải cập nhật hàng nghìn chỗ.
- Inbox là Redis sorted set `feed:{user_id}`, ~**800 id** gần nhất (8 byte mỗi id); lúc đọc hydrate nội dung, tác giả, like bằng `MGET`.

## 3. Vì sao cursor thay vì offset?

```text
ZREVRANGEBYSCORE feed:{uid} (cursor -inf LIMIT 0 20
```

- Bài mới liên tục chèn lên đầu: với `OFFSET 20`, trang 2 bị lệch, người dùng **thấy lại** bài cũ hoặc **bỏ sót**.
- Cursor là post id (hoặc score) cuối của trang trước; **Snowflake id** sắp theo thời gian nên dùng thẳng làm score.

## 4. Fan-out chạy ở đâu?

Bất đồng bộ: post service ghi bài → sự kiện Kafka → worker đọc follower **theo lô** → ghi vào inbox.

## Tóm tắt

- Push: đọc nhanh, ghi đắt; pull: ghi rẻ, đọc đắt.
- Hybrid theo số follower và mức hoạt động.
- Inbox chỉ chứa id, hydrate lúc đọc.
- Cursor, không offset; fan-out bất đồng bộ qua Kafka.

## Câu hỏi nối tiếp

- **Celebrity 100 triệu follower?** Pull cho họ, trộn lúc đọc (hybrid).
- **Người cuộn sâu hơn 800 bài?** Giới hạn độ dài inbox; cuộn sâu thì fallback sang pull.
- **Bẫy:** "Chọn một trong hai cho cả hệ thống." Gần như mọi mạng xã hội lớn dùng hybrid.

::::deep[Feed có ranking thay vì theo thời gian]
Feed xếp theo độ liên quan thêm một bước: gom **tập ứng viên** (inbox + bài celebrity, vài trăm id), chấm điểm bằng model hoặc luật (độ thân, độ mới, tương tác), rồi cắt top 20. Cursor lúc này không còn là timestamp; thường lưu snapshot tập ứng viên đã chấm theo phiên để trang 2 không bị trộn lại.
::::
