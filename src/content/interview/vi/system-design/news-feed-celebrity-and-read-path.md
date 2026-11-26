---
title: "News feed: celebrity 100 triệu follower đăng bài thì sao, và làm sao đọc feed dưới 100 ms?"
level: senior
access: pro
order: 220
tags: [news-feed, fan-out, redis, counters]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-fan-out-on-write-vs-read]
---

## Trả lời ngắn

Không fan-out cho celebrity: bài chỉ vào cache "bài gần đây của tác giả", follower nào mở feed thì feed service kéo bài của các celebrity mình theo dõi và trộn với inbox tính sẵn. Đường đọc dưới 100 ms: đọc inbox từ Redis, đọc bài mới của celebrity từ cache, trộn k-way lấy 20 id, hydrate song song bằng `MGET`, lọc người đã unfollow hoặc bị chặn, tất cả không chạm database chính.

## Giải thích sâu

**Ngưỡng hybrid:** tác giả > ~10K follower (hoặc theo tốc độ fan-out) được đánh dấu "pull". Push cho 100 triệu inbox là 100 triệu lần ghi cho một bài, mất nhiều phút và làm trễ fan-out của mọi người khác.

**Ngân sách đường đọc (p99 < 100 ms):**

| Bước | Thời gian |
|---|---|
| `ZREVRANGE` inbox | ~2 ms |
| Lấy bài mới của ~20 celebrity đang theo dõi (pipeline) | ~5 ms |
| Trộn k-way, cắt 20 id | < 1 ms |
| Hydrate bài + tác giả + counter (`MGET` song song) | ~10 ms |
| Ranking nhẹ, serialize | ~10–20 ms |

**Unfollow:** không xoá đồng bộ hàng trăm id trong inbox. Lúc hydrate, lọc bài của người không còn trong tập `following` (đã cache); job nền dọn inbox sau. Xoá bài cũng xử lý lười: hydrate thấy bài đã xoá thì bỏ qua.

**User không hoạt động:** hàng trăm triệu tài khoản không mở app. Ghi heartbeat khi mở app (`SET active:{uid} 1 NX EX 86400`), chỉ fan-out cho user hoạt động trong 30 ngày; ai quay lại thì dựng inbox bằng pull một lần. Tiết kiệm phần lớn lượt ghi.

**Counter like cho bài viral (50K like/s):** mỗi like ghi một dòng `(post_id, user_id)` để chống like trùng, phát sự kiện Kafka; counter service gộp theo lô vài trăm ms rồi `HINCRBY` một lần, định kỳ flush xuống DB. Với key cực nóng, chia counter thành nhiều shard con rồi cộng khi đọc.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: số like hiển thị cho phép trễ vài giây; trạng thái "mình đã like chưa" thì phải đúng cho chính người đó.
- Nối tiếp: "Redis chết thì sao?" — inbox là dữ liệu dẫn xuất, dựng lại được từ bảng follow + bài viết bằng pull.
- Nhắc cache stampede khi bài celebrity hết hạn: lock một người dựng lại hoặc refresh sớm.
- **Hiểu lầm thường gặp:** feed phải nhất quán tuyệt đối. Thiếu một bài vài giây là chấp nhận được; chậm hay lỗi thì không.
