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

Shard key tốt rải đều lệnh ghi và có mặt trong query chạy nhiều nhất. Với `orders`, băm `customerId` thường được cả hai.

| Shard key | Insert | Query |
|---|---|---|
| `createdAt` (tăng dần) | Dồn vào một shard | Phải có `createdAt` |
| `_id` hashed | Rải đều | Theo khoảng: dễ hỏi mọi shard |
| `customerId` hashed | Rải đều | Đơn của một khách: có shard key |

**3 ý phải nói:**

1. Key tăng dần tạo hot shard.
2. Hashed rải đều, yếu với query theo khoảng.
3. Query thiếu shard key hỏi mọi shard.

## 1. Shard key tăng dần tạo hot shard

Cụm bốn shard dùng key `{ createdAt: 1 }`, mỗi shard giữ một khoảng thời gian. Đơn vừa tạo có giờ lớn nhất, nên luôn rơi vào shard giữ khoảng cuối. Thêm shard cũng không giúp. ObjectId và bộ đếm tăng dần bị y hệt.

## 2. Hashed shard key trên `customerId`

```js
sh.shardCollection("shop.orders", { customerId: "hashed" })
// Có shard key: không phải hỏi mọi shard
db.orders.find({ customerId: 42 })
// Không có shard key: hỏi mọi shard rồi gộp (scatter-gather)
db.orders.find({ status: "PENDING" })
```

Hai khách có id liền nhau được băm ra hai chỗ khác hẳn, nên insert rải đều. Query chạy nhiều nhất trên `orders` thường là "đơn của khách này", và nó có sẵn shard key.

Đổi lại, query theo khoảng của `customerId` dễ phải đi mọi shard. Mọi đơn của một khách cũng nằm cùng shard, nên khách mua quá nhiều vẫn làm shard đó nặng hơn.

## 3. Giới hạn unique index khi sharding

Hashed index không thể unique. Trên collection chia theo range, unique index phải bắt đầu bằng shard key, trừ `_id`. Với key ở trên, bạn không đặt được unique index chỉ gồm mã đơn. Chốt các ràng buộc này trước khi chọn shard key.

## Câu hỏi nối tiếp

- **Chọn sai rồi sửa được không?** Từ 5.0 có `reshardCollection` để đổi shard key. `refineCollectionShardKey` thêm field vào cuối key đang có.
- **Trang admin lọc theo `status` thì sao?** Query đó đi mọi shard. Ít chạy thì chấp nhận; chạy nhiều thì đưa sang hệ thống tìm kiếm hoặc bảng tổng hợp riêng.
- **Bẫy:** Chọn `_id` hashed cho chắc. Insert đều thật, nhưng query theo `customerId` lần nào cũng hỏi mọi shard.
