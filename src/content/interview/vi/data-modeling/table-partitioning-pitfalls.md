---
title: "Khi nào nên partition bảng, và partition bảng orders theo created_at thì những gì có thể hỏng?"
level: senior
access: max
order: 620
subtopic: partition-sharding
tags: [partitioning, scaling, postgresql]
posts: [join-algorithm-va-partition, database-bai-tap-thu-vien]
related: [postgresql-index-types-gin-gist-brin, add-index-on-large-production-table, join-algorithms-nested-loop-hash-merge]
quiz:
  question: "Bảng `orders` partition theo `created_at`. Truy vấn `WHERE customer_id = ?` không kèm điều kiện ngày. Chuyện gì xảy ra?"
  options:
    - "Partition pruning tự tìm đúng partition chứa khách hàng"
    - "Nhanh hơn, vì mỗi partition nhỏ nên quét gần như tức thì"
    - "Báo lỗi, vì truy vấn bảng partition bắt buộc có khoá partition"
    - "Quét mọi partition, có thể chậm hơn cả bảng không partition"
  answer: 3
  why: "Pruning chỉ hoạt động khi truy vấn lọc theo khoá partition; không có `created_at` thì DB phải xem mọi partition và mọi index cục bộ. Truy vấn vẫn chạy, chỉ là chậm."
  wrong:
    - "Pruning chỉ loại partition theo điều kiện trên khoá partition `created_at`; `customer_id` không cho biết đơn nằm ở partition nào."
    - "Mỗi partition nhỏ, nhưng DB phải dò index của tất cả partition, cộng lại chậm hơn dò một index duy nhất."
    - "Truy vấn không có khoá partition vẫn chạy và trả đúng kết quả, chỉ là không được pruning nên chậm."
---

## Trả lời ngắn

Partition khi bảng rất lớn, truy vấn lọc theo khoá partition và cần xoá dữ liệu cũ theo khối. Chia `orders` theo `created_at` thì truy vấn thiếu ngày sẽ chậm, primary key cũng phải đổi.

```mermaid
flowchart TD
  Q["SELECT trên orders<br/>partition theo created_at"] --> K{"WHERE có<br/>created_at?"}
  K -->|"có"| P["Pruning: chỉ đọc<br/>vài partition"]
  K -->|"không, chỉ id"| A["Quét mọi partition"]
```

**3 ý phải nói:**

1. Thiếu khoá partition là quét hết.
2. Primary key phải chứa partition key.
3. Lợi lớn nhất: xoá theo khối.

## 1. Xoá dữ liệu cũ bằng `DETACH PARTITION`

`DELETE` vài chục triệu dòng chạy rất lâu và để lại nhiều dòng chết cho vacuum. Bảng chia theo tháng thì chỉ cần `DETACH PARTITION` rồi `DROP TABLE`, gần như tức thì. Đây là lý do đáng nhất để partition.

## 2. Truy vấn thiếu partition key dò mọi partition

Có `created_at` trong điều kiện, PostgreSQL bỏ qua các tháng không liên quan (pruning). Chỉ có `customer_id` thì nó không biết đơn nằm tháng nào, đành dò index của từng partition. 36 tháng là 36 lần dò, có thể chậm hơn bảng thường.

Viết `WHERE created_at::date = ?` cũng mất pruning, vì cột đã bị bọc. So sánh thẳng cột với một khoảng thời gian.

## 3. Primary key phải chứa partition key

PostgreSQL bắt mọi unique phải chứa partition key, nên primary key thành `(id, created_at)`. Từ đó hai dòng trùng `id` nhưng khác `created_at` vẫn lọt vào được. Bảng nào có foreign key tới `orders` cũng phải mang thêm `created_at`.

## 4. Tạo trước partition cho tháng mới

Chưa ai tạo partition cho tháng mới thì đơn đầu tiên của tháng insert lỗi. Tạo trước vài tháng bằng `pg_partman` hoặc một job, kèm cảnh báo. Đừng chia tới hàng nghìn partition, truy vấn sẽ chậm.

## Câu hỏi nối tiếp

- **Bảng chậm thì partition ngay?** Chưa. Sửa query, index và archive dữ liệu cũ trước.
- **Màn hình "phiếu quá hạn" chậm trên 50 triệu dòng?** Index có điều kiện `WHERE returned_at IS NULL` thường là đủ.
- **Bẫy:** Partition để tra theo `id` cho nhanh. Cây index 3 hay 4 tầng chênh rất ít, mà thiếu `created_at` thì phải dò mọi partition.
