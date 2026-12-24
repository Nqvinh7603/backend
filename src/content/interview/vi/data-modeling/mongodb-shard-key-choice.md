---
title: "Chọn shard key nào cho collection orders: key tăng dần, hashed key, query không có key thì sao?"
level: senior
access: pro
order: 890
subtopic: mongodb
tags: [mongodb, nosql, sharding, scalability]
posts: [chon-database-sql-nosql-newsql]
related: [shard-key-selection-cross-shard-queries, db-sharding-consistent-hashing-resharding, partition-vs-sharding]
quiz:
  question: "`orders` dùng shard key `{ createdAt: 1 }`. Cụm có 4 shard nhưng một shard luôn gánh hết lệnh insert. Vì sao?"
  options:
    - "Query không có shard key nên bị gửi tới mọi shard"
    - "Hashed index không thể unique nên insert bị chậm"
    - "Key tăng dần nên mọi insert rơi vào cùng một shard"
    - "Cụm 4 shard là quá ít để rải lệnh ghi"
  answer: 2
  why: "`createdAt` luôn lớn hơn giá trị trước, nên mọi insert mới đi về cùng một shard. Hashed key rải được lệnh insert."
  wrong:
    - "Đó là chuyện của lệnh đọc (scatter-gather), không giải thích vì sao insert dồn một chỗ."
    - "Key này không phải hashed, và unique không liên quan tới việc insert dồn một chỗ."
    - "Thêm shard không giúp: key tăng dần vẫn đưa mọi insert về một shard."
---

## Trả lời ngắn

Shard key tốt **rải đều lệnh ghi** và **có mặt trong query chạy nhiều nhất**. Key tăng dần và hashed key mỗi loại hỏng một vế.

| Shard key | Insert | Query |
|---|---|---|
| `createdAt` (tăng dần) | Dồn vào một shard | Phải có `createdAt` |
| `_id` hashed | Rải đều | Theo khoảng: dễ hỏi mọi shard |
| `customerId` hashed | Rải đều | Đơn của một khách: có shard key |

**3 ý phải nói:**

1. Key tăng dần tạo hot shard.
2. Hashed rải đều, yếu với query theo khoảng.
3. Query thiếu shard key hỏi mọi shard.

## 1. Vì sao key tăng dần tạo hot shard?

Timestamp, ObjectId hay bộ đếm luôn lớn hơn giá trị trước. Mọi insert đi về một shard. Thêm shard không giúp gì cho lệnh ghi.

## 2. Hashed key được gì, mất gì?

```js
sh.shardCollection("shop.orders", { customerId: "hashed" })
// Có shard key: không phải hỏi mọi shard
db.orders.find({ customerId: 42 })
// Không có shard key: hỏi mọi shard rồi gộp (scatter-gather)
db.orders.find({ status: "PENDING" })
```

Insert được rải đều. Đổi lại, query theo khoảng trên chính key đó dễ phải đi mọi shard. Nên chọn key theo query chạy nhiều nhất: với `orders` thường là "đơn của khách này".

## 3. Unique index bị ràng buộc gì?

Trên collection chia theo range, unique index phải bắt đầu bằng shard key (hoặc là `_id`). Hashed index thì không thể unique. Vì vậy cần chốt các ràng buộc unique, ví dụ mã đơn, trước khi chọn shard key.

## Câu hỏi nối tiếp

- **Chọn sai rồi sửa được không?** Từ 5.0 có `reshardCollection` để đổi shard key. `refineCollectionShardKey` thêm field vào cuối key đang có.
- **Trang admin lọc theo `status` thì sao?** Query đó đi mọi shard. Chấp nhận nếu ít chạy; chạy nhiều thì đưa sang hệ thống tìm kiếm hoặc bảng tổng hợp riêng.
- **Bẫy:** "Hashed `_id` là an toàn nhất." Insert đều thật, nhưng query theo `customerId` không có shard key nên thành scatter-gather.
