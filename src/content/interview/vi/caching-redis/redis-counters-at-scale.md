---
title: "Thiết kế bộ đếm like/view cho hàng triệu QPS thế nào?"
level: senior
access: pro
order: 160
tags: [counter, system-design, write-back]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-write-strategies, redis-latency-hot-key-big-key, redis-use-cases-data-structures]
---

## Trả lời ngắn

Không đếm bằng `UPDATE ... SET count = count + 1` trên DB: mọi request tranh nhau row lock của cùng một dòng nên throughput bị giới hạn ở vài trăm đến vài nghìn lượt/giây. Thay vào đó gom ở nhiều tầng: cộng dồn trong bộ nhớ app vài trăm ms, `INCRBY` vào Redis (chia shard cho key nóng), rồi flush định kỳ xuống DB. Tách "ai đã like" (cần chính xác, chống trùng) khỏi "tổng số like" (cho phép xấp xỉ, trễ vài giây).

## Giải thích sâu

### Kiến trúc

1. Sự kiện like đi vào Kafka (bền, partition theo `postId`).
2. Consumer gộp theo `postId` trong cửa sổ 1–5 giây rồi `INCRBY post:{id}:likes n`, giảm số lệnh Redis hàng trăm lần.
3. Key quá nóng (bài viral) chia thành N sub-counter `likes:{id}:0..N-1`; ghi vào shard ngẫu nhiên, đọc thì cộng lại (hoặc cache tổng vài giây).
4. Job định kỳ ghi tổng xuống DB làm nguồn bền; Redis là lớp phục vụ.

### Tính duy nhất

"User đã like chưa" lưu trong DB với unique `(user_id, post_id)` hoặc Redis Set theo post nếu nhỏ. Với view thì thường không cần chính xác: HyperLogLog đếm unique viewer chỉ 12 KB/key, sai số khoảng 0.81%.

### Thông báo broadcast chưa đọc cho 10 triệu user

Đừng ghi 10 triệu dòng "chưa đọc". Lưu thông báo broadcast một lần với id tăng dần; mỗi user chỉ lưu `last_read_broadcast_id`. Số chưa đọc = số broadcast có id lớn hơn mốc đó (đếm trên danh sách nhỏ, cache được). Đây là mô hình fan-out-on-read.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi lại yêu cầu: số hiển thị có cần chính xác tuyệt đối không? Thường là không, trễ 5 giây chấp nhận được.
- Hỏi tiếp: Redis mất dữ liệu thì sao? Dựng lại từ DB + replay Kafka từ offset đã flush.
- Ý Senior: flush phải idempotent (ghi theo offset/batch id) để retry không đếm hai lần.
- **Hiểu lầm thường gặp:** Redis `INCR` là đủ cho mọi quy mô. Một key nóng vẫn dồn vào một node và một core.
