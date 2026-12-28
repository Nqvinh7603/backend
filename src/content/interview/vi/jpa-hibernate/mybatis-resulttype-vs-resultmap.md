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

`resultType` tự map cột vào field theo tên, hợp với kết quả phẳng. `resultMap` là mapping khai tay, dùng khi tên lệch hoặc cần dựng danh sách con từ JOIN.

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

## 1. Tên cột khác tên field thì `resultType` trả null

Cột tên `user_name`, field tên `userName`. `resultType` so tên, thấy không khớp thì bỏ qua, field ở lại `null` và không có lỗi hay cảnh báo nào. Một cờ cấu hình sửa được cho cả app:

```yaml
mybatis:
  configuration:
    map-underscore-to-camel-case: true   # user_name → userName
```

Tên khác hẳn nhau thì đặt alias trong câu SQL. Kết quả phẳng mà đã khớp tên thì cứ dùng `resultType`, khỏi viết thêm XML.

## 2. Gộp dòng JOIN bằng `<id>` và `<collection>`

User có ba đơn thì câu JOIN trả ba dòng, dòng nào cũng lặp lại user đó. `resultType` sẽ cho ba object rời. Muốn gộp lại thì khai:

```xml
<resultMap id="UserWithOrders" type="User">
  <id property="id" column="user_id"/>          <!-- khoá để gộp dòng -->
  <collection property="orders" ofType="Order">
    <id property="id" column="order_id"/>
  </collection>
</resultMap>
```

Các dòng cùng `user_id` được gộp vào một `User`, mỗi `order_id` thêm một phần tử vào `orders`. Chiều ngược lại, một đơn thuộc một user, thì dùng `<association>`.

Khi có mapping lồng nhau, MyBatis thôi tự map các cột còn lại. Khai từng `<result>`, hoặc đặt `autoMapping="true"`.

## 3. Đặt alias khi hai bảng cùng có cột `id`

JDBC gặp hai cột trùng tên thì trả cột đầu tiên, nên `Order` nhận luôn id của `User`. Đặt alias `user_id`, `order_id` như trên là hết. Cũng đừng bỏ thẻ `<id>`: thiếu nó MyBatis phải so mọi cột đã map, vừa chậm vừa dễ gộp nhầm.

## Câu hỏi nối tiếp

- **Map vào Java `record` được không?** Được, qua `<constructor>` trong `resultMap`.
- **JOIN có collection kèm `LIMIT` thì sao?** `LIMIT` đếm theo dòng JOIN; phân trang id cha trước.
- **Bẫy:** Đổi tên cột trong DB mà quên mapping thì code vẫn biên dịch, app vẫn chạy, chỉ có field thành `null`. Cần test chạy với DB thật.
