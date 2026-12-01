---
title: "DDL, DML, DCL, TCL là gì? DELETE, TRUNCATE và DROP khác nhau thế nào?"
level: junior
access: free
order: 110
subtopic: sql-basics
tags: [sql-basics, ddl]
posts: [database, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, database-constraints-vs-app-validation]
quiz:
  question: "Cần xoá sạch dữ liệu bảng log, giữ nguyên cấu trúc bảng, càng nhanh càng tốt. Lệnh nào hợp, và nó thuộc nhóm nào?"
  options:
    - "`TRUNCATE`, thuộc DDL"
    - "`TRUNCATE`, thuộc DML"
    - "`DELETE` không có `WHERE`, thuộc DDL"
    - "`DROP TABLE`, thuộc DDL"
  answer: 0
  why: "`TRUNCATE` xoá sạch dữ liệu mà giữ bảng, nhanh vì không xoá từng dòng, và được xếp vào DDL. `DELETE` là DML, xoá từng dòng nên chậm; `DROP` xoá luôn cả bảng."
---

## Trả lời ngắn

SQL chia bốn nhóm: **DDL** (cấu trúc), **DML** (dữ liệu), **DCL** (phân quyền), **TCL** (giao dịch). `DELETE` xoá **từng dòng theo điều kiện**, `TRUNCATE` **xoá sạch dữ liệu, giữ bảng**, `DROP` **xoá cả bảng**.

```mermaid
flowchart TD
  S["Lệnh SQL"] --> A["DDL: cấu trúc<br/>CREATE, ALTER, DROP, TRUNCATE"]
  S --> B["DML: dữ liệu<br/>SELECT, INSERT, UPDATE, DELETE"]
  S --> C["DCL: quyền<br/>GRANT, REVOKE"]
  S --> D["TCL: giao dịch<br/>COMMIT, ROLLBACK, SAVEPOINT"]
```

**3 ý phải nói:**

1. **DDL** cấu trúc, **DML** dữ liệu, **DCL** quyền, **TCL** giao dịch; `TRUNCATE` thuộc **DDL**.
2. **`DELETE`** từng dòng, có `WHERE`, chạy trigger; **`TRUNCATE`** xoá sạch, nhanh (MySQL không rollback được); **`DROP`** xoá cả bảng.
3. Xoá lượng lớn: **theo lô** hoặc **drop partition**, không dùng một `DELETE` khổng lồ.

## 1. Ba lệnh xoá khác nhau ra sao?

| Tiêu chí | `DELETE` | `TRUNCATE` | `DROP` |
|---|---|---|---|
| Nhóm | DML | DDL | DDL |
| `WHERE` | Có | Không | Không |
| Cách làm | Xoá từng dòng, ghi log từng dòng, chạy trigger | Bỏ cả page/file, rất nhanh | Xoá cấu trúc, index, quyền |
| Rollback | Có | PostgreSQL: có. MySQL: không (commit ngầm) | Như `TRUNCATE` |
| Auto-increment | Giữ nguyên | MySQL: reset. PostgreSQL: giữ sequence, trừ khi `RESTART IDENTITY` | Mất |
| Có FK trỏ tới | Kiểm từng dòng | MySQL từ chối; PostgreSQL cần `CASCADE` | Cần `CASCADE` |

## 2. Xoá 100 triệu dòng bằng `DELETE` có sao không?

Có. Nó sinh **undo/WAL khổng lồ**, giữ lock lâu và để lại **bloat**.

- Cần xoá hết: dùng `TRUNCATE`.
- Xoá một phần lớn: **xoá theo lô** (ví dụ 10.000 dòng mỗi vòng), hoặc thiết kế **partition** để `DROP PARTITION`.

## 3. Sao không tự ghi dữ liệu ra file cho nhanh?

Database cho sẵn: truy vấn khai báo (SQL), **index**, ràng buộc toàn vẹn, transaction **ACID**, kiểm soát truy cập đồng thời, khôi phục sau crash. Tự làm lại những thứ đó trên file là tự viết một database tồi.

## Câu hỏi nối tiếp

- **Xoá 50 triệu dòng cũ trên production thế nào?** Theo lô, ngoài giờ cao điểm; tốt hơn là partition theo thời gian rồi drop partition.
- **`TRUNCATE` có chạy trigger `ON DELETE` không?** Không chạy trigger theo dòng.
- **Đặt tên cột `order`, `user` được không?** Phải quote ở mọi nơi, dễ lỗi trong ORM; đặt tên khác như `sort_order`.
- **Bẫy:** "`TRUNCATE` là `DELETE` nhanh hơn và luôn rollback được." Trên MySQL nó commit ngầm.
