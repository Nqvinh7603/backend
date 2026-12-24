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

Đọc `stock` rồi mới ghi là hai bước, hai request chen vào giữa nhau nên bán lố. Gộp thành **một lệnh update**: điều kiện nằm trong filter, `$inc` trừ kho, rồi kiểm số document đã sửa.

| | Đọc rồi ghi | Một lệnh update |
|---|---|---|
| Số lệnh | 2 | 1 |
| Kiểm `stock` | Ở app | Trong filter |
| Hai request cùng lúc | Cả hai mua được | Một mua được |

**3 ý phải nói:**

1. Điều kiện nằm trong filter.
2. Ghi một document là atomic.
3. Kiểm `modifiedCount`.

## 1. Đọc rồi ghi sai ở đâu?

A đọc `stock = 1`. B cũng đọc `stock = 1`. Cả hai thấy còn hàng, cả hai trừ. Bán hai món, kho có một.

```js
const p = db.products.findOne({ _id: 55 })
if (p.stock >= 1) {
  db.products.updateOne({ _id: 55 }, { $inc: { stock: -1 } })
}
```

## 2. Sửa thế nào?

```java
UpdateResult r = mongoTemplate.updateFirst(
    query(where("_id").is(55).and("stock").gte(1)),
    new Update().inc("stock", -1), Product.class);
if (r.getModifiedCount() == 0) throw new OutOfStockException();
```

MongoDB tìm và sửa document trong một thao tác atomic. Request đến sau thấy `stock = 0`, filter không khớp, không sửa gì.

## 3. Khi nào một lệnh update không đủ?

Khi phải sửa nhiều document, ví dụ trừ kho và tạo đơn. Dùng multi-document transaction: cần replica set hoặc sharded cluster, và tốn hơn ghi một document.

`updateMany` chỉ atomic theo từng document, không phải cả lô.

## Câu hỏi nối tiếp

- **`@Version` có chống được không?** Có, đó là optimistic locking: request thua nhận `OptimisticLockingFailureException` và app tự thử lại.
- **Mua 3 món một lúc?** Filter `stock: { $gte: 3 }`, update `$inc: { stock: -3 }`.
- **Bẫy:** "Thêm `if (stock >= 1)` trong Java là đủ." Phép kiểm ở app chạy trên số liệu đã cũ.
