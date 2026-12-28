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

N+1 xảy ra khi `<collection>` dùng nested select: lấy N user rồi chạy thêm một câu cho mỗi user. Có phân trang thì dùng hai câu: trang cha, rồi con bằng `IN`.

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

## 1. Nested select trong `<collection>` gây N+1

Bật log mapper mức `DEBUG` rồi mở màn danh sách. Câu đầu lấy 100 user, theo sau là 100 câu lấy đơn hàng giống hệt nhau, chỉ khác `user_id`. Nguyên nhân là thuộc tính `select` ở dòng này:

```xml
<collection property="orders" column="id" select="findOrdersByUserId"/>  <!-- 1 câu / user -->
```

MyBatis dựng xong user nào thì gọi `findOrdersByUserId` cho user đó. Trên máy dev có 5 user nên không ai thấy chậm.

## 2. Phân trang bằng hai câu SQL thay cho JOIN

Danh sách không phân trang thì một câu JOIN là gọn nhất. Thêm `LIMIT 20` vào thì hỏng, vì DB đếm dòng sau khi JOIN. User đầu có 15 đơn, user thứ hai có 5 đơn là đủ 20 dòng, trang 1 chỉ còn 2 user.

Vì vậy cắt trang trên bảng user trước, rồi mới lấy đơn:

```sql
SELECT id, name FROM users ORDER BY id LIMIT 20;
SELECT * FROM orders WHERE user_id IN (/* 20 id ở trên */);
```

Sau đó gom đơn theo `userId` trong Java. Phải viết thêm vài dòng code gom, bù lại trang nào cũng đúng 20 user và chỉ tốn 2 câu.

## 3. Khi nào nên dùng nested select

Trang chi tiết một user chỉ tốn 1 + 1 câu, cứ để vậy cho dễ đọc. Quan hệ hiếm khi cần tới thì bật lazy, câu con chỉ chạy khi có người gọi getter. Nhưng nếu vòng lặp gọi getter của từng user thì N+1 quay lại.

## Câu hỏi nối tiếp

- **Chặn N+1 quay lại?** Test tích hợp đếm số câu SQL cho các API danh sách.
- **Danh sách `IN` quá dài?** Chia lô, hoặc PostgreSQL `= ANY(...)` với một tham số mảng.
- **Bẫy:** Cho rằng N+1 là bệnh riêng của Hibernate nên không soát mapper. Một `<collection select=...>` ở API danh sách là đủ gây N+1.
