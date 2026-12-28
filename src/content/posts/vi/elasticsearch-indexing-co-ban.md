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
### Khi nào cần Elasticsearch
Bắt đầu với PostgreSQL. Thêm ES khi cần **chấm điểm liên quan**, facet, xử lý ngôn ngữ, hoặc khi tải tìm kiếm bắt đầu ảnh hưởng DB chính.

- PostgreSQL: `tsvector` + GIN, `pg_trgm`, PostGIS, đủ vài triệu dòng
- ES: full-text, facet, geo, chịu đọc lớn bằng replica
- ES không là nguồn sự thật cho tiền, phòng trống

### Document được lưu vào đâu
Mỗi field vào cấu trúc hợp với truy vấn của nó. Field `text` không có **doc values** nên không sort hay aggregate được.

| Cấu trúc | Phục vụ |
| --- | --- |
| Inverted index (term → document) | `match`, `term` |
| Doc values (theo cột) | Sort, aggregation |
| BKD tree | Range số, ngày, geo |
| `_source` | Trả JSON gốc, reindex |

### Analyzer và tìm không dấu
Analyzer = character filter → tokenizer → token filter, chạy cả lúc index lẫn lúc tìm. `standard` giữ dấu, nên thêm **`asciifolding`**.

```mermaid
flowchart TD
  A["Nhà gỗ Đà Lạt"] --> B["Tokenizer standard"]
  B --> C["lowercase"]
  C --> D["asciifolding"]
  D --> E["nha, go, da, lat"]
```

### Mapping và truy vấn
Khai báo mapping `strict`, chọn kiểu theo cách dùng. Văn bản cần xếp hạng nằm trong **`must`**, điều kiện có/không trong **`filter`** (không tính điểm, được cache).

| Nhu cầu | Kiểu field |
| --- | --- |
| Tìm và sort tên | `text` + `name.raw` `keyword` |
| Lọc nhiều field cùng phần tử | `nested` |
| Giá một con số | `long`, không `float_range` |
| Ảnh chỉ để trả về | `index: false` |

### Đồng bộ từ PostgreSQL
PostgreSQL là nguồn sự thật, ES là bản sao. Tránh ghi đôi; dùng **outbox hoặc CDC**, ghi idempotent và có version.

- `_id` = primary key: ghi lặp ra cùng document
- `version_type=external`: bản cũ đến muộn bị từ chối
- Đổi mapping: index mới, reindex, đổi alias nguyên tử
- Phòng trống kiểm tra cuối ở database

### Ghi nhớ
- `keyword` để lọc, sort; `text` để tìm.
- ES near real-time: tìm được sau lần refresh kế tiếp.
- Multi-field giữ dấu, boost cao hơn bản bỏ dấu.
- Luôn đọc ghi qua alias.
### Điểm phỏng vấn
- `text` khác `keyword`? → text qua analyzer để tìm, keyword giữ nguyên để lọc.
- Khi nào dùng `nested`? → Lọc nhiều field trên cùng phần tử mảng.
- Đồng bộ DB sang ES an toàn? → Outbox/CDC, `_id` = PK, external version.
### Lỗi thường gặp
- `?refresh=true` sau mỗi lần ghi: hàng nghìn segment, ghi chậm hẳn.
- Mảng object kiểu `object`: lọc khớp chéo giữa hai phần tử.
- Bỏ dấu hoàn toàn: "bàn", "bán", "bạn" trùng nhau.
::::

Trang đặt homestay cần một ô tìm kiếm: gõ "nha go da lat" không dấu cũng ra "Nhà gỗ Đà Lạt", lọc được theo giá, số khách và bán kính 5 km. PostgreSQL làm được khá nhiều phần này với `tsvector`, `pg_trgm` và PostGIS, và mình vẫn khuyên bắt đầu ở đó. Team này đã đi tới chỗ cần xếp kết quả theo độ liên quan và đếm số homestay theo từng bộ lọc, nên chuyển sang Elasticsearch.

Mapping đầu tiên viết trong một buổi chiều và chạy ngay. Vài hôm sau có ba lời than: gõ không dấu thì không ra, sắp theo giá thì lộn xộn, còn lọc "giường đôi cho 4 khách" lại hiện ra homestay không hề có phòng như vậy. Mỗi lỗi chỉ vào một chỗ khác nhau bên trong.

## Chữ "Đà Lạt" được cất thế nào

Một field kiểu `text` không được cất nguyên câu để tìm. Nó đi qua analyzer, bị cắt thành từng từ rồi đưa vào inverted index, một cuốn mục lục ngược: mỗi từ kèm danh sách document chứa nó. Câu người dùng gõ cũng đi qua đúng analyzer đó rồi tra vào mục lục.

Analyzer mặc định, `standard`, giữ nguyên dấu. "Nhà gỗ Đà Lạt" thành `nhà, gỗ, đà, lạt`, và "da lat" không khớp từ nào. Thêm bộ lọc `asciifolding` thì mục lục có `nha, go, da, lat`, chữ `đ` cũng thành `d`.

Bỏ hết dấu thì "bàn", "bán" và "bạn" lại thành một. Vì vậy nên cất hai bản của cùng cái tên, một có dấu và một không, rồi cho bản có dấu điểm cao hơn. Ai gõ đủ dấu được kết quả sát hơn, ai lười vẫn tìm ra.

## Sort và lọc dùng một chỗ khác

Mục lục ngược tìm thì nhanh nhưng không sort được. Để sort và đếm, Elasticsearch giữ thêm một bản theo cột gọi là doc values, còn khoảng số, ngày và toạ độ có cấu trúc BKD tree:

```mermaid
flowchart LR
  D["Document JSON"] --> T["field text"] --> A["Analyzer"] --> II["Inverted index: tìm"]
  D --> K["keyword, số, ngày"] --> DV["Doc values: sort, aggregate"]
  K --> BKD["BKD tree: range, geo"]
  D --> S["_source: trả JSON gốc"]
```

Field `text` không có doc values. Muốn sort theo tên thì thêm một field con kiểu `keyword`, thường đặt là `name.raw`, nơi chuỗi được giữ nguyên. Thấy ai gợi ý bật `fielddata: true` cho nhanh thì từ chối, nó ngốn bộ nhớ và sort theo từng từ bị cắt rời.

Lỗi sắp giá cũng nằm ở kiểu field. Team dùng `float_range` cho giá trung bình, nghe hợp lý vì "giá nằm trong khoảng", nhưng kiểu này để cất một khoảng thật, như giá theo mùa. Một con số thì dùng `long`.

## Giường đôi của phòng này, số khách của phòng kia

Homestay có hai phòng: một giường đôi cho 2 khách, một giường tầng cho 4 khách. Mảng phòng mặc định là kiểu `object`, và Elasticsearch trải phẳng nó thành hai danh sách rời: các loại giường và các số khách. Hỏi "giường đôi" và "4 khách" thì cả hai đều có, thế là khớp.

Đổi sang `nested` thì mỗi phòng thành một document con ẩn, điều kiện được xét trên từng phòng. Đổi lại, sửa một phòng là ghi lại cả homestay, nên đừng dùng `nested` cho thứ thay đổi liên tục như review.

Câu truy vấn thì có một thói quen nên giữ: chỉ chữ cần xếp hạng nằm trong `must`, điều kiện có hoặc không thì vào `filter`, vừa khỏi tính điểm vừa có thể được cache. Đoạn này chạy trên Elasticsearch 8.15:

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

## Nó luôn đi sau database một chút

Document vừa ghi phải chờ lần refresh kế tiếp, mặc định khoảng một giây, mới tìm thấy. Ép `?refresh=true` sau mỗi lần ghi sẽ làm việc ghi chậm hẳn.

Đường từ PostgreSQL sang cũng có độ trễ và có thể đứt. Ghi vào database rồi gọi luôn Elasticsearch trong cùng hàm thì sớm muộn hai bên lệch nhau. Dùng outbox hoặc CDC, lấy khoá chính làm `_id`, và gửi kèm version với `version_type=external` để sự kiện cũ tới muộn không đè lên bản mới. [Câu về đồng bộ](https://steelreed.com/interview/data-modeling/sync-database-to-elasticsearch/) đi kỹ phần này.

Kiểu field đã tạo thì không sửa tại chỗ được, nên ngay từ đầu cho app đọc ghi qua một alias. Khi cần đổi mapping, tạo index mới, chép dữ liệu sang rồi chuyển alias. Còn phòng trống hay không thì hỏi PostgreSQL. Elasticsearch lọc ra vài trăm homestay, database kiểm lịch và khoá phòng lúc đặt.

## Bài tập

### Bài 1: Đọc kết quả sai

Truy vấn "phòng cho 4 khách với giường đôi" trả về một homestay chỉ có `{bed: double, guests: 2}` và `{bed: bunk, guests: 4}`. Đề xuất cách sửa khi index đang chạy trên production.

::::deep[Lời giải Bài 1]
`rooms` đang là `object` nên bị trải thành `rooms.bed = [double, bunk]` và `rooms.guests = [2, 4]`. "double" khớp phòng đầu, "4" khớp phòng sau.

Đổi `rooms` sang `nested` và viết lại bằng truy vấn `nested`. Kiểu field không đổi tại chỗ được, nên tạo `homestays_v2`, reindex, rồi chuyển alias.

Nếu cả trang chỉ cần đúng một kiểu lọc này thì có cách nhẹ hơn: tính sẵn field `keyword` tên `room_types` với giá trị `["double:2", "bunk:4"]`, rồi lọc `term` theo `"double:4"`.
::::

### Bài 2: Review để ở đâu

AI đề xuất nhét review vào document homestay dưới dạng `nested`. Review có nội dung tiếng Việt, số sao và ngày viết, trang tìm kiếm cần điểm trung bình. Bạn chọn thế nào?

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
