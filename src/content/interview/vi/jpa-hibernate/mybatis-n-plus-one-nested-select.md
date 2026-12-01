---
title: "N+1 trong MyBatis xảy ra khi nào? Nested select, nested result và phân trang xử lý thế nào?"
level: mid
access: pro
order: 630
subtopic: mybatis
tags: [mybatis, n-plus-one, performance, pagination]
posts: [orm-va-jpa, jpa-persistence-context-va-n-plus-1]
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
---

## Trả lời ngắn

MyBatis bị N+1 khi `<collection>`/`<association>` dùng **nested select** (`select="..."`): lấy N user xong chạy thêm **một câu cho mỗi user**. Sửa bằng **nested result** (một câu JOIN) hoặc **hai câu có `IN`**; danh sách có phân trang thì dùng cách hai câu.

```mermaid
flowchart TD
  Q{"Tải cái gì?"} -->|"một bản ghi"| NS["nested select: ổn"]
  Q -->|"danh sách, không phân trang"| NR["nested result<br/>một câu JOIN"]
  Q -->|"danh sách có phân trang"| TW["câu 1: cha LIMIT<br/>câu 2: con WHERE IN"]
  TW --> G["ghép trong Java"]
```

**3 ý phải nói:**

1. N+1 do **`select=` lồng trong `resultMap`** khi tải danh sách; nó do cách viết mapping, **không phụ thuộc ORM**.
2. **JOIN + nested result**: một câu, nhưng lặp dữ liệu cha và **không `LIMIT` theo cha được**.
3. Danh sách có phân trang: **hai câu**, con lấy bằng `IN`; nested select chỉ ổn cho **một bản ghi** hoặc quan hệ hiếm đọc.

## 1. N+1 trông thế nào?

```xml
<resultMap id="UserMap" type="User">
  <id property="id" column="id"/>
  <collection property="orders" column="id" select="findOrdersByUserId"/>  <!-- 1 câu / user -->
</resultMap>
<select id="findAll" resultMap="UserMap">SELECT * FROM users</select>
```

100 user thành 101 câu SQL. Log mapper ở mức `DEBUG` (`logging.level.com.acme.mapper=DEBUG`) sẽ thấy cùng một câu lặp lại với `user_id` khác nhau.

## 2. Ba cách sửa khác nhau thế nào?

| Cách | Số câu | Ưu | Nhược |
|---|---|---|---|
| Nested result (JOIN + `<collection>`) | 1 | Gọn | Lặp dữ liệu cha theo số con; không `LIMIT` theo cha được |
| Hai câu: cha, rồi con `WHERE user_id IN (...)` | 2 | Phân trang đúng, không lặp dữ liệu | Ghép trong Java |
| Nested select + lazy loading | 1 + số lần truy cập | Chỉ tải khi cần | Vẫn N+1 nếu duyệt cả danh sách |

## 3. Vì sao JOIN collection phá phân trang?

`LIMIT 20` áp lên **dòng JOIN**: user đầu có 15 đơn thì trang 1 chỉ còn 2 user, và user thứ hai có thể **bị cắt mất một phần đơn**. Làm hai bước:

```sql
SELECT id, name FROM users WHERE status = 'ACTIVE' ORDER BY id LIMIT 20;   -- trang cha
SELECT * FROM orders WHERE user_id IN (/* 20 id ở trên */);                -- con của cả trang
```

Rồi `groupingBy(Order::getUserId)` trong Java: luôn đúng **2 câu**, dù trang có bao nhiêu user.

## 4. Khi nào nested select vẫn ổn?

- **Trang chi tiết một bản ghi**: 1 + 1 câu, chấp nhận được.
- **Quan hệ hiếm khi đọc**, bật lazy (`fetchType="lazy"`): chỉ chạy khi gọi getter. Lazy cần proxy, và session phải còn mở lúc truy cập.

## Câu hỏi nối tiếp

- **Chặn N+1 tái phát thế nào?** Test tích hợp đếm số câu SQL (datasource-proxy) cho các API danh sách.
- **JOIN nhiều collection cùng lúc?** Tích Descartes: 10 đơn × 5 địa chỉ = 50 dòng cho một user; tách câu.
- **Danh sách `IN` quá dài?** Chia lô, hoặc PostgreSQL `= ANY(#{ids}::bigint[])` với một tham số mảng (cần `ArrayTypeHandler`).
- **Bẫy:** "MyBatis không có ORM nên không bị N+1." N+1 do cách viết mapping, không phụ thuộc ORM.
