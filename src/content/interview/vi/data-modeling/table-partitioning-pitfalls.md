---
title: "Khi nào nên partition bảng, và partition bảng orders theo created_at thì những gì có thể hỏng?"
level: senior
access: pro
order: 510
tags: [partitioning, scaling, postgresql]
posts: [join-algorithm-va-partition, database-bai-tap-thu-vien]
related: [postgresql-index-types-gin-gist-brin, add-index-on-large-production-table, join-algorithms-nested-loop-hash-merge]
---

## Trả lời ngắn

Partition chia một bảng logic thành nhiều bảng vật lý theo khoá (range, list, hash). Nó đáng dùng khi bảng rất lớn (hàng trăm GB, hàng trăm triệu dòng), hầu hết truy vấn lọc theo khoá partition, và cần xoá/lưu trữ dữ liệu cũ theo khối. Rủi ro chính: truy vấn không có khoá partition phải quét mọi partition, unique/PK phải chứa khoá partition, và việc tạo partition mới phải được tự động hoá.

## Giải thích sâu

**Trước khi partition bảng lớn đang chậm**, hỏi theo thứ tự: query/index đã tối ưu chưa? Có archive dữ liệu cũ được không? Có cần read replica, cache? Partition không làm một query lookup theo id nhanh hơn — B-tree 3 tầng hay 4 tầng chênh rất ít.

**Không nên partition** bảng nhỏ (overhead planning, nhiều file) hoặc bảng truy vấn chủ yếu theo `id`: `WHERE id = ?` không có `created_at` thì phải dò index của *mọi* partition.

**Partition `orders` theo `created_at` — những gì hỏng:**

- **PK/unique:** PostgreSQL yêu cầu khoá partition nằm trong mọi unique constraint → PK thành `(id, created_at)`; không còn đảm bảo `id` duy nhất toàn cục (phải dựa vào sequence/UUID).
- **FK tham chiếu tới `orders`** cần cả hai cột; ORM như Hibernate phải map composite id hoặc bỏ FK.
- **Pruning thất bại:** `WHERE created_at::date = ?`, tham số kiểu khác, hoặc hàm `now()` trong prepared statement khiến pruning lúc plan không xảy ra (PG 11+ có runtime pruning nhưng không phải mọi trường hợp).
- **Quên tạo partition tương lai** → insert lỗi (hoặc rơi vào default partition phình to). Dùng `pg_partman` hoặc job tạo trước vài tháng.
- **Update đổi khoá partition** là di chuyển dòng giữa partition (delete + insert).
- Quá nhiều partition (hàng nghìn) làm planning chậm và tốn lock.

Lợi ích lớn nhất: xoá dữ liệu cũ bằng `DETACH/DROP PARTITION` tức thì thay vì `DELETE` hàng chục triệu dòng; vacuum và index nhỏ theo từng partition.

## Mẹo trả lời / Câu hỏi nối tiếp

- Phân biệt partition (trong một server) với sharding (nhiều server).
- Hỏi tiếp: "Màn hình 'phiếu quá hạn' chậm trên bảng 50 triệu dòng?" → partial index `WHERE returned_at IS NULL` thường đủ, chưa cần partition.
- Chọn khoảng chia partition theo truy vấn và retention: theo tháng là phổ biến.
- **Hiểu lầm thường gặp:** "partition làm mọi query nhanh hơn" — query không có khoá partition thường chậm hơn.
