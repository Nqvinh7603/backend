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

**Không đổi analyzer hay kiểu field tại chỗ được**: tạo index mới, reindex, rồi **đổi alias một lần**. **Số primary shard cố định** lúc tạo index; mỗi shard nên khoảng **10–50 GB**.

```mermaid
flowchart TD
  A["App đọc ghi<br/>qua alias"] --> V1["products_v1"]
  N["Tạo products_v2<br/>mapping mới"] --> R["_reindex v1 → v2"]
  R --> S["Đổi alias nguyên tử"]
  S --> V2["App dùng products_v2"]
```

**3 ý phải nói:**

1. App luôn dùng alias.
2. Index mới, reindex, đổi alias.
3. Mỗi shard 10–50 GB.

## 1. Đổi mapping không downtime thế nào?

Giống chuyển cửa hàng sang mặt bằng mới: dọn hàng sang chỗ mới xong mới đổi biển chỉ đường, khách không thấy cửa đóng.
1. Tạo `products_v2` với mapping mới; alias `products` vẫn trỏ v1.
2. `_reindex` từ v1, hoặc nạp lại từ DB; trong lúc đó ghi vào cả hai.
3. Kiểm số lượng và chất lượng tìm kiếm bằng bộ truy vấn mẫu.
4. Đổi alias trong một lệnh:

```json
POST _aliases
{ "actions": [
  { "remove": { "index": "products_v1", "alias": "products" } },
  { "add":    { "index": "products_v2", "alias": "products" } } ] }
```

Giữ v1 một thời gian để quay lại nếu lỗi.

## 2. Chọn số shard thế nào?

- **Quá nhiều shard nhỏ**: mỗi truy vấn hỏi nhiều shard, tốn bộ nhớ cluster.
- **Quá ít shard lớn**: khôi phục, di chuyển chậm.
- Index nhỏ: 1 primary. Đọc nhiều thì thêm **replica**, không thêm primary.

## 3. Dữ liệu tăng theo thời gian thì sao?

Log và sự kiện dùng **rollover**: đầy khoảng 50 GB thì sang index mới, index cũ xoá theo tuổi.

## Câu hỏi nối tiếp

- **Thêm field mới có phải reindex không?** Không, `PUT _mapping` thêm được; chỉ **đổi** field cũ mới phải reindex.
- **Tăng tốc reindex lớn?** Trên index mới tắt refresh và replica, bật lại trước khi đổi alias.
- **Bẫy:** "Thêm primary shard làm truy vấn nhanh hơn." Với index nhỏ thường ngược lại.
