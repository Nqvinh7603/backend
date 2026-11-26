---
title: "Đổi analyzer/mapping của index Elasticsearch đang chạy production và chọn số shard thế nào?"
level: senior
access: pro
order: 1300
tags: [elasticsearch, reindex, alias, sharding]
posts: [elasticsearch-indexing-co-ban]
related: [sync-database-to-elasticsearch, elasticsearch-inverted-index-text-keyword]
---

## Trả lời ngắn

Không đổi analyzer hay kiểu field tại chỗ được: tạo index version mới với mapping mới, reindex, rồi đổi alias nguyên tử; ứng dụng luôn đọc ghi qua alias. Số primary shard cố định lúc tạo index, nên chọn theo dung lượng dự kiến: mỗi shard khoảng 10–50 GB và dưới ~200 triệu document; index nhỏ dùng 1 primary shard. Dữ liệu tăng theo thời gian dùng data stream/rollover; tải đọc tăng thì thêm replica, không thêm primary.

## Giải thích sâu

### Quy trình đổi mapping không downtime

1. Tạo `products_v2` với mapping mới; alias `products` vẫn trỏ `products_v1`.
2. Reindex: `_reindex` từ v1 (nhanh) hoặc nạp lại từ DB (sạch hơn nếu v1 thiếu field).
3. Trong lúc đó luồng đồng bộ ghi cả hai index, hoặc ghi lại các thay đổi kể từ thời điểm bắt đầu reindex (CDC từ offset đã ghi nhận).
4. Kiểm tra số lượng và chất lượng tìm kiếm (bộ truy vấn mẫu).
5. Đổi alias nguyên tử:

```json
POST _aliases
{ "actions": [
  { "remove": { "index": "products_v1", "alias": "products" } },
  { "add":    { "index": "products_v2", "alias": "products" } } ] }
```

6. Giữ v1 một thời gian để rollback, rồi xoá.

Thêm field mới (không đổi field cũ) thì không cần reindex: `PUT _mapping` rồi `_update_by_query` nếu cần điền dữ liệu.

### Số shard

- Quá nhiều shard nhỏ: mỗi truy vấn hỏi nhiều shard, tốn heap cho metadata, cluster state phình.
- Quá ít shard lớn: recovery/relocation chậm, không tận dụng được nhiều node.
- Đổi sau khi tạo: `_split` (nhân lên), `_shrink` (giảm), hoặc reindex.
- Log/event: index theo thời gian hoặc data stream + ILM rollover theo dung lượng (ví dụ 50 GB), xoá index cũ theo tuổi.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: tạo alias ngay ngày đầu, kể cả khi chưa có kế hoạch đổi mapping.
- Trong lúc reindex lớn: `refresh_interval: -1`, `number_of_replicas: 0` trên index mới, bật lại trước khi đổi alias.
- Replica tăng throughput đọc và độ sẵn sàng, nhưng nhân chi phí ghi và dung lượng.
- **Hiểu lầm thường gặp:** thêm primary shard làm truy vấn nhanh hơn — thường ngược lại với index nhỏ.
