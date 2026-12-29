---
title: "Elasticsearch: analyzer, inverted index, doc values và mapping cho tìm kiếm homestay"
description: "Gõ \"nha go da lat\" phải ra \"Nhà gỗ Đà Lạt\", lọc giường đôi cho 4 khách thì không được ra phòng không có thật. Đi qua từng lỗi của một mapping đầu tiên để hiểu Elasticsearch cất dữ liệu ở đâu và tìm bằng gì."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [elasticsearch, inverted-index, analyzer, doc-values, nested-mapping, full-text-search]
---

:::summary
Elasticsearch cất cùng một field vào nhiều chỗ, mỗi chỗ phục vụ một kiểu truy vấn, nên chọn sai kiểu field thì tìm, lọc hay sort sẽ sai mà không báo gì. Chữ để tìm thì dùng `text`, chữ để lọc và sort thì dùng `keyword`, mảng cần lọc theo từng phần tử thì dùng `nested`. Nó là bản sao đi sau database, đừng hỏi nó còn phòng hay không.
:::

::::sheet
### Khi nào cần Elasticsearch thay cho PostgreSQL
Nên bắt đầu với PostgreSQL. Chuyển sang Elasticsearch khi cần xếp kết quả theo độ liên quan và đếm số kết quả theo từng bộ lọc (facet).

- PostgreSQL có sẵn `tsvector`, thêm được `pg_trgm` và PostGIS
- Elasticsearch mạnh về full-text, facet và lọc theo khoảng cách
- Tiền và phòng trống luôn đọc từ database

### Inverted index, doc values và BKD tree
Elasticsearch lưu mỗi field vào cấu trúc hợp với kiểu truy vấn. Field `text` không có **doc values** nên không sort hay aggregate được.

| Cấu trúc | Phục vụ |
| --- | --- |
| Inverted index (term → document) | `match`, `term` |
| Doc values (theo cột) | Sort, aggregation |
| BKD tree | Range số, ngày, geo |
| `_source` | Trả JSON gốc, reindex |

### Tìm tiếng Việt không dấu với `asciifolding`
**Analyzer** cắt chữ thành từng từ, cả lúc index lẫn lúc tìm. Analyzer `standard` giữ nguyên dấu, nên cần thêm bộ lọc `asciifolding`.

```mermaid
flowchart TD
  A["Nhà gỗ Đà Lạt"] --> B["Tokenizer standard"]
  B --> C["lowercase"]
  C --> D["asciifolding"]
  D --> E["nha, go, da, lat"]
```

### Chọn kiểu field, `must` và `filter`
Chọn kiểu field theo cách bạn truy vấn nó. Chữ cần xếp hạng đặt trong `must`, điều kiện có hoặc không đặt trong `filter` để khỏi tính điểm.

| Nhu cầu | Kiểu field |
| --- | --- |
| Tìm và sort tên | `text` + `name.raw` `keyword` |
| Lọc nhiều field trên cùng phần tử mảng | `nested` |
| Giá là một con số | `long` |
| Link ảnh chỉ để trả về | `index: false` |

### Đồng bộ PostgreSQL sang Elasticsearch
PostgreSQL giữ dữ liệu gốc, Elasticsearch là bản sao. Đồng bộ bằng **outbox** hoặc **CDC**, đừng ghi cả hai nơi trong cùng một hàm.

- Lấy khoá chính làm `_id` để ghi lặp không tạo document mới
- `version_type=external` từ chối sự kiện cũ tới muộn
- Đổi mapping bằng cách tạo index mới, reindex rồi chuyển alias

### Ghi nhớ
- Dùng `text` để tìm, `keyword` để lọc và sort.
- Document mới tìm được sau lần refresh kế tiếp.
- Lưu tên cả bản có dấu và không dấu.
- App luôn đọc và ghi qua alias.
### Điểm phỏng vấn
- `text` khác `keyword` thế nào? → `text` qua analyzer để tìm, `keyword` giữ nguyên chuỗi để lọc.
- Khi nào dùng `nested`? → Khi lọc nhiều field trên cùng phần tử mảng.
- Đồng bộ từ database thế nào? → Outbox hoặc CDC, `_id` là khoá chính, kèm version.
### Lỗi thường gặp
- Gọi `?refresh=true` sau mỗi lần ghi làm việc ghi chậm hẳn.
- Để mảng ở kiểu `object` thì điều kiện lọc khớp nhầm phần tử.
- Chỉ lưu bản bỏ dấu thì "bàn", "bán", "bạn" thành một từ.
::::

Trang đặt homestay cần một ô tìm kiếm: gõ "nha go da lat" không dấu cũng ra "Nhà gỗ Đà Lạt", lọc được theo giá, số khách và bán kính 5 km. PostgreSQL làm được khá nhiều phần này với `tsvector`, `pg_trgm` và PostGIS, và mình vẫn khuyên bắt đầu ở đó. Team này đã đi tới chỗ cần xếp kết quả theo độ liên quan và đếm số homestay theo từng bộ lọc, nên chuyển sang Elasticsearch.

Mapping đầu tiên viết trong một buổi chiều và chạy ngay. Vài hôm sau người dùng báo ba lỗi: gõ không dấu thì không ra, sắp theo giá thì lộn xộn, còn lọc "giường đôi cho 4 khách" lại hiện ra homestay không hề có phòng như vậy. Ba lỗi này đến từ ba chỗ khác nhau: analyzer, kiểu của field giá và cách lưu mảng phòng.

## Analyzer và inverted index với tiếng Việt có dấu

Với một field kiểu `text`, Elasticsearch không tìm trên nguyên câu. Câu đi qua analyzer, được cắt thành từng từ rồi đưa vào inverted index (chỉ mục ngược), nơi mỗi từ đi kèm danh sách document chứa nó. Câu người dùng gõ cũng đi qua đúng analyzer đó rồi được tra trong inverted index.

Analyzer mặc định, `standard`, giữ nguyên dấu. "Nhà gỗ Đà Lạt" thành `nhà, gỗ, đà, lạt`, và "da lat" không khớp từ nào. Thêm bộ lọc `asciifolding` thì inverted index có `nha, go, da, lat`, chữ `đ` cũng thành `d`.

Bỏ hết dấu thì "bàn", "bán" và "bạn" lại thành một. Vì vậy nên lưu hai bản của cùng cái tên, một có dấu và một không, rồi cho bản có dấu điểm cao hơn. Người gõ đủ dấu được kết quả sát hơn, người gõ không dấu vẫn tìm ra.

## Doc values để sort, BKD tree để lọc theo khoảng

Inverted index tìm nhanh nhưng không sort được. Để sort và đếm, Elasticsearch lưu thêm một bản theo cột gọi là doc values. Để lọc theo khoảng số, ngày và toạ độ, nó dùng cấu trúc BKD tree:

```mermaid
flowchart LR
  D["Document JSON"] --> T["field text"] --> A["Analyzer"] --> II["Inverted index: tìm"]
  D --> K["keyword, số, ngày"] --> DV["Doc values: sort, aggregate"]
  K --> BKD["BKD tree: range, geo"]
  D --> S["_source: trả JSON gốc"]
```

Field `text` không có doc values. Muốn sort theo tên thì thêm một field con kiểu `keyword`, thường đặt là `name.raw`, nơi chuỗi được giữ nguyên. Đừng bật `fielddata: true` để sort trên field `text`, vì cách đó tốn nhiều bộ nhớ và sort theo từng từ đã bị cắt rời.

Lỗi sắp giá cũng nằm ở kiểu field. Team dùng `float_range` cho giá trung bình, nghe hợp lý vì "giá nằm trong khoảng", nhưng kiểu này để lưu một khoảng có hai đầu, như giá theo mùa. Một con số thì dùng `long`.

## Dùng `nested` để lọc đúng từng phần tử trong mảng object

Ví dụ một homestay có hai phòng: một giường đôi cho 2 khách, một giường tầng cho 4 khách. Mảng phòng mặc định là kiểu `object`, và Elasticsearch trải phẳng nó thành hai danh sách rời: các loại giường và các số khách. Lọc "giường đôi" và "4 khách" thì mỗi danh sách đều có giá trị cần tìm, nên homestay này khớp dù không có phòng nào như vậy.

Đổi sang `nested` thì mỗi phòng thành một document con ẩn, điều kiện được xét trên từng phòng. Đổi lại, sửa một phòng là ghi lại cả homestay, nên đừng dùng `nested` cho thứ thay đổi liên tục như review.

Khi viết truy vấn, chỉ đặt chữ cần xếp hạng trong `must`. Điều kiện có hoặc không thì đặt trong `filter`, vừa khỏi tính điểm vừa có thể được cache. Đoạn này chạy trên Elasticsearch 8.15:

```json
GET homestays/_search
{
  "query": { "bool": {
    "must":   [ { "match": { "name": "nhà gỗ" } } ],
    "filter": [
      { "term":  { "city": "Đà Lạt" } },
      { "range": { "max_guests": { "gte": 2 } } },
      { "terms": { "amenities": ["wifi"] } },
      { "geo_distance": { "distance": "5km", "location": { "lat": 11.94, "lon": 108.44 } } }
    ] } },
  "sort": [ { "_geo_distance": { "location": { "lat": 11.94, "lon": 108.44 }, "unit": "m" } } ]
}
// -> h1, sort = 2180 (m)
```

## Đồng bộ PostgreSQL sang Elasticsearch và độ trễ refresh

Dữ liệu trong Elasticsearch luôn chậm hơn database một chút. Document vừa ghi phải chờ lần refresh kế tiếp, mặc định khoảng một giây, mới tìm thấy. Ép `?refresh=true` sau mỗi lần ghi sẽ làm việc ghi chậm hẳn.

Việc đồng bộ từ PostgreSQL sang cũng có độ trễ và có thể bị gián đoạn. Ghi vào database rồi gọi luôn Elasticsearch trong cùng hàm thì sớm muộn hai bên lệch nhau. Dùng outbox hoặc CDC, lấy khoá chính làm `_id`, và gửi kèm version với `version_type=external` để sự kiện cũ tới muộn không đè lên bản mới. [Câu về đồng bộ](https://steelreed.com/interview/data-modeling/sync-database-to-elasticsearch/) đi kỹ phần này.

Kiểu field đã tạo thì không sửa tại chỗ được, nên ngay từ đầu cho app đọc ghi qua một alias. Khi cần đổi mapping, tạo index mới, chép dữ liệu sang rồi chuyển alias. Còn phòng trống hay không thì hỏi PostgreSQL. Elasticsearch lọc ra vài trăm homestay, database kiểm lịch và khoá phòng lúc đặt.

## Bài tập

### Bài 1: Sửa lỗi lọc mảng `object` khớp nhầm phòng

Truy vấn "phòng cho 4 khách với giường đôi" trả về một homestay chỉ có `{bed: double, guests: 2}` và `{bed: bunk, guests: 4}`. Đề xuất cách sửa khi index đang chạy trên production.

::::deep[Lời giải Bài 1]
`rooms` đang là `object` nên bị trải thành `rooms.bed = [double, bunk]` và `rooms.guests = [2, 4]`. "double" khớp phòng đầu, "4" khớp phòng sau.

Đổi `rooms` sang `nested` và viết lại bằng truy vấn `nested`. Kiểu field không đổi tại chỗ được, nên tạo `homestays_v2`, reindex, rồi chuyển alias.

Nếu cả trang chỉ cần đúng một kiểu lọc này thì có cách nhẹ hơn: tính sẵn field `keyword` tên `room_types` với giá trị `["double:2", "bunk:4"]`, rồi lọc `term` theo `"double:4"`.
::::

### Bài 2: Lưu review bằng `nested` hay index riêng

AI đề xuất đưa review vào document homestay dưới dạng `nested`. Review có nội dung tiếng Việt, số sao và ngày viết, trang tìm kiếm cần điểm trung bình. Bạn chọn thế nào?

::::deep[Lời giải Bài 2]
Mình không dùng `nested` ở đây. Review nhiều và thêm liên tục, mỗi cái mới lại ghi lại cả homestay cùng mọi document con.

Tạo index riêng `reviews_v1` với `homestay_id`, `stars` (`byte`), `content` (`text` giữ dấu, kèm field con `folded` bỏ dấu) và `created_at`. Điểm trung bình và số review tính ở PostgreSQL rồi ghi vào `rating`, `review_count` của homestay, để trang tìm kiếm khỏi phải hỏi thêm index thứ hai.

Nếu mỗi homestay chỉ có vài review và hiếm khi đổi thì `nested` lại gọn hơn.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| inverted index | /ɪnˈvɜːtɪd ˈɪndeks/ | chỉ mục ngược term → document | "Full-text queries hit the inverted index, so they don't scan documents." |
| analyzer | /ˈænəlaɪzə/ | bộ xử lý văn bản thành term | "We use a custom analyzer with ASCII folding for Vietnamese." |
| tokenizer | /ˈtəʊkənaɪzə/ | bộ cắt token | "The standard tokenizer splits Vietnamese by syllable, not by word." |
| doc values | /dɒk ˈvæljuːz/ | dữ liệu lưu theo cột | "Sorting and aggregations read doc values, not the inverted index." |
| shard / replica | /ʃɑːd/ /ˈreplɪkə/ | phân mảnh / bản sao | "We scale reads by adding replicas, not primary shards." |
| near real-time | /nɪə rɪəl taɪm/ | gần thời gian thực | "Elasticsearch is near real-time: new documents show up after the next refresh." |
| relevance score | /ˈreləvəns skɔː/ | điểm liên quan | "Filters don't affect the relevance score, and they're cached." |
| nested document | /ˈnestɪd ˈdɒkjʊmənt/ | document con ẩn | "Each nested object is indexed as a hidden Lucene document." |
| alias | /ˈeɪliəs/ | tên thay thế trỏ tới index | "The app talks to an alias, so we can swap indices without downtime." |
| facet | /ˈfæsɪt/ | bộ lọc kèm số đếm | "The facets on the left come from terms aggregations." |
| ASCII folding | /ˈæski ˈfəʊldɪŋ/ | bỏ dấu về chữ ASCII | "ASCII folding lets users search without diacritics." |
| change data capture | /tʃeɪndʒ ˈdeɪtə ˈkæptʃə/ | bắt thay đổi từ log của DB | "We keep the index in sync with change data capture from the WAL." |

## Tham khảo

- [Elasticsearch: Anatomy of an analyzer](https://www.elastic.co/docs/manage-data/data-store/text-analysis/anatomy-of-an-analyzer)
- [Elasticsearch: Near real-time search](https://www.elastic.co/docs/manage-data/data-store/near-real-time-search)
- [Elasticsearch: Nested field type](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/nested)
- [Elasticsearch: Range field types](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/range)
- [Elasticsearch: doc_values](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/doc-values)
- [Elasticsearch: Numeric field types](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/number)
- [Elasticsearch: Size your shards](https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/size-shards)
- [Elasticsearch: Tune for indexing speed](https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/indexing-speed)
