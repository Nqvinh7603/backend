---
title: "Thiết kế counter like/view cho hàng triệu QPS thế nào?"
level: senior
access: max
order: 470
subtopic: redis-patterns
tier: extended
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
  wrong:
    - "Cập nhật index chỉ là chi phí thêm cho mỗi lần ghi. Bỏ index đi thì 50.000 update vẫn xếp hàng trên một dòng."
    - "`WHERE id = ?` tìm theo primary key, chạm đúng một dòng chứ không scan bảng."
    - "`UPDATE` sửa dòng có sẵn của bài viết, không thêm dòng mới cho mỗi like."
---

## Trả lời ngắn

**Đừng đếm bằng `UPDATE count = count + 1`**: mọi request tranh khoá **cùng một dòng**. **Gom lại**: gộp vài giây, `INCRBY` Redis, định kỳ ghi DB.

```mermaid
flowchart TD
  L["Sự kiện like"] --> K["Kafka, theo postId"]
  K --> G["Consumer gộp 1–5 giây"]
  G -->|"INCRBY n"| R["Redis counter"]
  R -->|"job định kỳ"| D["DB, nguồn bền"]
```

**3 ý phải nói:**

1. Một dòng bị khoá thì vài nghìn lượt/giây là kẹt.
2. Key quá nóng thì chia nhiều counter con.
3. "Ai đã like" chính xác, "tổng số" cho trễ.

## 1. Đếm thế nào cho chịu tải?

Giống đếm phiếu bầu: mỗi bàn đếm riêng rồi báo tổng, không ai chạy lên bảng cộng từng phiếu.

1. Like vào Kafka, chia theo `postId`.
2. Consumer gộp theo `postId` vài giây rồi `INCRBY post:{id}:likes n`.
3. Bài viral thì chia `likes:{id}:0..N-1`; ghi vào một ô ngẫu nhiên, đọc thì cộng lại.
4. Job định kỳ ghi tổng xuống DB.

## 2. Mỗi câu hỏi lưu ở đâu?

| Câu hỏi | Lưu ở | Độ chính xác |
|---|---|---|
| User đã like chưa | DB, unique `(user_id, post_id)` | chính xác |
| Tổng số like | Redis + DB | trễ vài giây |
| Số người xem khác nhau | HyperLogLog, 12 KB | sai số ~0,81% |

## 3. Thông báo chưa đọc cho 10 triệu user?

Đừng ghi 10 triệu dòng. Lưu thông báo chung một lần; mỗi user chỉ lưu `last_read_id`. Số chưa đọc là số thông báo có id lớn hơn mốc đó.

## Câu hỏi nối tiếp

- **Redis mất dữ liệu thì sao?** Dựng lại từ DB và đọc lại Kafka từ chỗ đã ghi; bước ghi phải chạy lại được mà không đếm hai lần.
- **Số hiển thị có cần chính xác tuyệt đối?** Thường không; trễ 5 giây là chấp nhận được.
- **Bẫy:** "`INCR` của Redis là đủ cho mọi quy mô." Một key nóng vẫn dồn vào một node.
