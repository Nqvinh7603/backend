---
title: "Trong Elasticsearch, must khác filter thế nào, khi nào dùng nested, và vì sao ghi xong chưa tìm thấy ngay?"
level: mid
access: pro
order: 620
subtopic: elasticsearch
tags: [elasticsearch, query, mapping]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-inverted-index-text-keyword, sync-database-to-elasticsearch]
---

## Trả lời ngắn

Trong `bool`, cả `must` và `filter` đều **bắt buộc khớp**, nhưng chỉ `must` **góp vào điểm liên quan**; `filter` **không tính điểm và được cache**. Mọi điều kiện có/không (thành phố, khoảng giá, trạng thái) nên ở `filter`. Dùng **`nested`** khi field là mảng object và cần nhiều điều kiện khớp **trên cùng một phần tử**. Ghi xong chưa tìm thấy vì ES là **near real-time**: phải chờ lần **refresh** kế tiếp (mặc định mỗi 1 giây).

## 1. `must` và `filter` khác nhau thế nào?

```json
{ "query": { "bool": {
    "must":   [ { "match": { "name": "homestay đà lạt view đồi" } } ],
    "filter": [ { "term":  { "city": "da-lat" } },
                { "range": { "price": { "lte": 1500000 } } } ] } } }
```

| Mệnh đề | Bắt buộc khớp | Tính điểm | Cache |
|---|---|---|---|
| `must` | Có | Có | Không |
| `filter` | Có | Không | Có (bitset theo segment) |
| `should` (khi đã có `must`/`filter`) | Không | Cộng điểm | Không |

## 2. Vì sao cần `nested`?

Mảng object mặc định **bị làm phẳng**:

```text
rooms.type  = ["double", "single"]
rooms.price = [900, 400]
"phòng double giá dưới 500" → khớp chéo, SAI
```

`nested` lưu mỗi phần tử thành **document ẩn riêng** nên đúng, nhưng tốn:

- Thêm document, query `nested` chậm hơn.
- Sửa một phần tử phải **reindex cả cha**.
- Giới hạn `index.mapping.nested_objects.limit` (mặc định 10.000).

Phần tử thay đổi nhiều thì cân nhắc **tách index riêng**.

## 3. Vì sao ghi xong chưa tìm thấy?

Document mới nằm trong buffer; **refresh tạo segment mới** thì mới tìm được.

- **Đừng ép `refresh=true`** sau mỗi lần ghi: sinh nhiều segment nhỏ, tốn merge.
- Cần thì dùng `refresh=wait_for` cho đúng request đó, hoặc đọc dữ liệu vừa ghi từ DB.
- Bulk load lớn: `refresh_interval: -1` rồi bật lại.

## Tóm tắt

- `must` tính điểm; `filter` không tính điểm, được cache.
- Điều kiện có/không đặt ở `filter`.
- `nested` cho điều kiện trên cùng một phần tử mảng; tốn hơn.
- Search là near real-time; refresh mặc định 1 giây.

## Câu hỏi nối tiếp

- **`GET` theo `_id` có phải chờ refresh không?** Không, nó là real-time; chỉ search bị ảnh hưởng.
- **Tối ưu dễ nhất cho tìm kiếm của người dùng?** Tách tham số thành `must` (văn bản) và `filter` (facet).
- **Bẫy:** "`refresh` là `flush`." Refresh làm dữ liệu tìm được; flush làm dữ liệu bền trên đĩa (trước đó translog lo phần bền).
