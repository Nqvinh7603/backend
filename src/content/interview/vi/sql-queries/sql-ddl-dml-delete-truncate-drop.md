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
  wrong:
    - "Chọn đúng lệnh, nhưng `TRUNCATE` được xếp vào DDL: nó giải phóng cả vùng dữ liệu chứ không xử lý từng dòng."
    - "`DELETE` là DML, và nó xoá từng dòng nên chậm trên bảng log lớn."
    - "`DROP TABLE` xoá luôn cả cấu trúc bảng, trong khi đề yêu cầu giữ lại."
---

## Trả lời ngắn

SQL chia nhóm: **DDL** (cấu trúc bảng), **DML** (dữ liệu), **DCL** (phân quyền), **TCL** (transaction). `DELETE` xoá **từng dòng**, `TRUNCATE` **xoá sạch dữ liệu, giữ bảng**, `DROP` **xoá cả bảng**.

```mermaid
flowchart TD
  S["Lệnh SQL"] --> A["DDL: cấu trúc<br/>CREATE, ALTER, DROP, TRUNCATE"]
  S --> B["DML: dữ liệu<br/>SELECT, INSERT, UPDATE, DELETE"]
  S --> C["DCL: quyền<br/>GRANT, REVOKE"]
  S --> D["TCL: giao dịch<br/>COMMIT, ROLLBACK, SAVEPOINT"]
```


**3 ý phải nói:**

1. `TRUNCATE` thuộc DDL, nhanh.
2. `DELETE` có `WHERE`, chạy trigger.
3. Xoá lượng lớn thì xoá theo lô.

## 1. Ba lệnh xoá khác nhau ra sao?

Giống dọn tủ: lấy ra từng món (`DELETE`), đổ sạch tủ nhưng giữ tủ (`TRUNCATE`), vứt luôn cái tủ (`DROP`).

| | `DELETE` | `TRUNCATE` | `DROP` |
|---|---|---|---|
| Nhóm | DML | DDL | DDL |
| `WHERE` | có | không | không |
| Tốc độ | chậm, ghi log từng dòng | rất nhanh | nhanh |
| Rollback | có | PostgreSQL có; MySQL không | như `TRUNCATE` |

## 2. Xoá 100 triệu dòng bằng `DELETE` có sao không?

Có. Nó sinh log khổng lồ, giữ lock lâu và để lại bảng phình.

- Cần xoá hết: dùng `TRUNCATE`.
- Xoá một phần lớn: **xoá theo lô** (ví dụ 10.000 dòng mỗi vòng), hoặc chia **partition** theo thời gian rồi xoá cả partition.

## Câu hỏi nối tiếp

- **`TRUNCATE` có chạy trigger `ON DELETE` không?** Không chạy trigger theo dòng.
- **Đặt tên cột `order`, `user` được không?** Phải đặt trong ngoặc kép ở mọi nơi, dễ lỗi; đặt tên khác như `sort_order`.
- **Bẫy:** "`TRUNCATE` là `DELETE` nhanh hơn và luôn rollback được." Trên MySQL nó tự commit.
