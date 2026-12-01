---
title: "Primary key khác unique key thế nào? Key khác index ra sao?"
level: junior
access: free
order: 120
subtopic: sql-basics
tags: [keys, constraints, index]
posts: [index-ben-trong-b-tree-clustered-heap, database]
related: [database-constraints-vs-app-validation, clustered-index-vs-heap-table, uuid-vs-auto-increment-primary-key]
quiz:
  question: "PostgreSQL, cột `email` có `UNIQUE` (mặc định). Chèn hai dòng đều có `email` là NULL thì sao?"
  options:
    - "Lỗi trùng khoá, vì hai NULL được coi là bằng nhau"
    - "Lỗi, vì cột `UNIQUE` tự động thành `NOT NULL`"
    - "Dòng thứ hai bị bỏ qua mà không báo lỗi"
    - "Cả hai đều chèn được, vì NULL không bằng NULL"
  answer: 3
  why: "Unique key cho phép nhiều NULL vì NULL không so bằng nhau; PostgreSQL 15+ mới có `NULLS NOT DISTINCT` để chặn. Chỉ primary key mới buộc `NOT NULL`."
---

## Trả lời ngắn

**Primary key** định danh mỗi dòng: mỗi bảng **đúng một**, **không được NULL**. **Unique key** cũng chặn trùng, nhưng có **nhiều**, và cột **được NULL**. Key là **luật về dữ liệu**, index là **cấu trúc để tìm nhanh**.

```mermaid
flowchart TD
  PK["Primary key<br/>một, không NULL"] -->|"hiện thực bằng"| UI["Unique index"]
  UK["Unique key<br/>nhiều, cho NULL"] -->|"hiện thực bằng"| UI
  FK["Foreign key bảng con"] -->|"trỏ tới"| PK
```

**3 ý phải nói:**

1. **PK**: một, không NULL, định danh dòng, đích của FK; **unique**: nhiều, cho NULL, chặn trùng khoá nghiệp vụ.
2. Unique cho **nhiều NULL** (PostgreSQL 15+ có `NULLS NOT DISTINCT`); key là **ràng buộc**, index là **cấu trúc**.
3. Chọn **surrogate PK + unique trên natural key**; FK trong PostgreSQL **không tự có index**.

## 1. Khác nhau ở đâu?

| Tiêu chí | Primary key | Unique key |
|---|---|---|
| Số lượng | 1 mỗi bảng | Nhiều |
| NULL | Không | Được (thường nhiều NULL) |
| Vai trò | Đích của foreign key, định danh dòng | Khoá nghiệp vụ: email, mã đơn |
| InnoDB | Clustered index, dữ liệu xếp theo PK | Secondary index |

## 2. Unique có cho nhiều NULL không?

Theo chuẩn SQL, **`NULL` không bằng `NULL`**, nên PostgreSQL và MySQL cho nhiều dòng `email IS NULL` dù có `UNIQUE(email)`.

- PostgreSQL 15+: `UNIQUE NULLS NOT DISTINCT` nếu chỉ muốn một NULL.
- SQL Server ngược lại: unique chỉ cho **một** NULL.

## 3. Key và index có phải một?

**Không.** Foreign key là ràng buộc nhưng PostgreSQL **không tự tạo index** cho nó (InnoDB thì có). Ngược lại, index thường không ràng buộc gì.

## 4. Nên chọn PK thế nào?

**Surrogate key** (khoá thay thế, `bigint` identity hoặc UUIDv7) làm PK; đặt `UNIQUE` trên **natural key** (khoá tự nhiên: email, mã số thuế). PK ổn định khi nghiệp vụ đổi, unique vẫn chặn trùng.

```sql
CREATE TABLE users (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);
```

## Câu hỏi nối tiếp

- **Composite primary key dùng khi nào?** Bảng nối N–N như `(user_id, course_id)`.
- **Vì sao PK InnoDB nên ngắn và tăng dần?** PK quyết định cách lưu dòng và nằm trong mọi secondary index.
- **Foreign key là gì?** Cột trỏ tới PK (hoặc unique key) của bảng khác, ví dụ `orders.user_id REFERENCES users(id)`: DB chặn tạo đơn cho user không tồn tại và chặn xoá user còn đơn (trừ khi khai báo `ON DELETE`).
- **Bẫy:** "Foreign key luôn có index sẵn." PostgreSQL không tự tạo; thiếu index cột FK làm join và xoá cha chậm.
