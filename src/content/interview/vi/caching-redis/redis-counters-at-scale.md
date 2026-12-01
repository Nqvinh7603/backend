---
title: "Thiết kế bộ đếm like/view cho hàng triệu QPS thế nào?"
level: senior
access: pro
order: 460
subtopic: redis-patterns
tags: [counter, system-design, write-back]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-write-strategies, redis-latency-hot-key-big-key, redis-use-cases-data-structures]
quiz:
  question: "Một bài viral nhận 50.000 like/giây, mỗi like chạy `UPDATE posts SET likes = likes + 1 WHERE id = ?`. Nút thắt chính là gì?"
  options:
    - "Index trên cột `likes` phải cập nhật lại mỗi lần"
    - "Mỗi query full scan bảng nên hết connection pool"
    - "Ổ đĩa đầy vì mỗi like ghi thêm một dòng mới"
    - "Mọi request tranh row lock của cùng một dòng"
  answer: 3
  why: "Mọi update xếp hàng chờ lock của một dòng, throughput kẹt ở vài trăm tới vài nghìn lượt/giây. Cách chữa là gom: gộp vài giây, `INCRBY` vào Redis, flush định kỳ xuống DB."
---

## Trả lời ngắn

**Không đếm bằng `UPDATE ... SET count = count + 1`**: mọi request tranh **row lock của cùng một dòng**. **Gom ở nhiều tầng**: gộp vài giây, `INCRBY` vào Redis, rồi flush định kỳ xuống DB; tách **"ai đã like"** (chính xác) khỏi **"tổng số like"** (xấp xỉ).

```mermaid
flowchart TD
  L["Sự kiện like"] --> K["Kafka, theo postId"]
  K --> G["Consumer gộp 1–5 giây"]
  G -->|"INCRBY n"| R["Redis counter"]
  R -->|"job định kỳ"| D["DB, nguồn bền"]
```

**3 ý phải nói:**

1. Row lock trên một dòng làm throughput **kẹt ở vài trăm tới vài nghìn lượt/giây**; gộp theo `postId` giảm số lệnh Redis **hàng trăm lần**.
2. Key quá nóng (bài viral) **chia N sub-counter**: ghi shard ngẫu nhiên, đọc thì cộng lại.
3. **"Ai đã like"** cần chính xác (unique `(user_id, post_id)`); **tổng** cho phép trễ vài giây; đếm người xem khác nhau dùng **HyperLogLog**.

## 1. Kiến trúc đếm trông thế nào?

1. Sự kiện like vào **Kafka** (bền, partition theo `postId`).
2. Consumer **gộp theo `postId`** trong cửa sổ 1–5 giây rồi `INCRBY post:{id}:likes n`: giảm số lệnh Redis hàng trăm lần.
3. Key quá nóng (bài viral) **chia N sub-counter** `likes:{id}:0..N-1`; ghi vào shard ngẫu nhiên, đọc thì cộng lại (hoặc cache tổng vài giây).
4. **Job định kỳ ghi tổng xuống DB** làm nguồn bền; Redis là lớp phục vụ.

## 2. "Ai đã like" lưu ở đâu?

| Câu hỏi | Lưu ở | Độ chính xác |
|---|---|---|
| User đã like chưa | DB với unique `(user_id, post_id)`, hoặc Redis Set nếu nhỏ | Chính xác, chống trùng |
| Tổng số like | Redis counter + DB | Xấp xỉ, trễ vài giây |
| Số người xem khác nhau | HyperLogLog, 12 KB mỗi key | Sai số ~0,81% |

## 3. Thông báo chưa đọc cho 10 triệu user?

**Đừng ghi 10 triệu dòng "chưa đọc".**

- Lưu thông báo broadcast **một lần**, id tăng dần.
- Mỗi user chỉ lưu `last_read_broadcast_id`.
- Số chưa đọc = số broadcast có id lớn hơn mốc đó (đếm trên danh sách nhỏ, cache được).

Đây là mô hình **fan-out-on-read** (tính lúc đọc, không nhân bản lúc ghi).

## Câu hỏi nối tiếp

- **Số hiển thị có cần chính xác tuyệt đối?** Thường không; trễ 5 giây chấp nhận được.
- **Redis mất dữ liệu thì sao?** Dựng lại từ DB + replay Kafka từ offset đã flush; flush phải idempotent (theo offset/batch id) để retry không đếm hai lần.
- **Bẫy:** "Redis `INCR` là đủ cho mọi quy mô." Một key nóng vẫn dồn vào một node và một core.
