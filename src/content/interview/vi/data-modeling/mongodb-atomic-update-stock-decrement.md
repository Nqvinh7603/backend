---
title: "MongoDB: hai request cùng mua món cuối cùng thì chống bán lố thế nào?"
level: mid
access: pro
order: 830
subtopic: mongodb
tags: [mongodb, nosql, concurrency, atomic-update]
posts: [chon-database-sql-nosql-newsql]
related: [optimistic-locking-version-column, atomic-counters-and-aggregated-metrics, homestay-booking-prevent-double-booking]
quiz:
  question: "`stock = 1`. Hai request cùng chạy `updateOne({ _id: 55, stock: { $gte: 1 } }, { $inc: { stock: -1 } })`. Kết quả?"
  options:
    - "Một request có `modifiedCount = 1`, request kia là 0; `stock` còn 0"
    - "Cả hai có `modifiedCount = 1`; `stock` thành -1"
    - "Cả hai báo lỗi vì tranh nhau một document"
    - "Một request thành công, request kia tự chờ tới khi có hàng"
  answer: 0
  why: "Ghi một document là atomic và điều kiện nằm ngay trong filter. Request đến sau thấy `stock = 0`, filter không khớp nên không sửa gì."
  wrong:
    - "Chuyện đó chỉ xảy ra khi đọc `stock` rồi mới ghi bằng hai lệnh riêng."
    - "Không có lỗi nào. Request thua chỉ nhận `modifiedCount = 0`."
    - "Không có chờ. App đọc `modifiedCount` rồi tự báo hết hàng."
---

## Trả lời ngắn

Đọc `stock` rồi mới ghi là hai lệnh, request khác chen vào giữa được nên bán lố. Gộp thành một lệnh update: filter đòi còn hàng, `$inc` trừ kho, rồi app xem có document nào bị sửa không.

| | Đọc rồi ghi | Một lệnh update |
|---|---|---|
| Số lệnh | 2 | 1 |
| Kiểm `stock` | Ở app | Trong filter |
| Hai request cùng lúc | Cả hai mua được | Một mua được |

**3 ý phải nói:**

1. Điều kiện nằm trong filter.
2. Ghi một document là atomic.
3. Kiểm `modifiedCount`.

## 1. Race condition khi đọc kho rồi mới trừ

Kho còn một bàn phím. Request A chạy `findOne`, thấy `stock = 1`. Chưa tới dòng trừ thì request B cũng `findOne` và cũng thấy 1. Cả hai qua được câu `if`, cả hai trừ, `stock` thành -1 và cửa hàng nợ một khách.

```js
const p = db.products.findOne({ _id: 55 })
if (p.stock >= 1) {
  db.products.updateOne({ _id: 55 }, { $inc: { stock: -1 } })
}
```

## 2. Kiểm tồn kho ngay trong filter của update

```java
UpdateResult r = mongoTemplate.updateFirst(
    query(where("_id").is(55).and("stock").gte(1)),
    new Update().inc("stock", -1), Product.class);
if (r.getModifiedCount() == 0) throw new OutOfStockException();
```

MongoDB kiểm điều kiện và trừ kho trong cùng một thao tác atomic trên document đó. B tới sau thì `stock` đã là 0, filter không khớp, `modifiedCount` bằng 0. MongoDB không ném lỗi gì, nên app phải tự đọc con số này để báo hết hàng.

## 3. Trừ kho và tạo đơn trong một transaction

Vừa trừ kho vừa tạo đơn thì có hai document phải cùng đổi, một lệnh update không đủ. Dùng multi-document transaction, với điều kiện MongoDB chạy replica set hoặc sharded cluster. Nó tốn hơn ghi một document.

`updateMany` không thay được: nó atomic theo từng document, giữa chừng lỗi thì phần đã sửa vẫn nằm đó.

## Câu hỏi nối tiếp

- **`@Version` có chống được không?** Có, đó là optimistic locking. Request thua nhận `OptimisticLockingFailureException` và app tự thử lại.
- **Mua 3 món một lúc?** Filter `stock: { $gte: 3 }`, update `$inc: { stock: -3 }`.
- **Bẫy:** `if (stock >= 1)` trong Java không chặn được bán lố, vì lúc nó chạy, con số nó cầm có thể đã cũ.
