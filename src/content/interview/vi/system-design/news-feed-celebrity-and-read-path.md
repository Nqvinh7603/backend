---
title: "News feed: celebrity 100 triệu follower đăng bài thì sao, và làm sao đọc feed dưới 100 ms?"
level: senior
access: pro
order: 560
subtopic: classic-designs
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
---

## Trả lời ngắn

**Không fan-out cho celebrity**: bài chỉ vào cache "bài gần đây của tác giả"; mở feed thì feed service **kéo bài celebrity** mình theo dõi và **trộn với inbox tính sẵn**, toàn bộ từ cache, dưới 100 ms.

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

1. **Hybrid**: push cho user thường, **pull cho celebrity**, trộn lúc đọc; chỉ fan-out cho **user đang hoạt động**.
2. Đường đọc **p99 dưới 100 ms**: inbox Redis, bài celebrity từ cache, **`MGET` hydrate song song**, không chạm DB chính.
3. Unfollow, xoá bài: **lọc lười lúc đọc**; counter like của bài viral **đếm theo lô**.

## 1. Vì sao không push cho celebrity?

- Push cho 100 triệu inbox = **100 triệu lần ghi** cho một bài, mất nhiều phút, làm trễ fan-out của mọi người khác.
- Ngưỡng hybrid: tác giả **> ~10K follower** (hoặc theo tốc độ fan-out) được đánh dấu "pull".

## 2. Ngân sách đường đọc (p99 < 100 ms)

| Bước | Thời gian |
|---|---|
| `ZREVRANGE` inbox | ~2 ms |
| Bài mới của ~20 celebrity đang theo dõi (pipeline) | ~5 ms |
| Trộn k-way, cắt 20 id | < 1 ms |
| Hydrate bài + tác giả + counter (`MGET` song song) | ~10 ms |
| Ranking nhẹ, serialize | ~10–20 ms |

## 3. Unfollow và xoá bài xử lý sao?

- **Không xoá đồng bộ** hàng trăm id trong inbox.
- Lúc hydrate, **lọc** bài của người không còn trong tập `following` (đã cache); job nền dọn sau.
- Xoá bài cũng **lười**: hydrate thấy bài đã xoá thì bỏ qua.

## 4. User không hoạt động?

```text
SET active:{uid} 1 NX EX 86400   // heartbeat khi mở app
```

- Chỉ fan-out cho user **hoạt động trong 30 ngày**.
- Ai quay lại thì dựng inbox bằng pull một lần → tiết kiệm phần lớn lượt ghi.

## 5. Counter like cho bài viral (50K like/s)?

Ghi "ai đã like" để chống trùng, còn tổng số thì **gộp theo lô** vào Redis rồi flush xuống DB, xem câu [Thiết kế bộ đếm like/view cho hàng triệu QPS](/interview/caching-redis/redis-counters-at-scale/).

## Câu hỏi nối tiếp

- **Redis chết thì sao?** Inbox là dữ liệu dẫn xuất, dựng lại được từ bảng follow + bài viết bằng pull.
- **Bẫy:** "Feed phải nhất quán tuyệt đối." Thiếu một bài vài giây chấp nhận được; chậm hay lỗi thì không.

::::deep[Cache stampede khi bài celebrity hết hạn]
Cache "bài gần đây của celebrity" bị hàng triệu follower đọc. Khi key hết hạn, hàng nghìn request cùng miss và cùng dựng lại từ DB. Chặn bằng **lock một người dựng lại** (`SET lock NX EX 5`, người khác đợi hoặc dùng bản cũ) hoặc **refresh sớm**: làm mới key trước khi hết hạn khi thấy TTL còn ít, để key không bao giờ thật sự trống.
::::
