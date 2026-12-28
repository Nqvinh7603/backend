---
title: "Đổi analyzer/mapping của index Elasticsearch đang chạy production và chọn số shard thế nào?"
level: senior
access: max
order: 940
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
  wrong:
    - "ES từ chối đổi analyzer của field đã có, và không bao giờ tự phân tích lại document cũ."
    - "Số primary shard cố định từ lúc tạo index, và nó chỉ chia dữ liệu, không liên quan tới analyzer."
    - "Ứng dụng đọc qua alias thì dựng index mới bên cạnh rồi đổi alias, không cần downtime."
---

## Trả lời ngắn

Analyzer và kiểu field không đổi tại chỗ được. Tạo index mới, reindex sang đó rồi chuyển alias trong một lệnh. Số primary shard cũng cố định từ lúc tạo index.

```mermaid
flowchart TD
  A["App đọc ghi<br/>qua alias"] --> V1["products_v1"]
  N["Tạo products_v2<br/>mapping mới"] --> R["_reindex v1 → v2"]
  R --> S["Đổi alias nguyên tử"]
  S --> V2["App dùng products_v2"]
```

**3 ý phải nói:**

1. App đọc ghi qua alias.
2. Index mới, reindex, đổi alias.
3. Mỗi shard khoảng 10–50 GB.

## 1. Đổi analyzer bằng reindex và alias

Field `name` đang dùng analyzer mặc định, giờ muốn gõ "ao khoac" cũng tìm ra "Áo khoác". Gửi analyzer mới lên bằng `PUT _mapping` thì Elasticsearch trả lỗi 400, vì các document cũ đã được tách từ theo kiểu cũ. Phải dựng index thứ hai:

1. Tạo `products_v2` với mapping mới, alias `products` vẫn trỏ vào v1.
2. Cho app ghi vào cả hai index, rồi chạy `_reindex` từ v1 hoặc nạp lại từ DB. Đặt `op_type: create` và `conflicts: proceed` để bản cũ không đè bản vừa ghi.
3. So số document và chạy thử một bộ từ khoá mẫu.
4. Chuyển alias:

```json
POST _aliases
{ "actions": [
  { "remove": { "index": "products_v1", "alias": "products" } },
  { "add":    { "index": "products_v2", "alias": "products" } } ] }
```

Hai thao tác chung một lệnh nên alias không lúc nào bị trống. Giữ v1 ít lâu phòng khi phải quay lại.

## 2. Chọn số primary shard cho 200 GB

Năm primary thì mỗi shard 40 GB, vừa tầm. Chia thành 200 shard thì mỗi truy vấn phải hỏi 200 chỗ, cluster cũng tốn bộ nhớ hơn. Dồn vào một shard thì lúc node chết, chép lại 200 GB rất lâu.

Index vài GB chỉ cần một primary. Đọc nhiều thì thêm replica.

Log thì ngày nào cũng dày thêm, không tính trước được, nên dùng rollover: index đầy khoảng 50 GB thì ghi sang index mới, index cũ xoá theo tuổi.

## Câu hỏi nối tiếp

- **Thêm field mới có phải reindex không?** Không, `PUT _mapping` thêm được. Đổi field đã có mới phải reindex.
- **Reindex lớn chạy chậm thì sao?** Tắt refresh và replica trên index mới, bật lại trước khi đổi alias.
- **Bẫy:** Thấy truy vấn chậm liền tăng primary shard. Index nhỏ mà chia nhiều thì thường còn chậm hơn.
