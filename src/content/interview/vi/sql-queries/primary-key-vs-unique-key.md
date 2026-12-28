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

Primary key định danh dòng, mỗi bảng tối đa một, không NULL. Unique key cũng chặn trùng, nhưng có thể có nhiều và được NULL. Key là ràng buộc, index là cấu trúc tìm nhanh.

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

## 1. `id` làm primary key, `email` đặt `UNIQUE`

Bảng `users` dưới đây có hai cột không được trùng, nhưng chỉ `id` là primary key:

```sql
CREATE TABLE users (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);
```

`email` là khoá tự nhiên, tức dữ liệu có nghĩa ngoài đời, nên có ngày người dùng đổi. Nếu lấy nó làm primary key thì mọi bảng trỏ tới cũng phải đổi theo. `id` là khoá thay thế, chỉ dùng để định danh nên không có lý do gì phải sửa. Vì vậy nên chọn `bigint` tự tăng hoặc UUIDv7 làm primary key, còn email, mã số thuế thì đặt `UNIQUE`.

## 2. Cột `UNIQUE` nhận nhiều dòng NULL

Bỏ `NOT NULL` ở cột `email` rồi chèn hai dòng không có email, PostgreSQL nhận cả hai. SQL không coi NULL bằng NULL, nên hai dòng đó không bị tính là trùng. Từ PostgreSQL 15, viết `UNIQUE NULLS NOT DISTINCT` nếu chỉ cho phép một dòng NULL.

## 3. Database dùng unique index để kiểm tra key

Khi khai báo primary key hay unique key, PostgreSQL tự tạo một unique index để dò giá trị trùng mỗi lần ghi. Index thường thì chỉ giúp tìm nhanh, không cấm giá trị trùng.

## Câu hỏi nối tiếp

- **Khi nào dùng composite primary key?** Ở bảng nối nhiều-nhiều, ví dụ `(user_id, course_id)`.
- **Foreign key là gì?** Là cột trỏ tới primary key (hoặc unique key) của bảng khác. `orders.user_id REFERENCES users(id)` chặn đơn của user không tồn tại.
- **Bẫy:** Nhiều người tin foreign key có sẵn index. PostgreSQL không tự tạo, nên xoá một user phải quét cả bảng `orders`.
