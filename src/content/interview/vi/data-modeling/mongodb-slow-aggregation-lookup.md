---
title: "Pipeline báo cáo có $lookup và $group chậm dần rồi lỗi bộ nhớ: xem ở đâu, sửa gì?"
level: mid
access: pro
order: 860
subtopic: mongodb
tags: [mongodb, nosql, aggregation, performance]
posts: [chon-database-sql-nosql-newsql]
related: [mongodb-compound-index-esr-rule, mongodb-embed-vs-reference, when-to-denormalize-sql-schema]
quiz:
  question: "Pipeline báo cáo: `$lookup` sang `payments` theo `orderId`, rồi `$match` theo ngày, rồi `$group`. Dữ liệu lớn dần thì chậm. Sửa gì trước?"
  options:
    - "Bật `allowDiskUse` để mọi stage được ghi tạm ra đĩa"
    - "Đưa `$match` lên đầu và tạo index trên `payments.orderId`"
    - "Đổi `$group` sang `$push` để gom hết vào một array"
    - "Tăng RAM, vì cả pipeline chỉ được dùng 100 MB"
  answer: 1
  why: "`$match` ở đầu pipeline dùng được index nên ít document đi tiếp. `$lookup` không có index trên `foreignField` thì dễ chậm."
  wrong:
    - "Hết lỗi bộ nhớ nhưng vẫn đọc ngần ấy document. Ghi ra đĩa còn chậm hơn."
    - "`$push` không tràn ra đĩa được, và một document tối đa 16 MiB."
    - "100 MB tính theo từng stage, không phải cả pipeline. Thêm RAM không làm bớt số document phải đọc."
---

## Trả lời ngắn

Chạy `explain("executionStats")` trước. Thường gặp ba lỗi: `$match` nằm sau nên quét cả collection, `$lookup` nối vào field không có index, và một stage dùng quá 100 MB bộ nhớ.

| Dấu hiệu | Sửa |
|---|---|
| `COLLSCAN`, đọc nhiều trả ít | `$match` lên đầu, thêm index |
| `$lookup` chậm | Index trên `foreignField` |
| Stage vượt 100 MB | Lọc sớm, cho ghi tạm ra đĩa |

**3 ý phải nói:**

1. `$match` lên đầu để dùng index.
2. Index cho `foreignField`.
3. 100 MB tính theo từng stage.

## 1. Đưa `$match` lên đầu và index `createdAt`

Đây là báo cáo doanh thu theo cách thanh toán từ đầu tháng 12, chạy kèm explain:

```js
db.orders.explain("executionStats").aggregate([
  { $match: { createdAt: { $gte: ISODate("2026-12-01") } } },
  { $lookup: { from: "payments", localField: "_id",
               foreignField: "orderId", as: "payment" } },
  { $unwind: "$payment" },
  { $group: { _id: "$payment.method", total: { $sum: "$total" } } }
])
```

Xem phần đọc `orders` trước. Nếu `totalDocsExamined` là 2 triệu mà `nReturned` là 500, kèm chữ `COLLSCAN`, thì `createdAt` đang thiếu index. Có index rồi sẽ thấy `IXSCAN`, và hai con số gần nhau.

`$match` phải đứng đầu như trên. Để nó sau `$lookup` thì có thể mọi đơn đều bị đem đi nối rồi mới lọc.

## 2. Tạo index trên `foreignField` cho `$lookup`

Còn 500 đơn đi tiếp thì `$lookup` tìm theo `orderId` 500 lần. Không có index trên field này, mỗi lần tìm có thể phải quét cả `payments`:

```js
db.payments.createIndex({ orderId: 1 })
```

## 3. Giới hạn 100 MB bộ nhớ mỗi stage

Giới hạn này tính riêng cho từng stage. Vượt thì stage ghi tạm ra đĩa, hoặc báo lỗi nếu không được phép. Từ 6.0, tham số server `allowDiskUseByDefault` quyết định mặc định; muốn bật riêng một câu thì truyền `{ allowDiskUse: true }`.

Riêng `$push` gom vào array thì không ghi ra đĩa được, và document kết quả tối đa 16 MiB. Đừng gom cả nghìn dòng vào một array.

## Câu hỏi nối tiếp

- **Báo cáo mở liên tục thì sao?** Tính sẵn theo lịch vào một collection tổng hợp rồi đọc từ đó.
- **Có nên nhúng thay cho `$lookup`?** Dữ liệu luôn đọc cùng nhau thì nên, khỏi phải nối.
- **Bẫy:** `allowDiskUse` chỉ làm hết lỗi bộ nhớ. Báo cáo vẫn đọc ngần ấy document nên vẫn chậm.
