---
title: "resultType và resultMap trong MyBatis khác nhau thế nào? Map object lồng nhau và collection ra sao?"
level: junior
access: free
order: 620
subtopic: mybatis
tags: [mybatis, result-mapping]
posts: [orm-va-jpa]
related: [mybatis-dynamic-sql-xml-vs-annotation, mybatis-n-plus-one-nested-select, jpa-vs-hibernate-vs-jdbc-mybatis]
quiz:
  question: "Một câu JOIN trả mỗi đơn kèm nhiều item; bạn muốn dựng `Order` có `List<Item>`. Dùng gì?"
  options:
    - "`resultType` là `Order`, MyBatis tự gom dòng theo tên cột"
    - "`resultMap` có `<id>` và `<collection>` cho items"
    - "`resultType` kèm bật `map-underscore-to-camel-case`"
    - "Hai `resultType` lồng nhau bằng `<include>`"
  answer: 1
  why: "`resultType` chỉ map phẳng theo tên cột, không dựng collection. `resultMap` với `<collection>` dựng list, và `<id>` cho MyBatis biết dòng nào thuộc cùng một `Order`."
---

## Trả lời ngắn

**`resultType`** để MyBatis **tự map theo tên** cột vào field, hợp với kết quả **phẳng**. **`resultMap`** là mapping **khai báo tay**, dùng khi tên lệch, cần đổi kiểu, hoặc dựng **object lồng nhau** và **collection** từ câu JOIN.

```mermaid
flowchart TD
  Q{"Kết quả phẳng,<br/>tên cột khớp field?"} -->|"có, hoặc bật camelCase"| T["resultType"]
  Q -->|"không"| R["resultMap"]
  R --> I["id: gộp dòng JOIN"]
  R --> A["association: object lồng"]
  R --> C["collection: danh sách con"]
```

**3 ý phải nói:**

1. Bật **`map-underscore-to-camel-case`** thì `user_name` tự vào `userName`, bớt phần lớn lý do viết `resultMap`.
2. **`resultMap`** cho tên lệch, `TypeHandler` (enum, JSON), và **`<association>`/`<collection>`** từ câu JOIN.
3. **`<id>`** quyết định cách gộp dòng JOIN; cột trùng tên phải **alias**, nếu không field `null` hoặc bị ghi đè.

## 1. Khi nào `resultType` là đủ?

```xml
<select id="findById" resultType="com.acme.User">
  SELECT id, user_name, created_at FROM users WHERE id = #{id}
</select>
```

```yaml
mybatis:
  configuration:
    map-underscore-to-camel-case: true   # user_name → userName, created_at → createdAt
```

Không bật cờ này và không đặt alias (`user_name AS userName`) thì field nhận **`null` mà không báo lỗi**.

## 2. Map quan hệ từ một câu JOIN thế nào?

```xml
<resultMap id="UserWithOrders" type="User">
  <id property="id" column="user_id"/>                <!-- khoá để gộp dòng -->
  <result property="name" column="user_name"/>
  <collection property="orders" ofType="Order">
    <id property="id" column="order_id"/>
    <result property="total" column="order_total"/>
  </collection>
</resultMap>
```

JOIN trả về **nhiều dòng cho một user**; MyBatis dựa vào **`<id>`** để gộp chúng thành một `User` có `List<Order>`. Quan hệ nhiều-một (đơn → khách hàng) thì dùng `<association>`.

## 3. Chọn cái nào?

| Tình huống | Dùng |
|---|---|
| Tên cột khớp field (hoặc đã bật camelCase) | `resultType` |
| Đếm, tổng | `resultType="long"` |
| Không cần class | `resultType="map"` |
| Đổi kiểu, dùng `TypeHandler` (enum, JSON) | `resultMap` |
| Object lồng, collection từ JOIN | `resultMap` + `<association>`/`<collection>` |

## 4. Viết `resultMap` hay sai ở đâu?

- **Thiếu `<id>`**: MyBatis phải so mọi cột để gộp dòng, chậm và dễ gộp sai.
- **Trùng tên cột** giữa hai bảng (`id`, `name`): phải đặt alias (`u.id AS user_id`), nếu không bảng sau ghi đè bảng trước.
- **Sửa schema mà quên `resultMap`**: không có lỗi lúc biên dịch; cần test mapper với DB thật (Testcontainers).

## Câu hỏi nối tiếp

- **Map vào Java `record` được không?** Được, qua `<constructor>` với `<idArg>`/`<arg>` trong `resultMap`.
- **Kết quả JOIN có collection kèm `LIMIT` thì sao?** `LIMIT` đếm theo dòng JOIN chứ không theo user cha; phân trang id cha trước.
- **Cột thừa trong SELECT có hại không?** Không lỗi nhưng tốn băng thông; liệt kê cột thay cho `SELECT *`.
- **Bẫy:** "Field `null` là do DB không có dữ liệu." Rất hay là do tên cột không khớp field.
