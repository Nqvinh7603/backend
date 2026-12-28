---
title: "Trong Elasticsearch, must khác filter thế nào, khi nào dùng nested, và vì sao ghi xong chưa tìm thấy ngay?"
level: mid
access: pro
order: 920
subtopic: elasticsearch
tags: [elasticsearch, query, mapping]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-inverted-index-text-keyword, sync-database-to-elasticsearch]
quiz:
  question: "Tìm khách sạn: full-text theo tên, chỉ lấy thành phố Đà Nẵng và giá trong một khoảng. Điều kiện thành phố/giá nên đặt ở đâu?"
  options:
    - "Trong `must`, vì chỉ `must` mới bắt buộc tài liệu phải khớp"
    - "Trong `should`, để tài liệu khớp được cộng thêm điểm"
    - "Trong `filter`: bắt buộc khớp, không tính điểm, được cache"
    - "Trong `nested`, vì mọi điều kiện lọc đều cần `nested`"
  answer: 2
  why: "`filter` cũng bắt buộc khớp như `must` nhưng không tính điểm và được cache, hợp điều kiện có/không. `must` sẽ tính điểm vô ích cho thành phố và giá."
  wrong:
    - "`filter` cũng bắt buộc khớp. Đặt trong `must` thì ES tính điểm vô ích cho thành phố, giá và không cache được."
    - "`should` là tuỳ chọn: khách sạn ở thành phố khác vẫn lọt vào kết quả, chỉ điểm thấp hơn."
    - "`nested` chỉ cần khi điều kiện phải khớp trên cùng một phần tử của mảng object. Thành phố và giá là field thường."
---

## Trả lời ngắn

`must` và `filter` đều bắt buộc khớp, nhưng chỉ `must` tính điểm. `nested` dùng khi các điều kiện phải khớp trên cùng một phần tử mảng. Ghi xong phải chờ refresh mới tìm thấy.

```mermaid
flowchart TD
  Q["Điều kiện tìm"] --> T{"Ảnh hưởng<br/>độ liên quan?"}
  T -->|"có, full-text"| M["must: tính điểm"]
  T -->|"không, chỉ lọc"| F["filter: cache"]
  Q -->|"mảng object,<br/>cùng phần tử"| N["nested query"]
```

**3 ý phải nói:**

1. Lọc có/không đặt ở `filter`.
2. `nested` cho cùng phần tử mảng.
3. Search trễ khoảng 1 giây.

## 1. `must` tính điểm, `filter` chỉ lọc

```json
{ "query": { "bool": {
    "must":   [ { "match": { "name": "homestay view đồi" } } ],
    "filter": [ { "term":  { "city": "da-lat" } },
                { "range": { "price": { "lte": 1500000 } } } ] } } }
```

Tên homestay có thể khớp nhiều hay ít, nên để trong `must` cho Elasticsearch xếp hạng. Còn thành phố và giá chỉ có đạt hoặc không. Đặt chúng ở `filter` thì khỏi tính điểm, và kết quả của bộ lọc dùng nhiều có thể được cache lại.

## 2. Dùng `nested` cho mảng object

Khách sạn có phòng double giá 900 và phòng single giá 400. Mảng object mặc định bị trải phẳng thành `rooms.type = [double, single]` và `rooms.price = [900, 400]`, mất luôn chuyện giá nào của phòng nào. Tìm phòng double giá dưới 500 thì "double" khớp phòng đầu, "dưới 500" khớp phòng sau, nên khách sạn vẫn lọt vào.

Map `rooms` thành `nested` thì mỗi phòng là một document ẩn riêng, hai điều kiện phải khớp trên cùng một phòng. Đổi lại truy vấn chậm hơn, sửa một phòng phải ghi lại cả document cha.

## 3. Refresh: khi nào document mới tìm được

Document mới nằm trong bộ đệm, tới lần refresh kế tiếp (mặc định mỗi giây) mới tìm được. Màn hình nào cần thấy ngay thì gửi `refresh=wait_for` cho riêng request đó, hoặc đọc lại từ database. Đừng gắn `refresh=true` vào mọi lần ghi, nó sinh nhiều segment nhỏ phải gộp.

## Câu hỏi nối tiếp

- **`GET` theo `_id` có phải chờ refresh không?** Không, chỉ search bị ảnh hưởng.
- **Nạp dữ liệu lớn thì sao?** Đặt `refresh_interval: -1`, nạp xong bật lại.
- **Bẫy:** Lẫn `refresh` với `flush`. Refresh làm dữ liệu tìm được; flush commit vào Lucene và mở translog mới. Độ bền không chờ flush, vì mặc định translog được ghi xuống đĩa trước khi báo ghi thành công.
