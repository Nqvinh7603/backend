---
title: "News feed: celebrity 100 triệu follower đăng bài thì sao, và làm sao đọc feed dưới 100 ms?"
level: senior
access: max
order: 560
subtopic: classic-designs
tier: extended
tags: [news-feed, fan-out, redis, counters]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-fan-out-on-write-vs-read, redis-counters-at-scale]
quiz:
  question: "Celebrity có 100 triệu follower đăng bài. Thiết kế hybrid xử lý bài này thế nào?"
  options:
    - "Fan-out on write vào inbox của cả 100 triệu follower"
    - "Bỏ bài celebrity khỏi feed vì quá tốn tài nguyên"
    - "Ghi vào DB chính, mỗi lần mở feed thì query DB lấy bài"
    - "Không fan-out; lúc đọc kéo từ cache tác giả, trộn với inbox"
  answer: 3
  why: "Fan-out 100 triệu lần cho một bài làm hàng đợi kẹt hàng giờ, nên celebrity đi pull từ cache bài gần đây của tác giả. Query DB chính mỗi lần đọc thì không đạt được dưới 100 ms."
  wrong:
    - "100 triệu lần ghi inbox cho một bài làm hàng đợi fan-out kẹt hàng giờ, bài của người khác cũng trễ theo."
    - "Bài celebrity là nội dung được xem nhiều nhất. Hybrid vẫn hiện bài, chỉ đổi sang kéo lúc đọc."
    - "Bài vẫn được lưu vào DB, nhưng feed đọc từ cache. Query DB mỗi lần mở feed thì không giữ được dưới 100 ms."
---

## Trả lời ngắn

**Không fan-out cho celebrity**: bài chỉ vào cache của tác giả; mở feed thì **kéo bài celebrity** và **trộn với inbox tính sẵn**, toàn bộ từ cache, dưới 100 ms.

```mermaid
flowchart TD
  R["Mở feed"] --> I["Inbox tính sẵn<br/>Redis"]
  R --> C["Bài celebrity<br/>từ cache"]
  I --> M["Trộn k-way,<br/>cắt 20 id"]
  C --> M
  M --> H["Hydrate MGET song song"]
  H --> F["Lọc unfollow, chặn"]
```




**3 ý phải nói:**

1. Push cho user thường, pull cho celebrity.
2. Đường đọc chỉ chạm cache.
3. Unfollow, xoá bài: filter lazy lúc đọc.

## 1. Vì sao không push cho celebrity?

Giống ca sĩ nổi tiếng ra bài mới: không gửi đĩa tới từng fan, fan tự vào trang của ca sĩ để nghe.

Push cho 100 triệu inbox = **100 triệu lần ghi** cho một bài, hàng đợi kẹt hàng giờ. Tác giả **> ~10K follower** được đánh dấu "pull".

## 2. Ngân sách đường đọc (p99 < 100 ms)

| Bước | Thời gian |
|---|---|
| Đọc inbox Redis | ~2 ms |
| Bài mới của ~20 celebrity đang theo dõi | ~5 ms |
| Trộn, cắt 20 id | < 1 ms |
| Lấy nội dung bằng `MGET` song song | ~10 ms |

Query DB chính mỗi lần mở feed thì không đạt 100 ms.

## 3. Unfollow và user không hoạt động?

- Unfollow, xoá bài: **lọc lúc đọc**, job nền dọn sau.
- Chỉ fan-out cho user **hoạt động trong 30 ngày**; ai quay lại thì dựng inbox bằng pull.

## Câu hỏi nối tiếp

- **Redis chết?** Inbox là dữ liệu dẫn xuất, dựng lại được từ bảng follow và bài viết.
- **Bài viral 50K like/s?** Gộp counter theo lô trong Redis rồi mới ghi DB.
- **Bẫy:** "Feed phải nhất quán tuyệt đối." Thiếu một bài vài giây được; chậm hay lỗi thì không.
