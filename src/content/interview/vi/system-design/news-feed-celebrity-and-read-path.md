---
title: "News feed: celebrity 100 triệu follower đăng bài thì sao, và làm sao đọc feed dưới 100 ms?"
level: senior
access: pro
order: 560
subtopic: classic-designs
tags: [news-feed, fan-out, redis, counters]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-fan-out-on-write-vs-read]
---

## Trả lời ngắn

**Không fan-out cho celebrity**: bài chỉ vào cache "bài gần đây của tác giả"; follower mở feed thì feed service **kéo bài của celebrity** mình theo dõi và **trộn với inbox tính sẵn**. Đường đọc dưới 100 ms: inbox từ Redis, bài celebrity từ cache, trộn k-way lấy 20 id, **hydrate song song bằng `MGET`**, lọc unfollow/chặn, không chạm DB chính.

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

- Mỗi like ghi `(post_id, user_id)` để **chống like trùng**, phát sự kiện Kafka.
- Counter service **gộp theo lô** vài trăm ms rồi `HINCRBY` một lần, định kỳ flush xuống DB.
- Key cực nóng: **chia counter thành nhiều shard con**, cộng khi đọc.

## Tóm tắt

- Hybrid: push cho user thường, pull cho celebrity, trộn lúc đọc.
- Đường đọc toàn cache: inbox, bài celebrity, `MGET` hydrate.
- Unfollow, xoá bài: lọc lười lúc đọc.
- Chỉ fan-out cho user hoạt động; like đếm theo lô.

## Câu hỏi nối tiếp

- **Redis chết thì sao?** Inbox là dữ liệu dẫn xuất, dựng lại được từ bảng follow + bài viết bằng pull.
- **Số like có cần chính xác ngay không?** Số hiển thị trễ vài giây được; "mình đã like chưa" phải đúng cho chính người đó.
- **Bẫy:** "Feed phải nhất quán tuyệt đối." Thiếu một bài vài giây chấp nhận được; chậm hay lỗi thì không.

::::deep[Cache stampede khi bài celebrity hết hạn]
Cache "bài gần đây của celebrity" bị hàng triệu follower đọc. Khi key hết hạn, hàng nghìn request cùng miss và cùng dựng lại từ DB. Chặn bằng **lock một người dựng lại** (`SET lock NX EX 5`, người khác đợi hoặc dùng bản cũ) hoặc **refresh sớm**: làm mới key trước khi hết hạn khi thấy TTL còn ít, để key không bao giờ thật sự trống.
::::
