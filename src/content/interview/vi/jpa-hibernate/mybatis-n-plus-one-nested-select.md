---
title: "N+1 trong MyBatis xảy ra khi nào? Nested select, nested result và phân trang xử lý thế nào?"
level: mid
access: pro
order: 640
subtopic: mybatis
tags: [mybatis, n-plus-one, performance, pagination]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch, jpa-persistence-context-va-n-plus-1]
related: [mybatis-resulttype-vs-resultmap, jpa-n-plus-one-problem]
quiz:
  question: "Màn danh sách user có phân trang, mỗi user kèm danh sách role. Trong MyBatis nạp thế nào là hợp nhất?"
  options:
    - "Hai câu: trang user có `LIMIT`, rồi lấy role bằng `IN` các user id"
    - "`<collection select=...>` chạy nested select cho từng user"
    - "Một câu JOIN với nested result, đặt `LIMIT` trên câu JOIN"
    - "Đổi sang `resultType` để MyBatis tự gom role vào user"
  answer: 0
  why: "Nested select là N+1, còn `LIMIT` trên câu JOIN cắt theo dòng con chứ không theo user. Hai câu với `IN` vừa phân trang đúng vừa chỉ tốn hai query."
  wrong:
    - "Nested select chạy thêm một câu lấy role cho mỗi user: trang 20 user thành 21 câu, đúng kiểu N+1."
    - "`LIMIT` trên câu JOIN đếm theo dòng user-role, nên user nhiều role chiếm nhiều dòng và trang bị thiếu user."
    - "`resultType` chỉ map mỗi dòng thành một object phẳng; gom dòng con vào list cần `resultMap` với `<collection>`."
---

## Trả lời ngắn

N+1 xảy ra khi `<collection>` dùng **nested select**: lấy N user rồi thêm **một câu mỗi user**. Có phân trang thì dùng **hai câu**: trang cha, rồi con bằng `IN`.

```mermaid
flowchart TD
  Q{"Tải cái gì?"} -->|"một bản ghi"| NS["nested select: ổn"]
  Q -->|"danh sách không phân trang"| NR["một câu JOIN"]
  Q -->|"danh sách có phân trang"| TW["câu 1: cha LIMIT<br/>câu 2: con WHERE IN"]
```

**3 ý phải nói:**

1. N+1 do cách viết mapping.
2. JOIN collection không phân trang đúng được.
3. Phân trang thì dùng hai câu với `IN`.

## 1. N+1 trông thế nào?

Giống gọi điện cho từng khách hỏi đơn hàng, thay vì in một danh sách.

```xml
<collection property="orders" column="id" select="findOrdersByUserId"/>  <!-- 1 câu / user -->
```

100 user thành 101 câu SQL; log mapper mức `DEBUG` sẽ thấy cùng một câu lặp lại.

## 2. Vì sao JOIN phá phân trang?

`LIMIT 20` đếm theo **dòng JOIN**, không theo user: user đầu có 15 đơn thì trang 1 chỉ còn 2 user. Làm hai bước:

```sql
SELECT id, name FROM users ORDER BY id LIMIT 20;
SELECT * FROM orders WHERE user_id IN (/* 20 id ở trên */);
```

Rồi gom theo `userId` trong Java: luôn đúng 2 câu.

## 3. Khi nào nested select vẫn ổn?

- Trang chi tiết một bản ghi: 1 + 1 câu.
- Quan hệ hiếm khi đọc, bật lazy: chỉ chạy khi gọi getter.

## Câu hỏi nối tiếp

- **Chặn N+1 quay lại?** Test tích hợp đếm số câu SQL cho các API danh sách.
- **Danh sách `IN` quá dài?** Chia lô, hoặc PostgreSQL `= ANY(...)` với một tham số mảng.
- **Bẫy:** "MyBatis không có ORM nên không bị N+1." N+1 do cách viết mapping.
