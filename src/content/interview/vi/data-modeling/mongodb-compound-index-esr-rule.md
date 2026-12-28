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

Xếp theo ESR: field so sánh bằng (Equality), rồi field sort (Sort), cuối cùng là field lọc khoảng (Range). Đặt range trước sort thì MongoDB có thể phải sort trong bộ nhớ.

| Thứ tự | Loại | Ví dụ |
|---|---|---|
| 1 | Equality | `status: "PAID"` |
| 2 | Sort | `createdAt: -1` |
| 3 | Range | `total: { $gte: 500000 }` |

**3 ý phải nói:**

1. Equality, Sort, Range.
2. Range trước sort: dễ sort trong bộ nhớ.
3. Kiểm bằng `explain("executionStats")`.

## 1. Tạo compound index theo ESR

Trang quản lý cần các đơn `PAID` từ 500.000 đồng trở lên, xếp theo ngày tạo. Query và index đi cùng nó:

```js
db.orders.find({ status: "PAID", total: { $gte: 500000 } })
         .sort({ createdAt: -1 })

db.orders.createIndex({ status: 1, createdAt: -1, total: 1 })
```

Trong index này, các đơn `PAID` nằm liền một dải và đã xếp sẵn từ mới tới cũ. MongoDB đi dọc dải đó, bỏ qua đơn dưới 500.000 ngay trên index, khỏi sort.

## 2. Đặt range trước sort thì phải sort trong bộ nhớ

Đảo thành `{ status: 1, total: 1, createdAt: -1 }` thì dải `PAID` lại xếp theo số tiền. MongoDB nhảy thẳng tới mốc 500.000 được, nhưng ngày tạo thì lộn xộn, nên phải gom hết kết quả rồi sort trong bộ nhớ.

Cách này vẫn đáng dùng khi range lọc rất mạnh, chỉ còn vài chục đơn để sort.

## 3. Kiểm tra index bằng `explain`

```js
db.orders.find(filter).sort({ createdAt: -1 }).explain("executionStats")
```

Thấy stage `SORT` là đang sort trong bộ nhớ. `COLLSCAN` là quét cả collection, `IXSCAN` là đi qua index. Sau đó so `totalKeysExamined` và `totalDocsExamined` với `nReturned`: càng gần nhau càng ít đọc thừa.

## Câu hỏi nối tiếp

- **`$in` là equality hay range?** Khi đi cùng sort, danh sách ngắn được coi như equality, từ khoảng 200 phần tử thì như range. Ngưỡng có thể đổi theo phiên bản.
- **Aggregation có dùng index không?** Có, khi `$match` đứng đầu pipeline.
- **Đặt `@Indexed` rồi sao vẫn `COLLSCAN`?** Từ Spring Data MongoDB 3.0, tạo index từ annotation tắt mặc định. Bật `spring.data.mongodb.auto-index-creation` hoặc tự tạo index.
- **Bẫy:** Đưa field lọc mạnh nhất lên đầu theo thói quen. ESR xếp theo loại điều kiện, làm theo độ lọc thì dễ sinh ra stage `SORT`.
