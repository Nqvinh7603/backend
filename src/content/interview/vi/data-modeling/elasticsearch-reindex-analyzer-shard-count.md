---
title: "Đổi analyzer/mapping của index Elasticsearch đang chạy production và chọn số shard thế nào?"
level: senior
access: pro
order: 840
subtopic: elasticsearch
tags: [elasticsearch, reindex, alias, sharding]
posts: [elasticsearch-indexing-co-ban]
related: [sync-database-to-elasticsearch, elasticsearch-inverted-index-text-keyword]
quiz:
  question: "Cần đổi analyzer của field `name` trên index Elasticsearch production đang chạy. Làm thế nào?"
  options:
    - "Gọi API cập nhật mapping, ES tự phân tích lại dữ liệu cũ"
    - "Tạo index mới với mapping mới, reindex, rồi đổi alias nguyên tử"
    - "Tăng số primary shard để analyzer mới được áp dụng"
    - "Xoá index rồi tạo lại cùng tên; chấp nhận downtime là cách duy nhất"
  answer: 1
  why: "Analyzer và kiểu field không đổi tại chỗ được vì dữ liệu cũ đã được index theo cách cũ. Ứng dụng đọc qua alias nên chuyển sang index mới không cần downtime."
---

## Trả lời ngắn

**Không đổi analyzer hay kiểu field tại chỗ được**: tạo index mới, reindex, rồi **đổi alias nguyên tử**. **Số primary shard cố định** lúc tạo: mỗi shard khoảng **10–50 GB**.

```mermaid
flowchart TD
  A["App đọc ghi<br/>qua alias"] --> V1["products_v1"]
  N["Tạo products_v2<br/>mapping mới"] --> R["_reindex v1 → v2"]
  R --> S["Đổi alias nguyên tử"]
  S --> V2["App dùng products_v2"]
```

**3 ý phải nói:**

1. Đổi mapping: **index mới, reindex, đổi alias nguyên tử**; ứng dụng luôn dùng **alias** từ ngày đầu.
2. **Primary shard cố định** lúc tạo index: khoảng **10–50 GB** mỗi shard, dưới khoảng 200 triệu document; index nhỏ dùng 1 primary.
3. Dữ liệu theo thời gian: **rollover**; đọc nhiều: thêm **replica**.

## 1. Đổi mapping không downtime thế nào?

1. Tạo `products_v2` với mapping mới; alias `products` vẫn trỏ `products_v1`.
2. **Reindex**: `_reindex` từ v1 (nhanh) hoặc nạp lại từ DB (sạch hơn nếu v1 thiếu field).
3. Trong lúc đó **ghi cả hai index**, hoặc ghi lại thay đổi từ thời điểm bắt đầu (CDC từ offset đã ghi nhận).
4. **Kiểm số lượng và chất lượng** tìm kiếm bằng bộ truy vấn mẫu.
5. **Đổi alias nguyên tử**:

```json
POST _aliases
{ "actions": [
  { "remove": { "index": "products_v1", "alias": "products" } },
  { "add":    { "index": "products_v2", "alias": "products" } } ] }
```

6. Giữ v1 một thời gian để rollback, rồi xoá.

## 2. Thêm field mới có phải reindex không?

**Không.** `PUT _mapping` thêm field, rồi `_update_by_query` nếu cần điền dữ liệu cũ. Chỉ **đổi** field có sẵn mới phải reindex.

## 3. Chọn số shard thế nào?

| Vấn đề | Hậu quả |
|---|---|
| Quá nhiều shard nhỏ | Mỗi truy vấn hỏi nhiều shard, tốn heap cho metadata, cluster state phình |
| Quá ít shard lớn | Recovery/relocation chậm, không tận dụng được nhiều node |

Đổi sau khi tạo: `_split` (nhân lên), `_shrink` (giảm), hoặc reindex.

## 4. Dữ liệu tăng theo thời gian thì sao?

- **Log/event**: data stream + ILM **rollover** theo dung lượng (ví dụ 50 GB), xoá index cũ theo tuổi.
- **Tải đọc tăng**: thêm **replica**, không thêm primary. Replica tăng throughput đọc và độ sẵn sàng, nhưng nhân chi phí ghi và dung lượng.

## Câu hỏi nối tiếp

- **Tăng tốc reindex lớn thế nào?** Trên index mới đặt `refresh_interval: -1`, `number_of_replicas: 0`, bật lại trước khi đổi alias.
- **Đồng bộ trong lúc reindex?** Ghi kép, hoặc phát lại CDC từ offset lúc bắt đầu.
- **Bẫy:** "Thêm primary shard làm truy vấn nhanh hơn." Với index nhỏ thường ngược lại.
