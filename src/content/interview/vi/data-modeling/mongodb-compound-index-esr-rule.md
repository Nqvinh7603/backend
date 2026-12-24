---
title: "MongoDB: query có lọc bằng, sort và lọc khoảng thì xếp field trong compound index thế nào?"
level: mid
access: pro
order: 850
subtopic: mongodb
tags: [mongodb, nosql, index, explain]
posts: [chon-database-sql-nosql-newsql]
related: [composite-index-leftmost-prefix, explain-vs-explain-analyze, how-to-choose-indexes]
quiz:
  question: "Query lọc `status` bằng một giá trị, lọc `total` theo khoảng, sort theo `createdAt`. Compound index nào đúng quy tắc ESR?"
  options:
    - "`{ total: 1, status: 1, createdAt: -1 }`"
    - "`{ createdAt: -1, total: 1, status: 1 }`"
    - "`{ status: 1, total: 1, createdAt: -1 }`"
    - "`{ status: 1, createdAt: -1, total: 1 }`"
  answer: 3
  why: "ESR: field so sánh bằng (`status`) trước, field sort (`createdAt`) kế tiếp, field lọc khoảng (`total`) cuối. Kết quả ra đúng thứ tự, không cần sort trong bộ nhớ."
  wrong:
    - "Field lọc khoảng đứng đầu, trước cả field so sánh bằng và field sort."
    - "Field sort đứng trước field so sánh bằng: sai thứ tự ESR."
    - "Range đứng trước sort, nên MongoDB có thể phải sort trong bộ nhớ."
---

## Trả lời ngắn

Xếp theo **ESR**: field so sánh bằng (Equality) trước, rồi field sort (Sort), cuối cùng là field lọc khoảng (Range). Đặt range trước sort thì MongoDB có thể phải sort trong bộ nhớ.

| Thứ tự | Loại | Ví dụ |
|---|---|---|
| 1 | Equality | `status: "PAID"` |
| 2 | Sort | `createdAt: -1` |
| 3 | Range | `total: { $gte: 500000 }` |

**3 ý phải nói:**

1. Equality, Sort, Range.
2. Range trước sort: dễ sort trong bộ nhớ.
3. Kiểm bằng `explain("executionStats")`.

## 1. Áp vào một query thật thế nào?

```js
db.orders.find({ status: "PAID", total: { $gte: 500000 } })
         .sort({ createdAt: -1 })

db.orders.createIndex({ status: 1, createdAt: -1, total: 1 })
```

Trong index, các đơn `PAID` nằm liền nhau và đã xếp sẵn theo `createdAt`. MongoDB đọc theo thứ tự đó, không phải sort lại.

## 2. Đặt range trước sort thì sao?

Với `{ status: 1, total: 1, createdAt: -1 }`, các đơn khớp nằm theo thứ tự `total`, không theo `createdAt`. MongoDB phải gom kết quả rồi sort trong bộ nhớ.

Chỉ đặt range trước sort khi range lọc rất mạnh.

## 3. Đọc explain thế nào?

```js
db.orders.find(filter).sort({ createdAt: -1 }).explain("executionStats")
```

- `COLLSCAN`: quét cả collection. `IXSCAN`: đi qua index.
- Có stage `SORT`: đang sort trong bộ nhớ.
- `totalKeysExamined` và `totalDocsExamined` gần `nReturned` là tốt.

## Câu hỏi nối tiếp

- **`$in` là equality hay range?** Đi cùng sort: danh sách ngắn thì như equality, từ khoảng 200 phần tử thì như range. Ngưỡng có thể đổi theo phiên bản.
- **Aggregation có dùng index không?** `$match` đứng đầu pipeline thì dùng được.
- **Đặt `@Indexed` rồi sao vẫn `COLLSCAN`?** Từ Spring Data MongoDB 3.0, tạo index từ annotation tắt mặc định. Bật `spring.data.mongodb.auto-index-creation` hoặc tự tạo index.
- **Bẫy:** "Field lọc mạnh nhất đứng đầu." ESR xếp theo loại điều kiện, không theo độ lọc.
