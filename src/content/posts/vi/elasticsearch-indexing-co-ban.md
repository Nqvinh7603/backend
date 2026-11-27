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

Trang tìm homestay cần tìm không dấu ("nha go da lat" ra "Nhà gỗ Đà Lạt"), lọc theo số khách, tiện ích, giá, bán kính 5 km, sắp theo khoảng cách hoặc độ liên quan trong vài chục mili giây. Bài này xem Elasticsearch (ES) lưu document thế nào, rồi thiết kế lại mapping homestay (chạy trên Elasticsearch 8.15.3, single node, Docker).

:::summary
- Inverted index để tìm văn bản; doc values (theo cột) để sort, aggregate; BKD tree cho range, geo.
- `text` qua analyzer để tìm; `keyword` giữ nguyên để lọc, sort. Cần cả hai: multi-field.
- Tìm không dấu: `lowercase` + `asciifolding`, kèm field con giữ dấu boost cao hơn.
- Lọc nhiều field trên cùng phần tử mảng: `nested`; `object` làm phẳng và khớp chéo.
- ES là bản sao trễ của DB qua outbox/CDC; bẫy số 1: coi nó là nguồn sự thật cho phòng trống, tiền.

**Hình dung:** ES là mục lục cuối sách (inverted index) cộng một bảng tính theo cột (doc values), dựng lại từ cuốn sách gốc là PostgreSQL.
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

## 1. Khi nào cần Elasticsearch

**Ý chính:** bắt đầu với PostgreSQL; thêm ES khi cần chấm điểm liên quan, facet, xử lý ngôn ngữ, hoặc khi tải tìm kiếm bắt đầu ảnh hưởng database giao dịch.

| | PostgreSQL (`tsvector` + GIN, `pg_trgm`, PostGIS) | Elasticsearch |
| --- | --- | --- |
| Mạnh | Không thêm hệ thống, nhất quán, đủ vài triệu dòng | Full-text, facet, geo, đọc lớn bằng replica |
| Yếu | Chấm điểm liên quan, analyzer đa ngôn ngữ, gợi ý khi gõ, facet lớn | Một cụm phải vận hành, dữ liệu **trễ** vài giây |

::::deep[Thử hết sức PostgreSQL trước khi thêm ES]
:::tradeoff[Tìm kiếm bằng PostgreSQL hay thêm Elasticsearch]{level=mid}
- **PostgreSQL** làm được một phần: `ILIKE` với `pg_trgm`, full-text search, PostGIS. Giới hạn của tìm văn bản trong DB quan hệ: xem [Thực hành EXPLAIN ANALYZE trên PostgreSQL](/posts/explain-analyze-postgres-thuc-hanh) (phần `LIKE` và `pg_trgm`).
- **PostgreSQL**: dữ liệu nhất quán trong cùng transaction, đủ cho vài triệu dòng với truy vấn đơn giản. Yếu ở: chấm điểm độ liên quan (BM25, boost theo trường), sửa lỗi chính tả, aggregation nhiều chiều cho bộ lọc (facet) trên dữ liệu lớn.
- **Elasticsearch**: phải tự viết luồng đồng bộ; chi phí vận hành gồm heap, shard, nâng cấp; phải xử lý khi dữ liệu lệch với DB.
- Quy tắc của mình: bắt đầu với PostgreSQL, chuyển khi gặp các điểm yếu trên. ES không bao giờ là nguồn sự thật cho phòng còn trống hay tiền.
:::

Trước khi kết luận PostgreSQL "không đủ", thử full-text của chính nó cho đúng cách: `tsvector` sinh sẵn thành cột, index GIN, và cái giá phải trả khi ghi (pending list).
::::

## 2. Các khái niệm

**Ý chính:** shard gồm nhiều segment bất biến; document chỉ tìm được sau lần refresh kế tiếp (mặc định mỗi giây), nên ES là near real-time.

| Khái niệm | Là gì |
| --- | --- |
| Index / document / mapping | ≈ bảng / dòng / schema |
| Shard | Một index Lucene; số primary cố định lúc tạo |
| Replica | Bản sao ở node khác: chịu lỗi, phục vụ đọc |
| Segment | File bất biến, sinh ra mỗi lần **refresh** |
| Translog | Nhật ký ghi, chống mất dữ liệu khi node chết |

::::deep[Chi tiết shard, segment, refresh và merge]
- **Document** là một JSON; **mapping** là kiểu và cách đánh chỉ mục của từng field.
- Primary shard là một index Lucene độc lập; replica nằm ở node khác.
- Document mới vào bộ đệm RAM; lần **refresh** ghi bộ đệm thành segment mới và mở cho tìm kiếm.
- Translog giữ dữ liệu chưa flush xuống đĩa.
- Refresh mỗi giây chỉ áp dụng cho index có request tìm kiếm trong 30 giây gần nhất.
- Document bị xoá hay cập nhật chỉ được đánh dấu; segment nhỏ được **merge** dần ở nền.
::::

:::pitfall[Gọi `?refresh=true` sau mỗi lần ghi để "tìm thấy ngay" làm sập hiệu năng ghi]{level=mid}
Refresh từng document tạo hàng nghìn segment nhỏ, merge chạy liên tục. Cần đọc lại cái vừa ghi thì dùng `?refresh=wait_for`, hoặc trả dữ liệu từ DB hay từ response.
:::

## 3. Một document đi vào đâu

**Ý chính:** inverted index để tìm, doc values để sort và aggregate, BKD tree cho range và geo, `_source` trả JSON gốc.

```mermaid
flowchart LR
  D["Document JSON"] --> T["field text<br/>name, description"]
  D --> K["field keyword, số, ngày<br/>type, amenities, price"]
  D --> G["field geo_point<br/>location"]
  D --> S["_source<br/>JSON gốc"]
  T --> A["Analyzer<br/>char filter → tokenizer → token filter"]
  A --> II["Inverted index<br/>term → danh sách document"]
  K --> N["Normalizer (keyword, tuỳ chọn)"]
  N --> II
  K --> DV["Doc values<br/>lưu theo cột"]
  K --> BKD["BKD tree<br/>(số, ngày)"]
  G --> BKD
  G --> DV
  S --> SF["Stored fields<br/>(.fdt/.fdx)"]
```

| Cấu trúc | Phục vụ | Field có mặc định |
| --- | --- | --- |
| Inverted index | `match`, `term`, `match_phrase` | text, keyword |
| BKD tree | `range` số và ngày, `geo_distance`, `geo_bounding_box` | số, date, ip, geo_point |
| Doc values | sort, aggregation, script | mọi kiểu trừ text |
| `_source` | trả kết quả, reindex | mọi document |

`text` không có doc values nên không sort hay aggregate được (mục 6).

::::deep[File Lucene và cách mỗi cấu trúc lưu]
| Cấu trúc | File | Lưu gì |
| --- | --- | --- |
| Inverted index | `.tim`, `.tip`, `.doc`, `.pos` | term → danh sách document, vị trí |
| BKD tree | `.kdd`, `.kdi`, `.kdm` | điểm nhiều chiều |
| Doc values | `.dvd`, `.dvm` | document → giá trị, theo cột trên đĩa |
| Stored fields `_source` | `.fdt`, `.fdx` | JSON gốc, nén |

Inverted index như mục lục cuối sách: tìm "đà lạt" là tra hai term rồi giao hai danh sách. Nó không quét document nào khi tìm, nhưng không trả lời được "document 42 giá bao nhiêu" vì phải duyệt mọi term; doc values trả lời câu ngược lại đó. Sort theo giá, đếm theo loại, tính giá trung bình đều đọc doc values.
::::

## 4. Analyzer: biến văn bản thành term

**Ý chính:** analyzer chạy cả lúc index lẫn lúc tìm; `standard` giữ dấu, muốn tìm không dấu phải thêm `asciifolding`.

| Bước | Số lượng | Ví dụ |
| --- | --- | --- |
| 1. Character filter | 0 hoặc nhiều | Bỏ thẻ HTML, thay `&` bằng `và` |
| 2. Tokenizer | đúng 1 | `standard` cắt theo Unicode word boundary |
| 3. Token filter | 0 hoặc nhiều | Chữ thường, bỏ dấu, đồng nghĩa |

```json
POST homestays_v1/_analyze
{ "analyzer": "standard", "text": "Nhà gỗ Đà Lạt, view đồi thông!" }
→ ["nhà", "gỗ", "đà", "lạt", "view", "đồi", "thông"]

POST homestays_v1/_analyze
{ "analyzer": "vi_folded", "text": "Nhà gỗ Đà Lạt, view đồi thông!" }
→ ["nha", "go", "da", "lat", "view", "doi", "thong"]
```

`vi_folded` = `standard` + `lowercase` + `asciifolding` (cả `đ` → `d`).

:::pitfall[Bỏ dấu hoàn toàn làm các từ tiếng Việt khác nghĩa trùng nhau]{level=mid}
"bàn", "bán", "bạn" đều thành `ban`; "Đà Lạt" trùng "da lát". Dùng multi-field giữ dấu (`standard`) và bỏ dấu (`vi_folded`), `multi_match` boost field giữ dấu.
:::

**Normalizer** là bản cho `keyword`: không cắt token, chỉ áp `lowercase`, `asciifolding`.

::::deep[Search analyzer, từ ghép và nội dung đa ngôn ngữ]
- Truy vấn "nha go da lat" trên `vi_folded` trả h1 điểm 2.647 và h2 ("Căn hộ trung tâm Đà Lạt") 0.918.
- Nhờ normalizer, `term` trên `city` khớp dù dữ liệu ghi "Đà Lạt" hay "da lat".
- Analyzer `standard` chỉ có tokenizer `standard` và filter `lowercase`. Tokenizer ghi cả vị trí token; token filter còn có bỏ stop word, stemming.
- Chuỗi tìm kiếm đi qua cùng analyzer (hoặc `search_analyzer` nếu khai báo riêng); hai bên khác nhau thì term không gặp nhau.
- Tokenizer `standard` cắt theo âm tiết, không hiểu từ ghép ("Đà Lạt" là hai token): dùng `match_phrase` hoặc `shingle` khi cần thứ tự. Plugin tách từ tiếng Việt là plugin cộng đồng, không phải của Elastic, cần cân nhắc khi nâng version.
- Nội dung nhiều bản dịch (tên tiếng Việt và tiếng Anh): mỗi ngôn ngữ một field con với analyzer riêng. Phía DB lưu bản dịch bằng cột JSON hay bảng translation, fallback ra sao: xem [Case study data modeling](/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich).
::::

## 5. Thiết kế mapping cho homestay

**Ý chính:** mapping `strict`, chọn kiểu theo cách dùng (tìm, lọc, sort, chỉ trả về), 1 shard cho index nhỏ.

Ba lỗi hay gặp: `float_range` cho giá trung bình, mảng object không `nested`, 2 shard cho index nhỏ.

::::deep[Mapping homestay viết lại (đã chạy)]
Mapping gốc đúng hướng ở nhiều chỗ: text có subfield keyword, normalizer cho loại phòng, `geo_point`, ảnh `index: false`, mẹo nạp dữ liệu hàng loạt. Bản mình viết lại và đã chạy:

```json
PUT homestays_v1
{
  "settings": {
    "number_of_shards": 1,
    "number_of_replicas": 1,
    "analysis": {
      "analyzer": {
        "vi_folded": { "type": "custom", "tokenizer": "standard", "filter": ["lowercase", "asciifolding"] }
      },
      "normalizer": {
        "lower": { "type": "custom", "filter": ["lowercase", "asciifolding"] }
      }
    }
  },
  "mappings": {
    "dynamic": "strict",
    "properties": {
      "homestay_id":   { "type": "keyword" },
      "name":          { "type": "text", "analyzer": "vi_folded",
                         "fields": { "raw": { "type": "keyword", "ignore_above": 256 } } },
      "description":   { "type": "text", "analyzer": "vi_folded" },
      "type":          { "type": "keyword", "normalizer": "lower" },
      "city":          { "type": "keyword", "normalizer": "lower" },
      "nightly_price": { "type": "long" },
      "price_range":   { "type": "long_range" },
      "max_guests":    { "type": "short" },
      "location":      { "type": "geo_point" },
      "amenities":     { "type": "keyword" },
      "host": { "properties": {
        "host_id":   { "type": "keyword" },
        "name":      { "type": "text" },
        "superhost": { "type": "boolean" } } },
      "rooms": { "type": "nested", "properties": {
        "bed":    { "type": "keyword" },
        "guests": { "type": "byte" } } },
      "images":     { "type": "keyword", "index": false, "doc_values": false },
      "rating":     { "type": "scaled_float", "scaling_factor": 100 },
      "created_at": { "type": "date" }
    }
  }
}
```

::::

| Field / setting | Lựa chọn | Vì sao |
| --- | --- | --- |
| `dynamic` | `strict` | field lạ bị từ chối, ES không tự đoán kiểu |
| `homestay_id` | `keyword` | `term` trên `keyword` nhanh hơn trên số |
| `name` | `text` + `name.raw` `keyword` | tìm trên `name`, sort trên `name.raw` |
| `nightly_price` | `long` | VND không có phần lẻ |
| `rating` | `scaled_float`, `scaling_factor: 100` | 4.87 lưu thành 487 |
| `images` | `index: false`, `doc_values: false` | chỉ nằm trong `_source` |
| `number_of_shards` | 1 | vài trăm nghìn homestay chỉ vài GB |

::::deep[Chi tiết từng lựa chọn: dynamic mapping, tiền tệ, images, kích thước shard]
- **`strict`** từ chối field lạ bằng `strict_dynamic_mapping_exception`. Số tối ưu cho `range`, nên id tra chính xác để `keyword`.
- **Dynamic mapping** tiện khi thử nghiệm nhưng hay đoán sai (chuỗi số thành `long`, ngày thành `text`) và sinh hàng nghìn field nếu dữ liệu có key động.
- **Tiền tệ có phần lẻ**: dùng `scaled_float` hoặc lưu đơn vị nhỏ nhất dạng `long`. `scaled_float` lưu thành số nguyên sau khi nhân `scaling_factor`, nén tốt hơn `float` và không có sai số nhị phân khi so sánh.
- **`images`**: truy vấn lên field này bị từ chối: "Cannot search on field [images] since it is not indexed nor has doc values".
- **Shard**: tài liệu của Elastic khuyên mỗi shard 10–50 GB và dưới khoảng 200 triệu document. Nhiều shard nhỏ làm mỗi truy vấn phải hỏi nhiều shard và tốn heap cho metadata.
::::

### Range field: dùng cho khoảng, không cho một con số

**Ý chính:** range field lưu một khoảng (giá theo mùa, khung giờ, dải IP); một con số như giá trung bình phải là kiểu số.

::::deep[Thí nghiệm `price_range` (`long_range`) với ba homestay]
Dữ liệu: h1 700k–1,2tr, h2 500k–650k, h3 3tr–5tr.

| Truy vấn trên `price_range` | Kết quả |
| --- | --- |
| `range` 550k–800k, `relation: intersects` (khoảng giá giao với ngân sách) | h1, h2 |
| `range` 400k–1,3tr, `relation: within` (khoảng giá nằm trọn trong ngân sách) | h1, h2 |
| `sort` theo `price_range` | giá trị sort là chuỗi byte vô nghĩa |
| `sort` theo `nightly_price` | 600000, 850000, 3500000 |

Tài liệu hiện tại ghi rằng sort trên range field bị từ chối với lỗi 400.
::::

:::pitfall[`float_range` cho một giá trị đơn làm hỏng sort và aggregation]{level=mid}
Trên Elasticsearch 8.15, sort theo range field trả chuỗi byte nội bộ, sai thứ tự; aggregation chỉ còn `histogram` và `cardinality`. Giá một con số dùng `long` (VND) hoặc `scaled_float`, khoảng giá để field range riêng.
:::

### Object và nested

**Ý chính:** Lucene không có object lồng nhau, `object` bị làm phẳng; mảng object mất liên kết giữa các field cùng phần tử.

Phòng `[{bed: double, guests: 2}, {bed: single, guests: 1}]`, hỏi "giường đôi cho 1 khách?":

```json
// object: bị làm phẳng thành rooms_flat.bed = [double, single], rooms_flat.guests = [2, 1]
{ "query": { "bool": { "filter": [
  { "term": { "rooms_flat.bed": "double" } },
  { "term": { "rooms_flat.guests": 1 } } ] } } }
→ h1   (sai: không có phòng nào là giường đôi cho 1 khách)

// nested: mỗi phần tử là một document ẩn riêng
{ "query": { "nested": { "path": "rooms", "query": { "bool": { "filter": [
  { "term": { "rooms.bed": "double" } },
  { "term": { "rooms.guests": 1 } } ] } } } } }
→ (không có kết quả, đúng)
```

:::pitfall[Mảng object kiểu `object` trả kết quả sai khi lọc nhiều điều kiện trên cùng một phần tử]{level=mid}
Điều kiện khớp chéo giữa hai phần tử. Dùng `nested`, đổi lại mỗi phần tử là một document ẩn (100 phòng thành 101 document); object đơn như `host` cứ để `object`.
:::

::::deep[Giới hạn nested và chọn cách lưu dữ liệu con]
Dữ liệu thí nghiệm lưu dạng object (`rooms_flat`) và dạng `nested` (`rooms`). Mỗi phần tử nested là một document Lucene ẩn nên truy vấn chậm hơn. Giới hạn mặc định: 10.000 object nested mỗi document và 100 field nested mỗi index.

:::tradeoff[Nested, denormalize hay tách index riêng cho dữ liệu con]{level=senior}
- **`nested`**: đúng theo từng phần tử, dữ liệu con đi cùng cha. Nhưng sửa một phần tử là reindex cả document cha và mọi document ẩn; không hợp cho dữ liệu con đổi thường xuyên hoặc rất nhiều (review, lịch giá theo ngày).
- **Denormalize thành field phẳng**: tính sẵn thứ cần lọc (`has_double_bed_for_two: true`, `max_room_guests: 2`). Nhanh nhất, nhưng mỗi kiểu lọc mới là một field mới, phải tính lại khi đổi logic.
- **Index riêng** (index `reviews` có `homestay_id`): cập nhật độc lập, không giới hạn số lượng; đổi lại phải truy vấn hai lần hoặc dùng `join` field (parent-child, chậm hơn nữa).
- Homestay: phòng ít, ít đổi → `nested` hoặc field tính sẵn. Review nhiều, thêm liên tục → index riêng, homestay chỉ giữ `rating` và `review_count`.
:::
::::

## 6. Truy vấn tìm kiếm

**Ý chính:** chỉ văn bản cần xếp hạng nằm trong `must`; điều kiện có/không (thành phố, số khách, tiện ích, bán kính) vào `filter`, không tính điểm và được cache.

```json
GET homestays/_search
{
  "query": {
    "bool": {
      "must": [
        { "match": { "name": { "query": "nhà gỗ" } } }
      ],
      "filter": [
        { "term":  { "city": "Đà Lạt" } },
        { "range": { "max_guests": { "gte": 2 } } },
        { "terms": { "amenities": ["wifi"] } },
        { "geo_distance": { "distance": "5km", "location": { "lat": 11.9416, "lon": 108.4383 } } }
      ]
    }
  },
  "sort": [
    { "_geo_distance": { "location": { "lat": 11.9416, "lon": 108.4383 }, "order": "asc", "unit": "m" } }
  ]
}
```

Kết quả: h1, sort 2.180 m.

`must` chấm điểm BM25, `filter` cache theo segment, `geo_distance` dùng BKD tree, facet đọc doc values.

:::pitfall[Sort hay aggregate trên field `text` bị từ chối]{level=junior}
Lỗi "Fielddata is disabled on [name]... Please use a keyword field instead". `fielddata: true` dựng cột **trên heap**, tốn bộ nhớ, sort theo token; hãy sort theo `name.raw`.
:::

::::deep[Cơ chế từng phần truy vấn và phân trang sâu]
- `must` tính điểm bằng BM25 (công thức chấm độ liên quan theo tần suất term); `filter` chỉ trả có/không.
- `term` trên `city` khớp vì normalizer `lower` biến cả "Đà Lạt" trong truy vấn và "da lat" trong dữ liệu thành `da lat`.
- Facet: `terms` theo `type` ra `apartment 1, cabin 1, villa 1`, `avg` của `nightly_price` là 1.650.000.
- `geo_distance` dùng BKD tree của `geo_point`, tính trên mặt cầu, nên không bị méo như đo trong hệ toạ độ Web Mercator (SRID 3857) với PostGIS.

:::pitfall[`from` + `size` không phân trang sâu được quá 10.000 kết quả]{level=mid}
Để trả `from=9990, size=10`, mỗi shard phải lấy 10.000 kết quả đầu gửi về node điều phối, rồi bỏ 9.990 cái. Vì vậy `index.max_result_window` mặc định là 10.000, vượt quá bị từ chối.

Với "tải thêm" hay duyệt nhiều kết quả, dùng `search_after` với giá trị sort duy nhất (thêm `homestay_id` làm tie-breaker). Kèm point-in-time (PIT, ảnh chụp cố định của index) để kết quả không xê dịch giữa các trang. Cùng ý tưởng với keyset pagination trong SQL.
:::
::::

### Phòng trống theo ngày không nên nằm trong ES

**Ý chính:** ES lọc ứng viên và trả vài trăm id; PostgreSQL kiểm tra phòng trống theo ngày cho các id đó và khoá phòng khi đặt.

Lịch `homestay_availability` (mỗi đêm một dòng) đổi mỗi lần đặt, mỗi lần là reindex.

::::deep[Đưa một phần lịch vào ES]
Một cách hay gặp là join bảng `homestay_availability` để lấy homestay còn trống mọi đêm; với `nested`, mỗi thay đổi lịch là reindex cả cây. Có thể đưa vào ES các khoảng ngày đã kín dạng `date_range` để lọc bớt, miễn bước kiểm tra cuối ở database.
::::

## 7. Đồng bộ dữ liệu từ PostgreSQL

**Ý chính:** PostgreSQL là nguồn sự thật; tránh ghi đôi, dùng outbox hoặc CDC, ghi vào ES an toàn khi lặp hay sai thứ tự.

| Cách | Vấn đề |
| --- | --- |
| Ghi đôi (dual write) | Một bên lỗi là lệch vĩnh viễn; có thể ghi ES sai thứ tự |
| Outbox | Trễ thêm chút, cần worker |
| CDC (change data capture) | Thêm Kafka và Debezium phải vận hành |

Ghi idempotent bằng `homestay_id` làm `_id`; kèm `?version=17&version_type=external` để sự kiện cũ đến muộn không đè bản mới.

::::deep[Cách từng luồng đồng bộ chạy và external version]
- **Ghi đôi**: service ghi DB rồi gọi ES; DB commit mà ES lỗi (hoặc ngược lại), hoặc hai request đồng thời ghi sai thứ tự.
- **Outbox**: cùng transaction ghi DB và một dòng outbox; worker đọc outbox gửi sang ES.
- **CDC**: Debezium đọc WAL của PostgreSQL, đẩy sự kiện qua Kafka, consumer ghi ES.
- `_id` cố định: ghi lại bao nhiêu lần cũng ra cùng một document.
- External version là version của dòng trong DB; ES từ chối bản có version nhỏ hơn hoặc bằng bản đang có.
- Đã thử: ghi version 17 xong, ghi 16 hoặc ghi lại 17 đều nhận `version_conflict_engine_exception`. Consumer coi là "đã có bản mới hơn" và bỏ qua, không retry.
::::

:::tradeoff[Đổi mapping: reindex sang index mới qua alias thay vì sửa tại chỗ]{level=mid}
Kiểu field đã có và số primary shard không đổi được, nên luôn đọc ghi qua **alias** (`homestays` → `homestays_v1`).

| Bước | Làm |
| --- | --- |
| 1 | Tạo `homestays_v2` |
| 2 | Reindex (`_reindex` hoặc nạp lại từ DB), đồng bộ ghi cả hai |
| 3 | Đổi alias nguyên tử bằng `_aliases` |
| 4 | Xoá `v1` khi đã chắc |
:::

::::deep[Đổi kiểu field và nạp lần đầu hàng triệu document bằng `_bulk`]
Không đổi được tại chỗ ví dụ từ `object` sang `nested`, hoặc đổi analyzer. Bước 3 đổi alias sang `v2`. Không có alias thì đổi tên index là đổi code mọi nơi và có downtime.

Khi nạp lần đầu (như một script sinh dữ liệu), tài liệu của Elastic khuyên:

- Dùng `_bulk` với lô vài MB đến vài chục MB, tăng dần kích thước tới khi throughput không tăng nữa.
- Đặt `refresh_interval: -1` và `number_of_replicas: 0` trong lúc nạp, rồi trả lại sau.
- Để ES tự sinh id nếu không cần id cố định (bỏ qua bước kiểm tra trùng id).
- Gặp `429` thì lùi lại với exponential backoff.
::::

## Bài tập

### Bài 1: Mapping cho review

Đề: thêm tính năng review: mỗi review có người viết, số sao 1–5, nội dung tiếng Việt, ngày viết. Cần tìm review theo nội dung, lọc theo số sao, và hiển thị điểm trung bình trên trang tìm kiếm homestay. Thiết kế mapping.

::::deep[Lời giải Bài 1: index riêng `reviews_v1`]
Dùng index riêng `reviews_v1` (alias `reviews`), không nhét vào homestay dạng `nested` vì review nhiều và thêm liên tục:

```json
PUT reviews_v1
{
  "settings": { "analysis": { "analyzer": {
    "vi_folded": { "type": "custom", "tokenizer": "standard", "filter": ["lowercase", "asciifolding"] } } } },
  "mappings": { "dynamic": "strict", "properties": {
    "review_id":   { "type": "keyword" },
    "homestay_id": { "type": "keyword" },
    "author_id":   { "type": "keyword" },
    "stars":       { "type": "byte" },
    "content":     { "type": "text", "analyzer": "standard",
                     "fields": { "folded": { "type": "text", "analyzer": "vi_folded" } } },
    "created_at":  { "type": "date" } } }
}
```

Điểm trung bình và số review tính trong PostgreSQL (hoặc bằng aggregation định kỳ) rồi ghi vào `rating`, `review_count` của document homestay, để trang tìm kiếm không phải truy vấn sang index review. `content` giữ dấu để xếp hạng chính xác, `content.folded` bỏ dấu cho người gõ không dấu. Đã chạy: `multi_match` "chu nha than thien" trên `["content^2", "content.folded"]` tìm ra review "Phòng sạch, chủ nhà thân thiện".
::::

### Bài 2: giải thích vì sao homestay này lọt vào kết quả

Đề: truy vấn "homestay có phòng cho 4 khách với giường đôi" trả về một homestay chỉ có hai phòng: `{bed: double, guests: 2}` và `{bed: bunk, guests: 4}`. Giải thích và sửa.

::::deep[Lời giải Bài 2: object bị làm phẳng]
`rooms` đang là `object`, bị làm phẳng thành `rooms.bed = [double, bunk]` và `rooms.guests = [2, 4]`, nên "bed = double" khớp phần tử đầu và "guests = 4" khớp phần tử sau.

Sửa: đổi `rooms` sang `nested` và dùng truy vấn `nested`. Vì không đổi kiểu field tại chỗ được, tạo `homestays_v2` với mapping mới, reindex, rồi chuyển alias. Nếu chỉ cần đúng kiểu lọc này, có thể tính sẵn field `room_types` kiểu `keyword` chứa `"double:2", "bunk:4"` và lọc `term` trên `"double:4"`.
::::

### Bài 3: Đánh giá một mapping

Đề: cho mapping có `avg_price` kiểu `float_range`, `host` là object chứa mảng `languages`, 2 primary shard cho 200.000 document, `title` kiểu `text` có `fields.keyword`. Chỉ ra vấn đề.

::::deep[Lời giải Bài 3: bốn điểm trong mapping]
- `avg_price` là một số, phải là `scaled_float` hoặc `long` theo đơn vị nhỏ nhất, nếu không thì không sort và aggregate được.
- `host` là object đơn nên `object` là đủ. `languages` là mảng giá trị đơn (`keyword`), không phải mảng object, nên cũng không cần `nested`; `nested` chỉ cần cho mảng object khi truy vấn nhiều field trên cùng phần tử.
- 200.000 document chỉ vài GB: 1 primary shard (cộng replica) hợp với hướng dẫn 10–50 GB mỗi shard.
- `title` với subfield `keyword` là đúng: tìm trên `title`, sort và aggregate trên `title.keyword`.
::::

## Ghi nhớ

- [ ] Mỗi cấu trúc (inverted index, doc values, BKD tree, `_source`) phục vụ truy vấn nào.
- [ ] Vì sao `text` không sort được, sửa bằng multi-field.
- [ ] Tìm không dấu mà vẫn ưu tiên kết quả đúng dấu.
- [ ] Khi nào dùng `nested` thay `object`, và cái giá.
- [ ] Đồng bộ PostgreSQL → ES an toàn khi sự kiện lặp hay sai thứ tự.
- [ ] Đổi mapping trên production không downtime.

Đọc thêm cho thời AI: [Tìm kiếm lai: full-text, vector và rerank](/posts/tim-kiem-lai-full-text-vector-rerank), ghép BM25 với vector bằng RRF, trong PostgreSQL hoặc bằng retriever `rrf`.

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
