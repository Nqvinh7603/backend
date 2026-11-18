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

Trang tìm homestay cần: gõ "nha go da lat" không dấu vẫn ra "Nhà gỗ Đà Lạt", lọc theo số khách, tiện ích, giá, trong bán kính 5 km quanh một điểm, sắp theo khoảng cách hoặc độ liên quan, và trả kết quả trong vài chục mili giây. PostgreSQL làm được một phần (`ILIKE` với `pg_trgm`, full-text search, PostGIS), nhưng khi dữ liệu và kiểu truy vấn tăng lên, một search engine như **Elasticsearch** (ES) là công cụ đúng việc hơn.

Bài này đi từ sơ đồ "ES lưu document thế nào" trong dự án homestay của khoá học, giải thích từng cấu trúc trên đĩa và nó phục vụ loại truy vấn nào, rồi thiết kế lại mapping cho homestay và sửa vài chỗ chưa đúng trong mapping gốc. Mọi mapping và truy vấn trong bài mình đã chạy trên Elasticsearch 8.15.3 (single node, Docker).

Nên đọc trước: [Thực hành EXPLAIN ANALYZE trên PostgreSQL](/posts/explain-analyze-postgres-thuc-hanh) (phần `LIKE` và `pg_trgm`), để thấy giới hạn của tìm kiếm văn bản trong database quan hệ.

## 1. Khi nào cần Elasticsearch

:::tradeoff[Tìm kiếm bằng PostgreSQL hay thêm Elasticsearch]{level=mid}
- **PostgreSQL** (`tsvector` + GIN, `pg_trgm`, PostGIS): không thêm hệ thống, dữ liệu luôn nhất quán trong cùng transaction, đủ tốt cho vài triệu dòng với truy vấn đơn giản. Yếu ở: chấm điểm độ liên quan (BM25, boost theo trường), analyzer cho nhiều ngôn ngữ, gợi ý khi gõ, sửa lỗi chính tả, aggregation nhiều chiều cho bộ lọc (facet) trên dữ liệu lớn.
- **Elasticsearch**: chuyên cho full-text, facet, geo, chịu tải đọc lớn bằng cách thêm replica. Chi phí: một cụm phải vận hành (heap, shard, nâng cấp), dữ liệu là bản sao **trễ** so với DB (thường vài giây), phải tự viết luồng đồng bộ và xử lý khi lệch.
- Quy tắc của mình: bắt đầu với PostgreSQL; chuyển sang ES khi cần chấm điểm, facet hay ngôn ngữ mà PostgreSQL làm vất vả, hoặc khi tải tìm kiếm bắt đầu ảnh hưởng tới database giao dịch. ES không bao giờ là nguồn sự thật cho dữ liệu cần nhất quán như phòng còn trống hay tiền.
:::

## 2. Các khái niệm

- **Index**: tập document cùng mapping, gần giống một bảng. **Document**: một JSON, gần giống một dòng.
- **Mapping**: kiểu dữ liệu của từng field và cách nó được đánh chỉ mục, gần giống schema.
- **Shard**: index được chia thành các primary shard, mỗi shard là một index Lucene độc lập. Số primary shard cố định lúc tạo index.
- **Replica**: bản sao của primary shard ở node khác, vừa chịu lỗi vừa phục vụ đọc.
- **Segment**: mỗi shard gồm nhiều segment bất biến. Document mới vào bộ đệm trong RAM; lần **refresh** ghi bộ đệm thành segment mới và mở ra cho tìm kiếm. Mặc định refresh mỗi giây, nhưng chỉ với index có request tìm kiếm trong 30 giây gần nhất. Đó là lý do ES gọi là **near real-time**: ghi xong chưa tìm thấy ngay.
- **Translog**: nhật ký ghi để không mất dữ liệu chưa được flush xuống đĩa khi node chết.
- Segment bị xoá hay cập nhật chỉ được đánh dấu; các segment nhỏ được **merge** dần ở nền.

:::pitfall[Gọi `?refresh=true` sau mỗi lần ghi để "tìm thấy ngay" làm sập hiệu năng ghi]{level=mid}
Mỗi refresh tạo một segment nhỏ; refresh sau từng document tạo hàng nghìn segment, merge chạy liên tục và throughput ghi giảm mạnh. Nếu một request thật sự cần đọc lại cái vừa ghi (ví dụ trang admin sau khi lưu), dùng `?refresh=wait_for` để chờ lần refresh định kỳ kế tiếp thay vì ép refresh. Tốt hơn nữa: trả dữ liệu vừa ghi từ DB hoặc từ chính response, đừng tìm lại qua ES.
:::

## 3. Một document đi vào đâu

Sơ đồ trong dự án khoá học tách một document thành các phần theo kiểu field. Vẽ lại:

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

| Cấu trúc | Lưu gì | Phục vụ | Field có mặc định |
| --- | --- | --- | --- |
| Inverted index (`.tim`, `.tip`, `.doc`, `.pos`) | term → danh sách document, vị trí | `match`, `term`, `match_phrase` | text, keyword |
| BKD tree (`.kdd`, `.kdi`, `.kdm`) | điểm nhiều chiều | `range` trên số và ngày, `geo_distance`, `geo_bounding_box` | số, date, ip, geo_point |
| Doc values (`.dvd`, `.dvm`) | document → giá trị, theo cột | sort, aggregation, script | mọi kiểu trừ text |
| Stored fields `_source` (`.fdt`, `.fdx`) | JSON gốc, nén | trả về kết quả, reindex | mọi document |

**Inverted index** giống mục lục cuối sách: với mỗi từ, danh sách trang có từ đó. Tìm "đà lạt" là tra hai term và giao hai danh sách, không cần quét document nào. Nó trả lời "document nào chứa term X" rất nhanh, nhưng không trả lời được "document 42 có giá bao nhiêu" (phải duyệt toàn bộ term).

**Doc values** giải câu hỏi ngược lại: cho document, lấy giá trị của field, sắp theo cột trên đĩa. Sort theo giá, đếm số homestay theo loại, tính giá trung bình đều đọc doc values. Field `text` không có doc values theo mặc định, nên không sort hay aggregate được (mục 5).

## 4. Analyzer: biến văn bản thành term

Analyzer có ba bước:

1. **Character filter** (0 hoặc nhiều): sửa chuỗi ký tự, ví dụ bỏ thẻ HTML, thay `&` bằng `và`.
2. **Tokenizer** (đúng 1): cắt thành token và ghi vị trí. `standard` cắt theo quy tắc Unicode word boundary.
3. **Token filter** (0 hoặc nhiều): sửa token, ví dụ chữ thường, bỏ dấu, bỏ stop word, thêm từ đồng nghĩa, stemming.

Analyzer `standard` mặc định chỉ có tokenizer `standard` và filter `lowercase`. Với tiếng Việt, nó giữ dấu, nên người gõ không dấu sẽ không tìm thấy. Mình chạy `_analyze` trên cùng một câu:

```json
POST homestays_v1/_analyze
{ "analyzer": "standard", "text": "Nhà gỗ Đà Lạt, view đồi thông!" }
→ ["nhà", "gỗ", "đà", "lạt", "view", "đồi", "thông"]

POST homestays_v1/_analyze
{ "analyzer": "vi_folded", "text": "Nhà gỗ Đà Lạt, view đồi thông!" }
→ ["nha", "go", "da", "lat", "view", "doi", "thong"]
```

`vi_folded` là analyzer tự định nghĩa: tokenizer `standard` + `lowercase` + `asciifolding`. `asciifolding` đổi ký tự có dấu về ASCII, kể cả `đ` → `d`. Nhờ đó "nha go da lat" khớp "Nhà gỗ Đà Lạt": truy vấn này trả về h1 với điểm 2.647 và h2 ("Căn hộ trung tâm Đà Lạt") với điểm 0.918.

Analyzer áp dụng **cả lúc index lẫn lúc tìm**: chuỗi tìm kiếm cũng đi qua cùng analyzer (hoặc `search_analyzer` nếu khai báo riêng). Nếu hai bên khác nhau, term không gặp nhau.

:::pitfall[Bỏ dấu hoàn toàn làm các từ tiếng Việt khác nghĩa trùng nhau]{level=mid}
Với `asciifolding`, "bàn", "bán", "bạn" đều thành `ban`; "Đà Lạt" và "da lát" trùng nhau. Tìm không dấu thì tiện, nhưng kết quả có dấu đúng nên xếp trên. Cách làm hay dùng: multi-field, một field con giữ dấu (`standard`) và một field con bỏ dấu (`vi_folded`), truy vấn `multi_match` cả hai với boost cao hơn cho field giữ dấu. Tokenizer `standard` cũng cắt theo âm tiết, không hiểu từ ghép ("Đà Lạt" là hai token), nên dùng `match_phrase` hoặc `shingle` khi cần thứ tự; các plugin tách từ tiếng Việt là plugin cộng đồng, không phải của Elastic, cần cân nhắc khi nâng cấp version.
:::

**Normalizer** là phiên bản cho `keyword`: không cắt token, chỉ áp các filter cho từng ký tự như `lowercase`, `asciifolding`. Nó giúp `term` trên `city` khớp dù dữ liệu ghi "Đà Lạt" hay "da lat".

## 5. Thiết kế mapping cho homestay

Mapping gốc trong dự án khoá học đúng hướng ở nhiều chỗ (text có subfield keyword, normalizer cho loại phòng, `geo_point`, ảnh `index: false`, mẹo nạp dữ liệu hàng loạt), nhưng có ba chỗ cần sửa: giá trung bình dùng `float_range`, `host` là object trong khi các mảng object cần `nested`, và cấu hình 2 shard cho một index nhỏ. Bản mình viết lại và đã chạy:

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

Giải thích từng lựa chọn:

- `"dynamic": "strict"`: document có field lạ bị từ chối (`strict_dynamic_mapping_exception`) thay vì ES tự đoán kiểu. Dynamic mapping tiện khi thử nghiệm nhưng hay đoán sai (chuỗi số thành `long`, ngày thành `text`) và sinh ra hàng nghìn field nếu dữ liệu có key động.
- `homestay_id` là `keyword`, không phải số: id chỉ dùng tra cứu chính xác, `term` trên `keyword` thường nhanh hơn trên số (số được tối ưu cho `range`).
- `name` là `text` để tìm, kèm `name.raw` là `keyword` để sort theo tên và để aggregate.
- `nightly_price` là `long` vì VND không có phần lẻ. Tiền tệ có phần lẻ thì dùng `scaled_float` (lưu thành số nguyên sau khi nhân `scaling_factor`, nén tốt hơn `float` và không có sai số kiểu nhị phân khi so sánh) hoặc lưu đơn vị nhỏ nhất dạng `long`.
- `rating` là `scaled_float` với `scaling_factor: 100`: 4.87 lưu thành 487.
- `images` chỉ cần trả về, không tìm hay sort: `index: false` và `doc_values: false`, nó chỉ nằm trong `_source`. Truy vấn lên field này bị từ chối: "Cannot search on field [images] since it is not indexed nor has doc values".
- `number_of_shards: 1`: tài liệu của Elastic khuyên shard 10–50 GB và dưới khoảng 200 triệu document. Vài trăm nghìn homestay chỉ vài GB, một shard là đủ; nhiều shard nhỏ làm mỗi truy vấn phải hỏi nhiều shard và tốn heap cho metadata.

### Range field: dùng cho khoảng, không cho một con số

Mapping gốc khai báo giá trung bình bằng `float_range`. Range field lưu **một khoảng** (cận dưới, cận trên), dùng khi bản thân dữ liệu là một khoảng: khoảng giá của một homestay qua các mùa, khung giờ mở cửa, dải IP. Một con số như giá trung bình phải là kiểu số.

Mình thử field `price_range` (`long_range`) với ba homestay: h1 700k–1,2tr, h2 500k–650k, h3 3tr–5tr:

| Truy vấn trên `price_range` | Kết quả |
| --- | --- |
| `range` 550k–800k, `relation: intersects` (khoảng giá giao với ngân sách) | h1, h2 |
| `range` 400k–1,3tr, `relation: within` (khoảng giá nằm trọn trong ngân sách) | h1, h2 |
| `sort` theo `price_range` | giá trị sort là chuỗi byte vô nghĩa |
| `sort` theo `nightly_price` | 600000, 850000, 3500000 |

:::pitfall[`float_range` cho một giá trị đơn làm hỏng sort và aggregation]{level=mid}
Range field lưu một khoảng, nên chỉ hợp khi dữ liệu là khoảng (giá thấp nhất và cao nhất theo mùa, khung giờ). Lưu "giá trung bình" bằng `float_range` thì không sort được: trên Elasticsearch 8.15 mình sort theo range field và nhận về giá trị sort là chuỗi byte nội bộ, thứ tự không phản ánh giá; tài liệu hiện tại ghi rằng sort trên range field bị từ chối với lỗi 400. Aggregation cũng chỉ còn `histogram` và `cardinality`. Giá một con số dùng `long` (VND) hoặc `scaled_float`; nếu cần cả khoảng giá thì thêm một field range riêng bên cạnh.
:::

### Object và nested

ES không có khái niệm object lồng trong một document Lucene: object bị **làm phẳng** thành các field có dấu chấm. Với một object đơn như `host`, điều đó không sao. Với **mảng object**, liên kết giữa các field của cùng một phần tử bị mất.

Mình thử với cùng dữ liệu phòng `[{bed: double, guests: 2}, {bed: single, guests: 1}]`, lưu một lần dạng object (`rooms_flat`) và một lần dạng `nested` (`rooms`), rồi hỏi "có phòng giường đôi cho 1 khách không":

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
Kiểu `object` làm phẳng mảng thành các mảng giá trị riêng cho từng field (`rooms.bed = [double, single]`, `rooms.guests = [2, 1]`), nên điều kiện "bed = double và guests = 1" khớp chéo giữa hai phần tử khác nhau. Dùng `nested` khi cần truy vấn nhiều field trên cùng một phần tử. Đổi lại, mỗi phần tử nested là một document Lucene ẩn (một homestay 100 phòng thành 101 document), truy vấn `nested` chậm hơn, và có giới hạn mặc định 10.000 object nested mỗi document, 100 field nested mỗi index. Object đơn (không phải mảng) như `host` thì cứ dùng `object`.
:::

:::tradeoff[Nested, denormalize hay tách index riêng cho dữ liệu con]{level=senior}
- **`nested`**: truy vấn đúng theo từng phần tử, dữ liệu con đi cùng document cha. Nhưng cập nhật một phần tử là reindex cả document cha và mọi document ẩn của nó; không hợp cho dữ liệu con thay đổi thường xuyên hoặc rất nhiều (review, lịch giá theo ngày).
- **Denormalize thành field phẳng**: tính sẵn những gì cần lọc (`has_double_bed_for_two: true`, `max_room_guests: 2`). Truy vấn nhanh nhất, nhưng mỗi kiểu lọc mới là một field mới và phải tính lại khi đổi logic.
- **Index riêng** cho dữ liệu con (index `reviews` có `homestay_id`): cập nhật độc lập, số lượng không giới hạn; đổi lại phải truy vấn hai lần hoặc dùng `join` field (parent-child, chậm hơn nữa).
- Với homestay: phòng ít, ít đổi → `nested` hoặc field tính sẵn. Review nhiều và thêm liên tục → index riêng, document homestay chỉ giữ `rating` và `review_count`.
:::

## 6. Truy vấn tìm kiếm

Truy vấn chính của trang tìm kiếm, mình đã chạy:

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

Kết quả: h1 với giá trị sort 2.180 m. Vài điểm:

- `must` tham gia tính điểm (BM25); `filter` chỉ trả có/không, **không tính điểm và được cache** theo segment. Mọi điều kiện không liên quan tới độ liên quan (thành phố, số khách, tiện ích, bán kính) nên nằm trong `filter`.
- `term` trên `city` khớp vì normalizer `lower` biến cả "Đà Lạt" trong truy vấn và "da lat" trong dữ liệu thành `da lat`.
- `geo_distance` dùng BKD tree của `geo_point`, tính theo khoảng cách trên mặt cầu, nên không bị méo như khi đo khoảng cách trong hệ toạ độ Web Mercator (SRID 3857) ở dự án PostGIS gốc.
- Aggregation cho bộ lọc bên trái (facet) chạy trên doc values: `terms` theo `type` cho ra `apartment 1, cabin 1, villa 1`, `avg` của `nightly_price` là 1.650.000.

:::pitfall[Sort hay aggregate trên field `text` bị từ chối]{level=junior}
Field `text` không có doc values theo mặc định. Mình sort theo `name` và nhận lỗi "Fielddata is disabled on [name]... Please use a keyword field instead". Bật `fielddata: true` sẽ dựng dữ liệu theo cột từ inverted index **trên heap**, rất tốn bộ nhớ và sort theo từng token chứ không theo cả chuỗi. Cách đúng: multi-field `name.raw` kiểu `keyword` và sort theo `name.raw`.
:::

:::pitfall[`from` + `size` không phân trang sâu được quá 10.000 kết quả]{level=mid}
Để trả trang `from=9990, size=10`, mỗi shard phải lấy 10.000 kết quả đầu, gửi về node điều phối để trộn và bỏ 9.990 cái. Vì vậy `index.max_result_window` mặc định là 10.000 và truy vấn vượt quá bị từ chối. Với "tải thêm" hay lặp qua nhiều kết quả, dùng `search_after` với một giá trị sort duy nhất (thêm `homestay_id` làm tie-breaker) cộng point-in-time (PIT) để kết quả không xê dịch giữa các trang. Đây là cùng ý tưởng với keyset pagination trong SQL.
:::

### Phòng trống theo ngày không nên nằm trong ES

Truy vấn tìm kiếm của dự án gốc trên PostgreSQL join bảng `homestay_availability` (mỗi đêm một dòng) để chỉ lấy homestay còn trống mọi đêm. Đưa lịch trống vào ES nghe hợp lý, nhưng lịch thay đổi mỗi lần có người đặt, và mỗi thay đổi là reindex document (với `nested` là reindex cả cây). Cách hay dùng: ES lọc ứng viên theo văn bản, vị trí, tiện ích, số khách và trả về vài trăm id; PostgreSQL kiểm tra trống theo ngày cho chính các id đó và là nơi khoá phòng khi đặt. Có thể đưa vào ES một thông tin thô hơn (ví dụ các khoảng ngày đã kín dưới dạng `date_range`) để lọc bớt, miễn là bước kiểm tra cuối cùng ở database.

## 7. Đồng bộ dữ liệu từ PostgreSQL

PostgreSQL là nguồn sự thật, ES là bản sao để tìm kiếm. Có ba cách:

| Cách | Mô tả | Vấn đề |
| --- | --- | --- |
| Ghi đôi (dual write) | service ghi DB rồi gọi ES | DB commit mà ES lỗi (hoặc ngược lại) là lệch vĩnh viễn; hai request đồng thời có thể ghi ES sai thứ tự |
| Outbox | cùng transaction ghi DB và một dòng outbox; worker đọc outbox gửi sang ES | trễ thêm một chút, cần worker |
| CDC | Debezium đọc WAL của PostgreSQL, đẩy sự kiện qua Kafka, consumer ghi ES | thêm Kafka và Debezium phải vận hành |

Dù dùng cách nào, hai kỹ thuật làm cho việc ghi vào ES an toàn khi bị lặp hoặc sai thứ tự:

- **Ghi idempotent**: dùng chính `homestay_id` làm `_id` của document, ghi lại bao nhiêu lần cũng ra cùng một document.
- **External version**: ghi kèm `version` của dòng trong DB (`?version=17&version_type=external`). ES từ chối bản có version nhỏ hơn hoặc bằng bản đang có, nên sự kiện cũ đến muộn không ghi đè dữ liệu mới. Mình đã thử: ghi version 17 thành công, sau đó ghi version 16 hoặc ghi lại 17 đều nhận `version_conflict_engine_exception`; consumer coi lỗi này là "đã có bản mới hơn" và bỏ qua, không retry.

:::tradeoff[Đổi mapping: reindex sang index mới qua alias thay vì sửa tại chỗ]{level=mid}
Kiểu của một field đã có không đổi được (từ `object` sang `nested`, đổi analyzer), và số primary shard cố định. Cách làm: luôn để ứng dụng đọc ghi qua **alias** (`homestays` → `homestays_v1`). Khi đổi mapping, tạo `homestays_v2`, reindex (API `_reindex` hoặc chạy lại luồng nạp từ DB), cho luồng đồng bộ ghi vào cả hai trong lúc chuyển, rồi đổi alias sang `v2` trong một thao tác nguyên tử `_aliases` và xoá `v1` sau khi chắc chắn. Không có alias thì đổi tên index là đổi code ở mọi nơi và có downtime.
:::

Khi nạp lần đầu hàng triệu document (như script sinh dữ liệu của khoá học), tài liệu của Elastic khuyên: dùng `_bulk` với lô vài MB đến vài chục MB và tăng dần kích thước tới khi throughput không tăng nữa; đặt `refresh_interval: -1` và `number_of_replicas: 0` trong lúc nạp rồi trả lại sau; để ES tự sinh id nếu không cần id cố định (bỏ qua bước kiểm tra trùng id); và khi gặp `429` thì lùi lại với exponential backoff.

## Bài tập

### Bài 1: Mapping cho review

Đề: thêm tính năng review: mỗi review có người viết, số sao 1–5, nội dung tiếng Việt, ngày viết. Cần tìm review theo nội dung, lọc theo số sao, và hiển thị điểm trung bình trên trang tìm kiếm homestay. Thiết kế mapping.

Giải: dùng index riêng `reviews_v1` (alias `reviews`), không nhét vào homestay dưới dạng `nested` vì review nhiều và thêm liên tục:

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

Điểm trung bình và số review được tính trong PostgreSQL (hoặc bằng aggregation định kỳ) rồi ghi vào `rating`, `review_count` của document homestay, để trang tìm kiếm không phải truy vấn sang index review. `content` giữ dấu để xếp hạng chính xác, field con `content.folded` bỏ dấu để người gõ không dấu vẫn tìm được. Mình đã chạy: `multi_match` "chu nha than thien" trên `["content^2", "content.folded"]` tìm ra review "Phòng sạch, chủ nhà thân thiện".

### Bài 2: Vì sao homestay này lọt vào kết quả?

Đề: truy vấn "homestay có phòng cho 4 khách với giường đôi" trả về một homestay chỉ có hai phòng: `{bed: double, guests: 2}` và `{bed: bunk, guests: 4}`. Giải thích và sửa.

Giải: `rooms` đang là `object`, bị làm phẳng thành `rooms.bed = [double, bunk]` và `rooms.guests = [2, 4]`, nên "bed = double" khớp phần tử đầu và "guests = 4" khớp phần tử sau. Sửa: đổi `rooms` sang `nested` và dùng truy vấn `nested`. Vì không đổi kiểu field tại chỗ được, tạo index `homestays_v2` với mapping mới, reindex, rồi chuyển alias. Nếu chỉ cần đúng một kiểu lọc này, có thể tính sẵn field `room_types` dạng `"double:2", "bunk:4"` kiểu `keyword` và lọc `term` trên `"double:4"`.

### Bài 3: Đánh giá mapping gốc

Đề: cho mapping có `avg_price` kiểu `float_range`, `host` là object chứa mảng `languages`, 2 primary shard cho 200.000 document, `title` kiểu `text` có `fields.keyword`. Chỉ ra vấn đề.

Giải: `avg_price` là một số, phải là `scaled_float` hoặc `long` theo đơn vị nhỏ nhất, nếu không thì không sort và aggregate được. `host` là một object đơn nên `object` là đủ; `languages` là mảng giá trị đơn (`keyword`), không phải mảng object, nên cũng không cần `nested`; `nested` chỉ cần cho mảng object khi truy vấn nhiều field trên cùng phần tử. 200.000 document chỉ vài GB, 1 primary shard (cộng replica) là hợp với hướng dẫn 10–50 GB mỗi shard. `title` với subfield `keyword` là đúng: tìm trên `title`, sort và aggregate trên `title.keyword`.

## Câu hỏi phỏng vấn

### Junior

:::interview[Inverted index là gì?]{level=junior}
Là cấu trúc ánh xạ mỗi term tới danh sách document chứa nó (kèm vị trí), giống mục lục cuối sách. Tìm một từ là tra term rồi lấy danh sách, không phải quét mọi document, nên full-text search nhanh. Nó không hợp để hỏi "document này có giá trị gì" (việc đó là của doc values).
:::

:::interview[`text` và `keyword` khác nhau thế nào?]{level=junior}
`text` đi qua analyzer, bị cắt thành token, dùng cho full-text search với `match`. `keyword` giữ nguyên cả chuỗi (có thể qua normalizer), dùng cho lọc chính xác `term`, sort và aggregation. Field cần cả hai thì dùng multi-field: `name` là `text` và `name.raw` là `keyword`.
:::

### Mid

:::interview[Analyzer gồm những gì? Làm sao tìm không dấu tiếng Việt?]{level=mid}
Character filter (0 hoặc nhiều) sửa chuỗi, tokenizer (đúng 1) cắt token, token filter (0 hoặc nhiều) sửa token. Để tìm không dấu, dùng analyzer có `lowercase` + `asciifolding` (đổi cả `đ` thành `d`) cho cả lúc index và lúc tìm. Nên giữ thêm một field con có dấu và boost nó để kết quả có dấu đúng xếp trên, vì bỏ dấu làm nhiều từ khác nghĩa trùng nhau.
:::

:::interview[Khi nào dùng `nested` thay vì `object`?]{level=mid}
Khi field là mảng object và cần lọc nhiều điều kiện trên cùng một phần tử. `object` làm phẳng mảng nên các điều kiện khớp chéo giữa các phần tử. `nested` lưu mỗi phần tử thành document ẩn riêng nên đúng, nhưng tốn hơn: thêm document, truy vấn chậm hơn, cập nhật một phần tử là reindex cả document cha, có giới hạn số lượng.
:::

:::interview[`must` và `filter` trong `bool` khác nhau thế nào?]{level=mid}
`must` phải khớp và đóng góp vào điểm liên quan. `filter` phải khớp nhưng không tính điểm, và kết quả được cache theo segment nên nhanh hơn với truy vấn lặp lại. Điều kiện kiểu có/không (thành phố, khoảng giá, bán kính) nên nằm trong `filter`, chỉ phần văn bản cần xếp hạng nằm trong `must`.
:::

:::interview[Vì sao ghi xong mà tìm chưa thấy ngay?]{level=mid}
Document mới nằm trong bộ đệm; chỉ sau refresh (mặc định mỗi giây với index đang được tìm) nó mới thành segment tìm được, nên ES là near real-time. Đừng ép refresh sau mỗi lần ghi vì sẽ tạo rất nhiều segment nhỏ; nếu cần, dùng `refresh=wait_for` cho đúng request đó, hoặc lấy dữ liệu vừa ghi từ DB.
:::

### Senior

:::interview[Đồng bộ dữ liệu từ PostgreSQL sang Elasticsearch thế nào cho đúng?]{level=senior}
Tránh ghi đôi trong service vì DB commit mà ES lỗi là lệch vĩnh viễn và request đồng thời có thể ghi sai thứ tự. Dùng outbox trong cùng transaction hoặc CDC (Debezium đọc WAL qua Kafka). Ghi vào ES idempotent bằng `_id` = khoá chính, kèm `version_type=external` với version của dòng để sự kiện cũ đến muộn bị từ chối. Có job đối soát định kỳ so số lượng hoặc checksum và một luồng reindex toàn bộ từ DB khi cần.
:::

:::interview[Bạn cần đổi analyzer của một field trên index đang chạy production. Làm thế nào?]{level=senior}
Không đổi tại chỗ được. Ứng dụng phải đọc ghi qua alias. Tạo index version mới với mapping mới, reindex từ index cũ hoặc nạp lại từ DB, trong lúc đó luồng đồng bộ ghi cả hai index (hoặc chạy lại phần thay đổi sau thời điểm bắt đầu reindex), kiểm tra số lượng và chất lượng tìm kiếm, rồi đổi alias nguyên tử bằng `_aliases`, giữ index cũ một thời gian để quay lại nếu cần.
:::

:::interview[Chọn số shard cho một index thế nào?]{level=senior}
Theo dung lượng dự kiến: Elastic khuyên mỗi shard 10–50 GB và dưới khoảng 200 triệu document. Index nhỏ dùng 1 primary shard; nhiều shard nhỏ làm mỗi truy vấn phải hỏi nhiều shard và tốn heap cho metadata. Số primary shard cố định lúc tạo, chỉ đổi được bằng split, shrink hoặc reindex, nên với dữ liệu tăng theo thời gian (log, event) dùng index theo thời gian hoặc data stream với rollover thay vì đoán trước. Khả năng chịu tải đọc tăng bằng replica, không phải bằng thêm primary.
:::

:::interview[Phòng trống theo ngày có nên đưa vào Elasticsearch không?]{level=senior}
Không nên làm nguồn quyết định. Lịch trống đổi mỗi lần đặt phòng, mỗi lần đổi là reindex document, và ES trễ vài giây so với DB, nên có thể hiện phòng đã kín. Cách hợp lý: ES lọc ứng viên theo văn bản, vị trí, tiện ích; PostgreSQL kiểm tra trống theo ngày cho các id đó và khoá khi đặt. Có thể đưa thông tin thô vào ES để lọc bớt, nhưng kiểm tra cuối cùng phải ở database.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| inverted index | /ɪnˈvɜːtɪd ˈɪndeks/ | chỉ mục ngược term → document | "Full-text queries hit the inverted index, so they don't scan documents." |
| analyzer | /ˈænəlaɪzə/ | bộ xử lý văn bản thành term | "We use a custom analyzer with ASCII folding for Vietnamese." |
| tokenizer | /ˈtəʊkənaɪzə/ | bộ cắt token | "The standard tokenizer splits Vietnamese by syllable, not by word." |
| doc values | /dɒk ˈvæljuːz/ | dữ liệu lưu theo cột | "Sorting and aggregations read doc values, not the inverted index." |
| mapping | /ˈmæpɪŋ/ | schema của index | "We set the mapping to strict so unknown fields are rejected." |
| shard / replica | /ʃɑːd/ /ˈreplɪkə/ | phân mảnh / bản sao | "We scale reads by adding replicas, not primary shards." |
| near real-time | /nɪə rɪəl taɪm/ | gần thời gian thực | "Elasticsearch is near real-time: new documents show up after the next refresh." |
| relevance score | /ˈreləvəns skɔː/ | điểm liên quan | "Filters don't affect the relevance score, and they're cached." |
| nested document | /ˈnestɪd ˈdɒkjʊmənt/ | document con ẩn | "Each nested object is indexed as a hidden Lucene document." |
| reindex | /riːˈɪndeks/ | đánh chỉ mục lại | "Changing a field type means reindexing into a new index." |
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

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
