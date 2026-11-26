---
title: "Fan-out on write và fan-out on read khác nhau thế nào khi thiết kế news feed?"
level: mid
access: free
order: 210
tags: [classic-design, news-feed, fan-out]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-celebrity-and-read-path, design-chat-system-discord]
---

## Trả lời ngắn

Fan-out on write (push): khi một người đăng bài, hệ thống chèn post id vào inbox (feed tính sẵn) của từng follower, nên đọc feed rất nhanh nhưng ghi tốn với người có nhiều follower. Fan-out on read (pull): lúc mở feed mới gom bài mới từ những người mình theo dõi, ghi rẻ nhưng đọc chậm và tốn. Hệ thống thật dùng hybrid: push cho người dùng thường, pull cho celebrity. Inbox chỉ lưu post id, phân trang bằng cursor.

## Giải thích sâu

| | Fan-out on write | Fan-out on read |
|---|---|---|
| Khi đăng | O(số follower) lần ghi | 1 lần ghi |
| Khi đọc | 1 lần đọc inbox | Gom từ N người theo dõi, trộn, sắp |
| Latency đọc | Rất thấp | Cao, tăng theo số following |
| Lãng phí | Push cho người không bao giờ mở app | Tính lại mỗi lần mở |
| Hợp với | User thường, read-heavy | Celebrity, user ít hoạt động |

**Vì sao chỉ lưu post id:** một bài nằm trong hàng nghìn inbox; lưu cả nội dung tốn gấp nghìn lần bộ nhớ, và sửa/xoá bài phải cập nhật hàng nghìn chỗ. Inbox là Redis sorted set `feed:{user_id}` chứa ~800 id gần nhất (8 byte mỗi id); lúc đọc thì hydrate nội dung, tác giả, số like bằng `MGET` từ cache bài viết.

**Vì sao cursor thay vì offset:** bài mới liên tục chèn lên đầu; với `OFFSET 20`, trang 2 bị đẩy lệch nên người dùng thấy lại bài đã xem hoặc bỏ sót. Cursor là post id (hoặc score) cuối cùng của trang trước: `ZREVRANGEBYSCORE feed:{uid} (cursor -inf LIMIT 0 20`. Snowflake id sắp theo thời gian nên dùng thẳng làm score được.

Fan-out chạy bất đồng bộ: post service ghi bài, phát sự kiện Kafka, worker đọc danh sách follower theo lô và ghi vào inbox.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp ngay: "Celebrity 100 triệu follower thì sao?" — chuẩn bị câu trả lời hybrid.
- Ý ghi điểm: giới hạn độ dài inbox; ai cuộn sâu hơn thì fallback sang pull.
- Ranking (không theo thời gian) thêm một bước chấm điểm trên tập ứng viên sau khi gom.
- **Hiểu lầm thường gặp:** chọn một trong hai cho cả hệ thống. Gần như mọi mạng xã hội lớn dùng hybrid theo số follower và mức hoạt động.
