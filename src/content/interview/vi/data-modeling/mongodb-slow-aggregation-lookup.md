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

Chạy `explain("executionStats")` trước. Thường gặp ba lỗi: `$match` nằm sau nên **quét cả collection**, `$lookup` nối vào field **không có index**, và một stage dùng quá **100 MB** bộ nhớ.

| Dấu hiệu | Sửa |
|---|---|
| `COLLSCAN`, đọc nhiều trả ít | `$match` lên đầu, thêm index |
| `$lookup` chậm | Index trên `foreignField` |
| Stage vượt 100 MB | Lọc sớm, cho ghi tạm ra đĩa |

**3 ý phải nói:**

1. `$match` lên đầu để dùng index.
2. Index cho `foreignField`.
3. 100 MB tính theo từng stage.

## 1. Đọc explain thế nào?

```js
db.orders.explain("executionStats").aggregate([
  { $match: { createdAt: { $gte: ISODate("2026-12-01") } } },
  { $lookup: { from: "payments", localField: "_id",
               foreignField: "orderId", as: "payment" } },
  { $unwind: "$payment" },
  { $group: { _id: "$payment.method", total: { $sum: "$total" } } }
])
```

So ba số: `totalKeysExamined`, `totalDocsExamined`, `nReturned`. Đọc 2 triệu document để trả 500 là thiếu index. `COLLSCAN` là quét cả collection, `IXSCAN` là đi theo index.

## 2. Sửa `$lookup` thế nào?

Tạo index trên field được nối: `db.payments.createIndex({ orderId: 1 })`. Và lọc bằng `$match` trước, để ít document đi vào `$lookup` hơn.

## 3. Giới hạn 100 MB nghĩa là gì?

Mỗi stage được dùng 100 MB bộ nhớ. Vượt thì stage ghi tạm ra đĩa, hoặc báo lỗi nếu không được phép. Từ 6.0, tham số server `allowDiskUseByDefault` quyết định mặc định. Bật riêng cho một câu bằng `{ allowDiskUse: true }`.

`$push` gom vào array thì không ghi ra đĩa được. Một document tối đa 16 MiB, nên đừng gom cả nghìn dòng vào một array.

## Câu hỏi nối tiếp

- **Báo cáo mở liên tục thì sao?** Tính sẵn theo lịch vào một collection tổng hợp. Trang báo cáo chỉ đọc collection đó.
- **Có nên nhúng thay cho `$lookup`?** Dữ liệu luôn đọc cùng nhau thì nhúng vào document, khỏi phải nối.
- **Bẫy:** "Bật `allowDiskUse` là xong." Hết lỗi nhưng vẫn chậm: số document phải đọc không đổi. Lọc sớm và thêm index mới là sửa gốc.
