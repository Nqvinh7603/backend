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
  wrong:
    - "Mặc định unique coi các NULL là khác nhau. Muốn báo trùng phải khai báo `NULLS NOT DISTINCT`."
    - "Chỉ `PRIMARY KEY` mới kéo theo `NOT NULL`. Cột `UNIQUE` vẫn nhận NULL."
    - "INSERT hoặc chèn được hoặc báo lỗi, không tự bỏ qua dòng nào trừ khi viết `ON CONFLICT DO NOTHING`."
---

## Trả lời ngắn

**Primary key** định danh dòng: mỗi bảng **đúng một**, **không NULL**. **Unique key** cũng chặn trùng, nhưng có **nhiều** và cột **được NULL**. Key là **luật dữ liệu**, index là **cấu trúc tìm nhanh**.

```mermaid
flowchart TD
  PK["Primary key<br/>một, không NULL"] -->|"hiện thực bằng"| UI["Unique index"]
  UK["Unique key<br/>nhiều, cho NULL"] -->|"hiện thực bằng"| UI
  FK["Foreign key bảng con"] -->|"trỏ tới"| PK
```



**3 ý phải nói:**

1. PK một, không NULL; unique nhiều.
2. Unique cho nhiều dòng NULL.
3. FK PostgreSQL không tự có index.

## 1. Khác nhau ở đâu?

Giống giấy tờ: số căn cước (PK) ai cũng có và chỉ một; email hay số điện thoại (unique) không trùng nhau nhưng có người không có.

| | Primary key | Unique key |
|---|---|---|
| Số lượng | 1 mỗi bảng | nhiều |
| NULL | không | được |
| Dùng cho | định danh dòng, đích của foreign key | email, mã đơn |

## 2. Unique có cho nhiều NULL không?

Có. Theo chuẩn SQL, NULL không bằng NULL, nên nhiều dòng `email IS NULL` vẫn hợp lệ. PostgreSQL 15+ có `UNIQUE NULLS NOT DISTINCT` nếu chỉ muốn một NULL.

## 3. Nên chọn PK thế nào?

Dùng **khoá thay thế** (`bigint` tự tăng hoặc UUIDv7) làm PK, và đặt `UNIQUE` trên **khoá tự nhiên** (email, mã số thuế):

```sql
CREATE TABLE users (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);
```

Nghiệp vụ đổi (ví dụ cho đổi email) thì PK vẫn ổn định.

## Câu hỏi nối tiếp

- **Composite primary key dùng khi nào?** Bảng nối nhiều-nhiều như `(user_id, course_id)`.
- **Foreign key là gì?** Cột trỏ tới PK bảng khác, như `orders.user_id REFERENCES users(id)`: DB chặn đơn của user không tồn tại.
- **Bẫy:** "Foreign key luôn có index sẵn." PostgreSQL không tự tạo; thiếu index làm join và xoá dòng cha chậm.
