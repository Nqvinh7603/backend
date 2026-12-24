---
title: "Spring Data MongoDB lưu BigDecimal, vì sao $sum ra 0? Lưu tiền thế nào cho đúng?"
level: mid
access: pro
order: 840
subtopic: mongodb
tags: [mongodb, nosql, bigdecimal, spring-data]
posts: [chon-database-sql-nosql-newsql]
related: [sql-data-types-money-int-varchar, double-entry-ledger-design, mongodb-missing-fields-schema-validation]
quiz:
  question: "Field `amount` của mọi document đều là String. `$group` với `$sum` trên `amount` trả về gì?"
  options:
    - "Báo lỗi, vì không cộng được String"
    - "Tổng đúng, vì MongoDB tự đổi String thành số"
    - "0, vì `$sum` bỏ qua giá trị không phải số"
    - "`null`, vì không có giá trị hợp lệ"
  answer: 2
  why: "`$sum` chỉ cộng giá trị là số và bỏ qua phần còn lại. Mọi `amount` đều là String nên không có gì để cộng: tổng là 0 và không có lỗi nào."
  wrong:
    - "Không có lỗi nào được báo. Vì vậy bug này khó thấy."
    - "`$sum` không tự đổi kiểu. Muốn cộng được thì phải lưu bằng kiểu số."
    - "Kết quả là 0, không phải `null`."
---

## Trả lời ngắn

Spring Data MongoDB 4.x mặc định lưu `BigDecimal` thành **String**. `$sum` bỏ qua giá trị không phải số, nên tổng ra 0. Lưu tiền bằng **Decimal128**, hoặc số nguyên theo đơn vị nhỏ nhất.

| Kiểu lưu | `$sum` | Ghi chú |
|---|---|---|
| String `"19.99"` | Bị bỏ qua | Mặc định của 4.x |
| Decimal128 | Cộng đúng | Số thập phân |
| Long | Cộng đúng | `1999` cent |

**3 ý phải nói:**

1. `BigDecimal` thành String ở 4.x.
2. `$sum` bỏ qua giá trị không phải số.
3. Dùng Decimal128 hoặc long.

## 1. Vì sao tổng ra 0?

```js
db.payments.findOne()
// { _id: 1, userId: 7, amount: "19.99" }

db.payments.aggregate([
  { $group: { _id: "$userId", total: { $sum: "$amount" } } }
])
// { _id: 7, total: 0 }
```

`amount` nào cũng là String, `$sum` không có số nào để cộng. Không có lỗi nào được báo, nên bug dễ lọt tới báo cáo doanh thu.

## 2. Sửa trong Java thế nào?

```java
@Document("payments")
class Payment {
  @Field(targetType = FieldType.DECIMAL128)
  BigDecimal amount;
}
```

Từ 4.5 có thể cấu hình cách lưu `BigDecimal` cho cả app. Mặc định khác nhau giữa các phiên bản, nên kiểm tra phiên bản bạn dùng.

Cách khác: lưu `long` theo đơn vị nhỏ nhất, giống cột `BIGINT` bên SQL.

## 3. Dữ liệu cũ thì sao?

Đổi annotation chỉ có tác dụng với document ghi sau đó. Document cũ vẫn là String, phải viết migration đổi kiểu.

Trong lúc đó collection có cả hai kiểu, `$sum` chỉ cộng phần là số: tổng thiếu mà không có lỗi.

## Câu hỏi nối tiếp

- **Vì sao không dùng `double`?** Double là số nhị phân, không biểu diễn đúng 0,1. Cộng nhiều lần thì lệch.
- **Tìm document còn là String?** `{ amount: { $type: "string" } }`.
- **Chặn từ gốc?** Schema validation: `amount` phải có `bsonType: "decimal"`.
- **Bẫy:** "Java dùng `BigDecimal` là tiền đã an toàn." Kiểu trong Java và kiểu lưu trong DB là hai chuyện khác nhau.
