---
title: "Trong Elasticsearch, must khác filter thế nào, khi nào dùng nested, và vì sao ghi xong chưa tìm thấy ngay?"
level: mid
access: pro
order: 1180
tags: [elasticsearch, query, mapping]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-inverted-index-text-keyword, sync-database-to-elasticsearch]
---

## Trả lời ngắn

Trong `bool`, cả `must` và `filter` đều bắt buộc khớp, nhưng chỉ `must` góp vào điểm liên quan; `filter` không tính điểm và được cache, nên mọi điều kiện có/không (thành phố, khoảng giá, trạng thái) nên nằm trong `filter`. Dùng `nested` khi field là mảng object và cần nhiều điều kiện khớp trên cùng một phần tử. Ghi xong chưa tìm thấy vì ES là near real-time: document chỉ tìm được sau lần refresh kế tiếp (mặc định mỗi 1 giây).

## Giải thích sâu

### must vs filter

```json
{ "query": { "bool": {
    "must":   [ { "match": { "name": "homestay đà lạt view đồi" } } ],
    "filter": [ { "term":  { "city": "da-lat" } },
                { "range": { "price": { "lte": 1500000 } } } ] } } }
```

Phần văn bản cần xếp hạng ở `must`; phần lọc ở `filter` vừa nhanh hơn (bitset cache theo segment) vừa không làm méo điểm.

### object vs nested

Mảng object mặc định bị làm phẳng: `rooms.type = ["double","single"]`, `rooms.price = [900, 400]`, nên query "phòng double giá dưới 500" khớp chéo sai. `nested` lưu mỗi phần tử thành document ẩn riêng nên đúng, nhưng tốn: thêm document, query `nested` chậm hơn, sửa một phần tử phải reindex cả cha, giới hạn `index.mapping.nested_objects.limit` (mặc định 10.000). Phần tử thay đổi nhiều thì cân nhắc tách thành index riêng.

### Refresh

Document mới nằm trong buffer, refresh tạo segment mới mới tìm được. Đừng ép `refresh=true` sau mỗi lần ghi: tạo rất nhiều segment nhỏ, tốn merge. Nếu cần, dùng `refresh=wait_for` cho đúng request đó, hoặc lấy dữ liệu vừa ghi từ DB. Bulk load lớn thì đặt `refresh_interval: -1` rồi bật lại.

## Mẹo trả lời / Câu hỏi nối tiếp

- `GET` theo `_id` là real-time, không cần chờ refresh; chỉ search mới bị ảnh hưởng.
- `should` trong `bool` có `filter`/`must` thì mặc định không bắt buộc, chỉ cộng điểm.
- Ý Senior: tách tham số tìm kiếm của người dùng thành `must` (text) và `filter` (facet) là tối ưu hiệu năng dễ nhất.
- **Hiểu lầm thường gặp:** `refresh` là `flush` — refresh làm dữ liệu tìm được, flush làm dữ liệu bền trên đĩa (translog lo phần bền trước đó).
