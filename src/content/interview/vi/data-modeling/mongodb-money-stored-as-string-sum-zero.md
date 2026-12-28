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

Spring Data MongoDB 4.x mặc định lưu `BigDecimal` thành String. `$sum` bỏ qua giá trị không phải số, nên tổng ra 0. Lưu tiền bằng Decimal128, hoặc số nguyên theo đơn vị nhỏ nhất.

| Kiểu lưu | `$sum` | Ghi chú |
|---|---|---|
| String `"19.99"` | Bị bỏ qua | Mặc định của 4.x |
| Decimal128 | Cộng đúng | Số thập phân |
| Long | Cộng đúng | `1999` cent |

**3 ý phải nói:**

1. `BigDecimal` thành String ở 4.x.
2. `$sum` bỏ qua giá trị không phải số.
3. Dùng Decimal128 hoặc long.

## 1. `$sum` ra 0 vì `amount` là String

Giao dịch 19,99 có thật trong `payments`, vậy mà báo cáo doanh thu của user 7 ra 0. Mở thẳng document trong DB sẽ thấy cặp ngoặc kép quanh số tiền:

```js
db.payments.findOne()
// { _id: 1, userId: 7, amount: "19.99" }

db.payments.aggregate([
  { $group: { _id: "$userId", total: { $sum: "$amount" } } }
])
// { _id: 7, total: 0 }
```

`amount` là String nên `$sum` lẳng lặng bỏ qua. Không có lỗi nào được báo, nên con số 0 đi thẳng vào báo cáo.

## 2. Lưu `BigDecimal` bằng Decimal128

```java
@Document("payments")
class Payment {
  @Field(targetType = FieldType.DECIMAL128)
  BigDecimal amount;
}
```

Từ 4.5 còn đặt được một lần cho cả app qua `BigDecimalRepresentation`. Sang 5.x, Spring Data không chọn mặc định giúp nữa, bạn phải tự khai; chọn `DECIMAL128`.

Cách khác là lưu `long` theo đơn vị nhỏ nhất, 19,99 đô thành `1999`. Cộng không lệch, đổi lại chỗ nào hiển thị cũng phải nhớ chia.

## 3. Chuyển document cũ từ String sang Decimal128

Annotation chỉ tác động tới lần ghi sau đó, nên phải chạy migration đổi kiểu cho dữ liệu cũ. Trước khi migration xong, collection có cả hai kiểu và `$sum` chỉ cộng phần là số. Tổng lúc này thiếu nhưng khác 0, còn khó nhận ra hơn.

## Câu hỏi nối tiếp

- **Vì sao không dùng `double`?** Double là số nhị phân, không biểu diễn đúng 0,1. Trong Java, `0.1 + 0.2` ra `0.30000000000000004`.
- **Tìm document còn là String?** `{ amount: { $type: "string" } }`.
- **Chặn từ gốc?** Schema validation: `amount` phải có `bsonType: "decimal"`.
- **Bẫy:** Thấy field Java là `BigDecimal` rồi yên tâm về tiền. Kiểu nằm trong DB do mapping quyết định, phải mở document ra xem.
