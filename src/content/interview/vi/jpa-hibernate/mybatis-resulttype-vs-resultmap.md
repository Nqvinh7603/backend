---
title: "resultType và resultMap trong MyBatis khác nhau thế nào? Map object lồng nhau và collection ra sao?"
level: junior
access: free
order: 520
subtopic: mybatis
tags: [mybatis, result-mapping]
posts: [orm-va-jpa]
related: [mybatis-dynamic-sql-xml-vs-annotation, mybatis-n-plus-one-nested-select, jpa-vs-hibernate-vs-jdbc-mybatis]
---

## Trả lời ngắn

**`resultType`** để MyBatis **tự map theo tên**: cột `email` vào field `email`. Hợp với kết quả **phẳng**. **`resultMap`** là mapping **khai báo tay**: dùng khi tên cột khác tên field, cần đổi kiểu, hoặc kết quả JOIN phải dựng thành **object lồng nhau** (`<association>`) hay **collection** (`<collection>`). Bật `map-underscore-to-camel-case` thì `user_name` tự vào `userName`, bớt phần lớn lý do phải viết `resultMap`.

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

## Tóm tắt

- `resultType`: tự map theo tên, cho kết quả phẳng.
- `resultMap`: mapping tay, cho tên lệch, đổi kiểu, lồng nhau.
- Bật `map-underscore-to-camel-case` để bớt `resultMap`.
- `<id>` quyết định cách gộp dòng JOIN; alias cột trùng tên.

## Câu hỏi nối tiếp

- **Map vào Java `record` được không?** Được, qua `<constructor>` với `<idArg>`/`<arg>` trong `resultMap`.
- **Kết quả JOIN có collection kèm `LIMIT` thì sao?** `LIMIT` đếm theo dòng JOIN chứ không theo user cha; phân trang id cha trước.
- **Cột thừa trong SELECT có hại không?** Không lỗi nhưng tốn băng thông; liệt kê cột thay cho `SELECT *`.
- **Bẫy:** "Field `null` là do DB không có dữ liệu." Rất hay là do tên cột không khớp field.
