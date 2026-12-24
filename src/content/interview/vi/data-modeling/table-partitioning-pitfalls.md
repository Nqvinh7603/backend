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

**Partition** chia một bảng thành nhiều bảng vật lý theo một khoá. Đáng dùng khi bảng **rất lớn**, truy vấn **lọc theo khoá partition**, và cần **xoá dữ liệu cũ theo khối**.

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

## 1. Partition có làm truy vấn nhanh hơn?

Giống cất hoá đơn vào hộp theo tháng: tìm "hoá đơn tháng 3" rất nhanh, nhưng tìm "hoá đơn của khách A" thì phải mở mọi hộp.
- Truy vấn **có** `created_at`: DB chỉ đọc vài partition (pruning).
- Truy vấn **chỉ có** `customer_id` hay `id`: dò index của **mọi** partition, có thể chậm hơn bảng thường.
- Tra theo `id` không nhanh hơn: cây index 3 hay 4 tầng chênh rất ít.

## 2. Partition `orders` theo `created_at` thì cái gì hỏng?

- **Primary key**: PostgreSQL bắt partition key nằm trong mọi unique, nên PK thành `(id, created_at)`; `id` không còn được đảm bảo duy nhất toàn bảng, FK trỏ tới `orders` cần cả hai cột.
- **Pruning thất bại** khi bọc cột: `WHERE created_at::date = ?`.
- **Quên tạo partition tương lai**: insert lỗi. Tạo trước bằng `pg_partman` hoặc job.
- **Quá nhiều partition**: truy vấn chậm.

## 3. Lợi ích lớn nhất là gì?

**Xoá dữ liệu cũ tức thì** bằng drop partition (PostgreSQL: `DETACH PARTITION` rồi `DROP TABLE`) thay vì `DELETE` chục triệu dòng; vacuum, index nhỏ theo từng partition.

## Câu hỏi nối tiếp

- **Bảng chậm thì partition ngay?** Không, trước hết tối ưu query, index, archive dữ liệu cũ.
- **Màn hình "phiếu quá hạn" chậm trên 50 triệu dòng?** Index có điều kiện `WHERE returned_at IS NULL` thường đủ.
- **Bẫy:** "Partition làm mọi truy vấn nhanh hơn." Truy vấn không có khoá partition thường chậm hơn.
