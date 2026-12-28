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
  why: "Mọi update xếp hàng chờ lock của một dòng, throughput kẹt ở vài trăm tới vài nghìn lượt/giây. Cách xử lý là gom: gộp vài giây, `INCRBY` vào Redis, flush định kỳ xuống DB."
  wrong:
    - "Cập nhật index chỉ là chi phí thêm cho mỗi lần ghi. Bỏ index đi thì 50.000 update vẫn xếp hàng trên một dòng."
    - "`WHERE id = ?` tìm theo primary key, chạm đúng một dòng chứ không scan bảng."
    - "`UPDATE` sửa dòng có sẵn của bài viết, không thêm dòng mới cho mỗi like."
---

## Trả lời ngắn

Đừng để mỗi like chạy một `UPDATE`, vì mọi request tranh khoá cùng một dòng. Gộp vài giây, `INCRBY` vào Redis, định kỳ ghi DB.

```mermaid
flowchart TD
  L["Sự kiện like"] --> K["Kafka, theo postId"]
  K --> G["Consumer gộp 1–5 giây"]
  G -->|"INCRBY n"| R["Redis counter"]
  R -->|"job định kỳ"| D["DB, nguồn bền"]
```

**3 ý phải nói:**

1. Khoá một dòng: vài nghìn lượt/giây là kẹt.
2. Key quá nóng thì chia counter con.
3. "Ai đã like" chính xác, "tổng số" cho trễ.

## 1. `UPDATE likes = likes + 1` kẹt ở row lock

`UPDATE posts SET likes = likes + 1 WHERE id = 42` chạy tốt khi bài có vài like mỗi giây. Bài viral nhận 50.000 like mỗi giây thì cả 50.000 lệnh xếp hàng chờ khoá của dòng 42. Thêm pod cũng không giúp được.

## 2. Gộp 100.000 like thành một lệnh `INCRBY`

Đẩy like vào Kafka, chia theo `postId`, thì mọi like của bài 42 về cùng một consumer. Consumer cộng dồn 2 giây rồi gọi `INCRBY likes:42 100000` một lần. Một job định kỳ ghi tổng xuống DB.

Nếu mọi request `INCR` thẳng vào Redis, bài viral dồn hết vào một node. Khi đó chia key thành `likes:42:0` tới `likes:42:15`, ghi vào một key ngẫu nhiên, lúc đọc thì cộng lại. Đừng viết `{42}`: Redis Cluster coi đó là hash tag và đưa cả 16 key về một node.

## 3. Lưu riêng "ai đã like" và "bao nhiêu người xem"

Ai đã like thì phải chính xác, nên lưu ở DB với unique `(user_id, post_id)`. Tổng số like lấy từ Redis, trễ vài giây được. Số người xem khác nhau dùng HyperLogLog: tối đa 12 KB mỗi bài, sai số khoảng 0,81%.

## Câu hỏi nối tiếp

- **Redis mất dữ liệu thì sao?** Lấy tổng từ DB rồi đọc tiếp Kafka từ offset đã ghi cùng tổng đó, để không đếm hai lần.
- **Thông báo chưa đọc cho 10 triệu user?** Lưu thông báo chung một lần, mỗi user chỉ giữ `last_read_id`; số chưa đọc là số thông báo có id lớn hơn.
- **Bẫy:** Thêm node vào cluster để cứu một key nóng. Key đó vẫn nằm trên một node nên tải không giảm.
