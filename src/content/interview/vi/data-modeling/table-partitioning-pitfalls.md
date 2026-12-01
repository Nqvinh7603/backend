---
title: "Khi nào nên partition bảng, và partition bảng orders theo created_at thì những gì có thể hỏng?"
level: senior
access: pro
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
---

## Trả lời ngắn

**Partition** chia một bảng logic thành nhiều bảng vật lý theo khoá; đáng dùng khi bảng **rất lớn**, truy vấn **lọc theo khoá partition**, và cần **xoá dữ liệu cũ theo khối**.

```mermaid
flowchart TD
  Q["SELECT trên orders<br/>partition theo created_at"] --> K{"WHERE có<br/>created_at?"}
  K -->|"có"| P["Pruning: chỉ đọc<br/>vài partition"]
  K -->|"không, chỉ id"| A["Quét mọi partition"]
```

**3 ý phải nói:**

1. Truy vấn **thiếu khoá partition** quét mọi partition, có thể chậm hơn bảng thường.
2. **Unique/PK phải chứa khoá partition**; partition tương lai phải **tạo tự động**.
3. Lợi ích lớn nhất: **`DROP PARTITION`** thay cho `DELETE` hàng loạt.

## 1. Có nên partition bảng lớn đang chậm?

Hỏi theo thứ tự trước:

1. Query/index đã tối ưu chưa?
2. Archive được dữ liệu cũ không?
3. Có cần read replica, cache?

Partition **không làm lookup theo id nhanh hơn**: B-tree 3 tầng hay 4 tầng chênh rất ít.

## 2. Khi nào không nên partition?

- **Bảng nhỏ**: thêm overhead lúc lập plan, nhiều file.
- **Bảng truy vấn chủ yếu theo `id`**: `WHERE id = ?` không có `created_at` phải dò index của **mọi** partition.

## 3. Partition `orders` theo `created_at` thì cái gì hỏng?

| Vấn đề | Chi tiết |
|---|---|
| PK/unique | PostgreSQL bắt khoá partition nằm trong mọi unique: PK thành `(id, created_at)`, `id` không còn được đảm bảo duy nhất toàn cục |
| FK tới `orders` | Cần cả hai cột; Hibernate phải map composite id hoặc bỏ FK |
| Pruning thất bại | `WHERE created_at::date = ?`, tham số khác kiểu, `now()` trong prepared statement (PG 11+ có runtime pruning, nhưng không mọi trường hợp) |
| Quên tạo partition tương lai | Insert lỗi, hoặc rơi vào default partition phình to |
| Update đổi khoá partition | Di chuyển dòng giữa partition (delete + insert) |
| Hàng nghìn partition | Planning chậm, tốn lock |

Tạo trước partition bằng **`pg_partman`** hoặc job chạy trước vài tháng.

## 4. Lợi ích lớn nhất là gì?

- **Xoá dữ liệu cũ tức thì** bằng `DETACH/DROP PARTITION` thay vì `DELETE` hàng chục triệu dòng.
- **Vacuum và index nhỏ** theo từng partition.

## Câu hỏi nối tiếp

- **Màn hình "phiếu quá hạn" chậm trên bảng 50 triệu dòng?** Partial index `WHERE returned_at IS NULL` thường đủ, chưa cần partition.
- **Chia theo khoảng nào?** Theo truy vấn và retention; theo tháng là phổ biến.
- **Bẫy:** "Partition làm mọi truy vấn nhanh hơn." Truy vấn không có khoá partition thường chậm hơn.
