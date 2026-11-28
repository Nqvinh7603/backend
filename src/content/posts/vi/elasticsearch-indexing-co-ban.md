---
title: "Elasticsearch: analyzer, inverted index, doc values và mapping cho tìm kiếm homestay"
description: "Elasticsearch lưu một document thế nào (analyzer, inverted index, _source, doc values, BKD tree), thiết kế mapping cho tìm kiếm homestay đã chạy thử trên Elasticsearch 8.15: bỏ dấu tiếng Việt, object và nested, range field dùng sai, shard và đồng bộ dữ liệu từ PostgreSQL."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [elasticsearch, inverted-index, analyzer, doc-values, nested-mapping, full-text-search]
---

:::summary
```mermaid
flowchart LR
  D["Document JSON"] --> T["field text"] --> A["Analyzer"] --> II["Inverted index: tìm"]
  D --> K["keyword, số, ngày"] --> DV["Doc values: sort, aggregate"]
  K --> BKD["BKD tree: range, geo"]
  D --> S["_source: trả JSON gốc"]
```

- **Inverted index** để tìm văn bản; **doc values** (theo cột) để sort, aggregate; **BKD tree** cho range và geo.
- `text` qua analyzer để tìm; `keyword` giữ nguyên để lọc, sort. Cần cả hai thì dùng multi-field.
- Tìm không dấu: `lowercase` + `asciifolding`, kèm field con giữ dấu được boost cao hơn.
- Lọc nhiều field trên cùng phần tử mảng: `nested`; `object` bị làm phẳng và khớp chéo.
- ES là bản sao trễ của DB qua outbox hoặc CDC; không phải nguồn sự thật cho phòng trống hay tiền.

**Đọc tiếp nếu:** bạn cần tìm "nha go da lat" ra "Nhà gỗ Đà Lạt" và lọc theo giá, số khách, bán kính 5 km.
:::

::::sheet
### Khi nào cần Elasticsearch
Bắt đầu với PostgreSQL. Thêm ES khi cần **chấm điểm liên quan**, facet, xử lý ngôn ngữ, hoặc khi tải tìm kiếm bắt đầu ảnh hưởng DB giao dịch.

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

- `_id` = khoá chính: ghi lặp ra cùng document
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

## 1. Vấn đề

Trang tìm homestay phải tìm không dấu, lọc theo số khách, tiện ích, giá, bán kính 5 km, sắp theo khoảng cách, tất cả trong vài chục ms. Mapping đầu tiên dùng `float_range` cho giá trung bình và mảng phòng kiểu `object`: sort giá ra sai thứ tự, lọc "giường đôi cho 1 khách" trả kết quả không có thật.

## 2. Ý chính

Bắt đầu với PostgreSQL (`tsvector` + GIN, `pg_trgm`, PostGIS). Thêm **Elasticsearch** (ES) khi cần chấm điểm liên quan, facet lớn, xử lý ngôn ngữ, hoặc khi tải tìm kiếm bắt đầu ảnh hưởng DB giao dịch. Document mới chỉ tìm được sau lần **refresh** kế tiếp (mặc định mỗi giây): ES là near real-time.

| Cấu trúc | Phục vụ | Field có mặc định |
| --- | --- | --- |
| Inverted index | `match`, `term`, `match_phrase` | text, keyword |
| BKD tree | `range` số và ngày, `geo_distance` | số, date, geo_point |
| Doc values | sort, aggregation | mọi kiểu trừ text |
| `_source` | trả kết quả, reindex | mọi document |

`text` không có doc values nên không sort được. Sort theo `name.raw` (kiểu `keyword`), đừng bật `fielddata: true`.

### 2.1 Analyzer làm gì?

**Analyzer** = character filter → tokenizer → token filter, chạy cả lúc index lẫn lúc tìm. Analyzer `standard` giữ dấu: "Nhà gỗ Đà Lạt" ra `nhà, gỗ, đà, lạt`. Thêm `asciifolding` thì ra `nha, go, da, lat` (cả `đ` → `d`).

Bỏ dấu hết làm "bàn", "bán", "bạn" trùng nhau. Vì vậy giữ hai field con: một giữ dấu, một bỏ dấu, và boost field giữ dấu.

### 2.2 Chọn kiểu field thế nào?

| Kiểu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `text` + subfield `keyword` | tên cần tìm và sort | id, mã: chỉ cần `keyword` |
| `long` / `scaled_float` | một con số: giá, rating | khoảng giá theo mùa |
| `long_range` | khoảng: giá theo mùa, khung giờ | giá trung bình: sort ra sai |
| `nested` | mảng object, lọc nhiều field trên cùng phần tử | object đơn như `host`; dữ liệu con đổi liên tục |
| Index riêng | dữ liệu con nhiều, thêm liên tục (review) | vài phần tử ít đổi |

Thêm: `dynamic: "strict"` để ES không tự đoán kiểu; index vài GB thì **1 primary shard** (Elastic khuyên 10–50 GB mỗi shard).

## 3. Trong code

Chỉ văn bản cần xếp hạng nằm trong `must`; điều kiện có/không vào `filter`, không tính điểm và được cache.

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

Java client và Spring Data Elasticsearch dựng đúng cây truy vấn này; đọc JSON nó gửi đi khi debug.

::::deep[Đồng bộ từ PostgreSQL và đổi mapping không downtime]
PostgreSQL là nguồn sự thật. Tránh **ghi đôi** (DB commit mà ES lỗi là lệch vĩnh viễn). Dùng **outbox** (cùng transaction ghi một dòng sự kiện, worker gửi sang ES) hoặc **CDC** (Debezium đọc WAL qua Kafka).

- Ghi idempotent: `homestay_id` làm `_id`.
- Chống sự kiện cũ đến muộn: `?version=17&version_type=external`; ES từ chối version nhỏ hơn hoặc bằng bản đang có bằng `version_conflict_engine_exception`, consumer bỏ qua, không retry.
- Kiểu field và số primary shard không đổi tại chỗ được. Luôn đọc ghi qua **alias** `homestays` → `homestays_v1`; đổi mapping thì tạo `v2`, reindex, đổi alias nguyên tử bằng `_aliases`.
- Phòng trống theo ngày đổi mỗi lần đặt: để ở PostgreSQL. ES lọc ra vài trăm id, DB kiểm tra lịch và khoá phòng khi đặt.
::::

## 4. Làm việc với AI

**Giao cho AI:** viết mapping và truy vấn từ mô tả, script nạp `_bulk`, test so kết quả với dữ liệu mẫu.

**Tự kiểm trong code AI viết:**

- [ ] Mapping có `dynamic: "strict"`; field sort hay aggregate không phải `text`.
- [ ] Một con số dùng kiểu số, không dùng range field.
- [ ] Mảng object lọc nhiều điều kiện là `nested` và truy vấn dùng `nested`.
- [ ] Điều kiện có/không nằm trong `filter`, không trong `must`.
- [ ] Không có `?refresh=true` sau mỗi lần ghi; code đọc ghi qua alias.

## 5. Bài tập

### Bài 1: Đọc kết quả sai

Truy vấn "phòng cho 4 khách với giường đôi" trả về homestay chỉ có `{bed: double, guests: 2}` và `{bed: bunk, guests: 4}`. Giải thích và sửa.

::::deep[Lời giải Bài 1]
`rooms` đang là `object`, bị làm phẳng thành `rooms.bed = [double, bunk]` và `rooms.guests = [2, 4]`, nên "double" khớp phần tử đầu và "4" khớp phần tử sau.

Sửa: đổi `rooms` sang `nested`, dùng truy vấn `nested`. Không đổi kiểu tại chỗ được, nên tạo `homestays_v2`, reindex, chuyển alias. Nếu chỉ cần kiểu lọc này, tính sẵn field `keyword` `room_types: ["double:2", "bunk:4"]` và lọc `term` `"double:4"`.
::::

### Bài 2: Chọn chỗ lưu review

AI đề xuất nhét review vào document homestay dạng `nested`. Review có nội dung tiếng Việt, số sao, ngày viết; trang tìm kiếm cần điểm trung bình. Chọn, nêu lý do.

::::deep[Lời giải Bài 2]
Không chọn `nested`: review nhiều và thêm liên tục, mỗi review mới là reindex cả homestay cùng mọi document ẩn. Dùng **index riêng** `reviews_v1` có `homestay_id`, `stars` (`byte`), `content` (`text` giữ dấu, subfield `folded` bỏ dấu), `created_at`.

Điểm trung bình và số review tính ở PostgreSQL rồi ghi vào `rating`, `review_count` của homestay, để trang tìm kiếm không phải hỏi sang index review. Lựa chọn đổi nếu mỗi homestay chỉ có vài review cố định.
::::

## Tóm tắt

- Inverted index để tìm, doc values để sort và aggregate, BKD tree cho range và geo.
- `text` để tìm, `keyword` để lọc và sort; cần cả hai thì multi-field.
- Tìm không dấu bằng `asciifolding`, giữ thêm field có dấu để boost.
- Mảng object lọc theo từng phần tử phải là `nested`.
- ES là bản sao trễ qua outbox hoặc CDC; đổi mapping qua alias.

Đọc thêm: [Tìm kiếm lai: full-text, vector và rerank](/posts/tim-kiem-lai-full-text-vector-rerank).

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
