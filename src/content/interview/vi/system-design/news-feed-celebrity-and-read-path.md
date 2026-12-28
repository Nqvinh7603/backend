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

Bài của celebrity không fan-out, chỉ vào cache của tác giả. Khi mở feed, service lấy các bài đó và trộn với inbox tính sẵn, tất cả từ cache nên giữ được dưới 100 ms.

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
3. Unfollow, xoá bài: lọc lúc đọc.

## 1. Fan-out on write cần 100 triệu lần ghi cho một bài

User thường bấm đăng xong thì worker ghi id bài vào inbox của từng follower. Với 100 triệu follower, nếu ghi được 10.000 inbox mỗi giây thì mất 10.000 giây, gần 2 giờ 50 phút, và bài của người khác phải xếp hàng phía sau.

Vì vậy tác giả trên khoảng 10K follower được đánh dấu "pull": bài chỉ ghi một lần vào cache của họ.

## 2. Đường đọc feed dùng khoảng 18 ms trong ngân sách 100 ms

| Bước | Thời gian |
|---|---|
| Đọc inbox Redis | ~2 ms |
| Bài mới của ~20 celebrity đang theo dõi | ~5 ms |
| Trộn, cắt 20 id | < 1 ms |
| Lấy nội dung bằng `MGET` song song | ~10 ms |

Đây là số ước lượng; phần còn lại dành cho mạng và những lần chậm ở p99. Query DB chính mỗi lần mở feed thì khó giữ được dưới 100 ms khi tải cao.

## 3. Lọc bài đã unfollow và bỏ qua user không hoạt động

Sau khi unfollow, id bài cũ vẫn còn trong inbox. Service lọc lúc đọc, job nền dọn sau. Bài bị xoá cũng vậy.

Fan-out chỉ chạy cho user hoạt động trong 30 ngày. Người lâu ngày quay lại thì dựng inbox mới bằng pull.

## Câu hỏi nối tiếp

- **Redis chết?** Inbox dựng lại được từ bảng follow và bảng bài viết.
- **Bài viral 50K like/s?** Cộng dồn trong Redis rồi ghi xuống DB theo lô.
- **Bẫy:** Đòi feed nhất quán tuyệt đối thì mỗi lần đọc phải chờ DB chính. Thiếu một bài vài giây thì chấp nhận được, chậm thì không.
