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

DDL định nghĩa bảng, DML đọc ghi dữ liệu, DCL phân quyền, TCL điều khiển transaction. `DELETE` xoá từng dòng, `TRUNCATE` xoá sạch dữ liệu nhưng giữ bảng, `DROP` xoá cả bảng.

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

## 1. `DELETE`, `TRUNCATE` và `DROP` trên cùng bảng `access_log`

Giả sử `access_log` đang đầy dữ liệu test và cần dọn trước ngày chạy thật. `DELETE FROM access_log` dọn được, nhưng database phải đánh dấu xoá và ghi log cho từng dòng, bảng càng lớn càng lâu. `TRUNCATE access_log` bỏ luôn vùng dữ liệu nên xong rất nhanh, còn cột, index và quyền vẫn nguyên. `DROP TABLE access_log` thì mất cả bảng, lệnh `INSERT` tiếp theo sẽ lỗi.

Ở đây chọn `TRUNCATE`. Chỉ xoá một phần thì phải dùng `DELETE`, hai lệnh kia không nhận `WHERE`. `TRUNCATE` cũng bị từ chối nếu có bảng khác giữ foreign key trỏ tới bảng này.

## 2. `TRUNCATE` rollback được trên PostgreSQL, không được trên MySQL

PostgreSQL cho DDL nằm trong transaction, nên chạy `TRUNCATE` hay `DROP` rồi `ROLLBACK` thì dữ liệu còn nguyên. MySQL và Oracle tự commit khi gặp hai lệnh này, `ROLLBACK` sau đó không lấy lại được gì. `DELETE` thì rollback được trên cả ba.

## 3. Xoá log cũ trong bảng 100 triệu dòng theo từng lô

Một lệnh `DELETE` cho hàng chục triệu dòng sinh rất nhiều log, giữ lock tới khi commit và để bảng phình. Chia nhỏ ra, mỗi lô một transaction:

```sql
-- PostgreSQL: lặp lại tới khi xoá được 0 dòng
DELETE FROM access_log
WHERE id IN (SELECT id FROM access_log
             WHERE created_at < DATE '2026-01-01' LIMIT 10000);
```

Phải dọn hằng tháng thì chia partition theo tháng rồi `DROP` partition cũ.

## Câu hỏi nối tiếp

- **`TRUNCATE` có chạy trigger `ON DELETE` không?** Không, vì nó không xử lý từng dòng.
- **Đặt tên cột là `order` được không?** Được, nhưng lần nào cũng phải đặt trong ngoặc kép (MySQL dùng backtick). Nên đặt `sort_order`.
- **Bẫy:** Coi `TRUNCATE` như một `DELETE` chạy nhanh. Trên MySQL nó commit luôn cả những thay đổi trước đó trong transaction.
