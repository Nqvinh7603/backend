---
title: "DDL, DML, DCL, TCL là gì? DELETE, TRUNCATE và DROP khác nhau thế nào?"
level: junior
access: free
order: 10
tags: [sql-basics, ddl]
posts: [database, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, database-constraints-vs-app-validation]
---

## Trả lời ngắn

SQL chia thành DDL (định nghĩa cấu trúc: `CREATE`, `ALTER`, `DROP`, `TRUNCATE`), DML (thao tác dữ liệu: `SELECT`, `INSERT`, `UPDATE`, `DELETE`), DCL (phân quyền: `GRANT`, `REVOKE`) và TCL (giao dịch: `COMMIT`, `ROLLBACK`, `SAVEPOINT`). `DELETE` xoá từng dòng theo điều kiện, `TRUNCATE` xoá sạch dữ liệu nhưng giữ bảng, `DROP` xoá luôn cả bảng.

## Giải thích sâu

Lý do dùng database thay vì tự ghi file: bạn được miễn phí truy vấn khai báo (SQL), index, ràng buộc toàn vẹn, transaction ACID, kiểm soát truy cập đồng thời và khôi phục sau crash. Tự làm lại những thứ này trên file là tự viết một database tồi.

| | `DELETE` | `TRUNCATE` | `DROP` |
|---|---|---|---|
| Loại | DML | DDL | DDL |
| `WHERE` | Có | Không | Không |
| Cơ chế | Xoá từng dòng, ghi log từng dòng, chạy trigger | Giải phóng page/file, cực nhanh | Xoá cấu trúc, index, quyền |
| Rollback | Có | PostgreSQL: có (DDL transactional). MySQL: không, gây implicit commit | Như `TRUNCATE` |
| Auto-increment | Giữ nguyên | Reset | Mất |
| FK tham chiếu tới | Kiểm tra từng dòng | MySQL từ chối; PostgreSQL cần `CASCADE` | Cần `CASCADE` |

`DELETE` cả bảng 100 triệu dòng sẽ sinh lượng undo/WAL khổng lồ, giữ lock lâu và để lại bloat; nếu cần xoá hết, `TRUNCATE` tốt hơn. Nếu chỉ xoá một phần lớn, xoá theo lô (`LIMIT 10_000` mỗi vòng) hoặc thiết kế partition để `DROP PARTITION`.

Đặt tên cột trùng từ khoá (`order`, `user`, `group`) buộc phải quote ở mọi nơi (`"order"` hay `` `order` ``), rất dễ lỗi trong ORM và query viết tay; hãy chọn tên khác như `sort_order`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Xoá 50 triệu dòng cũ trên production thế nào?" → xoá theo lô, ngoài giờ cao điểm, hoặc partition theo thời gian rồi drop partition.
- Nêu khác biệt PostgreSQL và MySQL về DDL trong transaction là điểm cộng.
- `TRUNCATE` không kích hoạt trigger `ON DELETE` theo dòng.
- **Hiểu lầm thường gặp:** `TRUNCATE` là "`DELETE` nhanh hơn" và luôn rollback được — trên MySQL nó commit ngầm, không rollback được.
