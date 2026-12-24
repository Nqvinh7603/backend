---
title: "resultType và resultMap trong MyBatis khác nhau thế nào? Map object lồng nhau và collection ra sao?"
level: junior
access: pro
order: 630
subtopic: mybatis
tags: [mybatis, result-mapping]
posts: [mybatis-co-ban-spring-boot]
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
  wrong:
    - "`resultType` map mỗi dòng thành một object riêng theo tên cột; nó không gom nhiều dòng về một `Order`."
    - "Cấu hình đó chỉ đổi tên `order_id` thành `orderId` khi map; kết quả vẫn phẳng, không có list."
    - "`<include>` dùng để chèn lại đoạn SQL khai báo bằng `<sql>`, không lồng được kiểu kết quả vào nhau."
---

## Trả lời ngắn

**`resultType`** tự map cột vào field **theo tên**, hợp kết quả phẳng. **`resultMap`** là mapping **khai báo tay**, dùng khi tên lệch hoặc dựng **danh sách con** từ JOIN.

```mermaid
flowchart TD
  Q{"Kết quả phẳng,<br/>tên cột khớp field?"} -->|"có"| T["resultType"]
  Q -->|"không"| R["resultMap"]
  R --> I["id: gộp dòng JOIN"]
  R --> C["collection: danh sách con"]
```

**3 ý phải nói:**

1. Bật `map-underscore-to-camel-case` để bớt viết `resultMap`.
2. Dựng `List` con từ JOIN thì cần `resultMap`.
3. `<id>` quyết định cách gộp các dòng JOIN.

## 1. Khi nào `resultType` là đủ?

Giống điền form theo đúng tên ô: tên cột khớp tên field thì tự vào.

```yaml
mybatis:
  configuration:
    map-underscore-to-camel-case: true   # user_name → userName
```

Không bật cờ này và không đặt alias thì field nhận `null` mà **không báo lỗi**.

## 2. Map danh sách con từ JOIN thế nào?

```xml
<resultMap id="UserWithOrders" type="User">
  <id property="id" column="user_id"/>          <!-- khoá để gộp dòng -->
  <collection property="orders" ofType="Order">
    <id property="id" column="order_id"/>
  </collection>
</resultMap>
```

JOIN trả nhiều dòng cho một user; `<id>` giúp MyBatis gộp thành một `User` có `List<Order>`. Quan hệ nhiều-một thì dùng `<association>`. Có mapping lồng thì cột khác không tự map: khai `<result>` hoặc đặt `autoMapping="true"`.

## 3. Hay sai ở đâu?

- Thiếu `<id>`: MyBatis phải so mọi cột, chậm và dễ gộp sai.
- Hai bảng trùng tên cột (`id`, `name`): phải đặt alias, nếu không cả hai object đều nhận giá trị của bảng đầu (JDBC trả cột đầu tiên trùng tên).
- Sửa schema quên sửa mapping: không lỗi lúc biên dịch, cần test với DB thật.

## Câu hỏi nối tiếp

- **Map vào Java `record` được không?** Được, qua `<constructor>` trong `resultMap`.
- **JOIN có collection kèm `LIMIT` thì sao?** `LIMIT` đếm theo dòng JOIN; phân trang id cha trước.
- **Bẫy:** "Field `null` là do DB không có dữ liệu." Rất hay là do tên cột không khớp field.
