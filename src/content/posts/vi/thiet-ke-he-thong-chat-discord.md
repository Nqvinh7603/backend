---
title: "Thiết kế hệ thống chat kiểu Discord: WebSocket gateway, lưu tin nhắn và fan-out cho server lớn"
description: "Lời giải bài tập 'thiết kế hệ thống nhắn tin như Discord': yêu cầu, ước lượng có phép tính, WebSocket gateway, data model tin nhắn trên ScyllaDB theo kênh và bucket thời gian, thứ tự bằng Snowflake, giao tin cho server một triệu thành viên, presence, trạng thái đã đọc, kết nối lại và cách trình bày trong 45 phút."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: system-design
tags: [chat-system, websocket, case-study, scylladb, fan-out, presence]
---

Lời giải của mình cho bài tập tiếp theo sau [news feed](/posts/thiet-ke-news-feed-threads): thiết kế hệ thống nhắn tin kiểu Discord. Khác feed, chat phải giao tin trong vài trăm ms qua kết nối luôn mở, đúng thứ tự từng kênh và lưu lịch sử vô hạn.

:::summary
- Gửi qua REST (có `nonce` để idempotent), nhận qua **WebSocket gateway** luôn mở.
- Quy mô: 10M kết nối đỉnh, 3 tỷ tin/ngày ≈ 35K/giây (đỉnh ~100K), ~1 PB/năm.
- ScyllaDB, partition `(channel_id, bucket)`, clustering `message_id` giảm dần: đọc lịch sử là đọc liền một partition.
- `message_id` là **Snowflake**: duy nhất, sắp theo thời gian, vừa là thứ tự vừa là cursor.
- Fan-out theo **gateway node**, không theo user: 100K người online chỉ thành vài trăm thông điệp nội bộ.
- Giao **ít nhất một lần**, client khử trùng theo `message_id`; mất kết nối thì resume hoặc tải `?after=<id cuối>`.
- Bẫy số 1: partition chỉ theo `channel_id`, kênh sôi động vài năm thành partition hàng GB.

**Hình dung:** gateway là tổng đài giữ máy của hàng triệu người; message service là bưu cục đóng dấu số thứ tự, cất kho, rồi gửi một bản sang mỗi tổng đài có người cần nhận.
:::

::::sheet
### Yêu cầu và con số
Chat cần giao tin trong **< 500 ms**, đúng thứ tự từng kênh, lưu lịch sử vô hạn. Thứ đắt là **số lần giao** và số kết nối luôn mở, không phải số tin ghi.

| Đại lượng | Ước lượng |
| --- | --- |
| Ghi tin | 35K/giây, đỉnh 100K |
| Giao tin | 700K lần/giây |
| Kết nối | 10M, ~200 gateway node |
| Lưu trữ | ~1 PB/năm kể cả replica |

### Tách đường gửi và nhận
Gửi qua **REST** (stateless, dễ mở rộng); nhận qua **WebSocket gateway** luôn mở. Ở giữa, message service ghi DB rồi đẩy sự kiện qua Kafka theo `guild_id`.

```mermaid
flowchart TD
  A["Client A"] -->|"POST + nonce"| M["Message service"]
  M --> D[("ScyllaDB")]
  M --> K["Kafka theo guild"]
  K --> G["Guild service"]
  G --> N["Gateway node"]
  N -->|WebSocket| B["Client B"]
```

### Bảng tin nhắn và thứ tự
Partition theo **`(channel_id, bucket)`**, bucket là cửa sổ 10 ngày, để partition không phình. `message_id` là **Snowflake**: sắp theo thời gian, vừa là thứ tự vừa là cursor.

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int,
  message_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket),
               message_id)
) WITH CLUSTERING ORDER BY
  (message_id DESC);
```

### Server một triệu thành viên
Đừng fan-out theo từng user qua mạng. Gom theo **gateway node**: 100K người online chỉ thành ~200 thông điệp nội bộ.

- Fan-out theo node, mỗi node tự giao cho kết nối của mình
- Typing, presence chỉ gửi người đang mở kênh
- Presence lười: chỉ người đang hiện trong danh sách
- Gộp các lần đọc giống nhau trước database

### Mất kết nối và gửi lại
Giao **ít nhất một lần**, client khử trùng theo `message_id`. Gửi lại cùng `nonce` trả về tin cũ.

- Heartbeat ~40 giây, mất thì báo offline sau ân hạn
- Mất vài giây: resume bằng `session_id` + số cuối
- Mất lâu: tải bù `?after=<id cuối>`
- Node chết: retry có jitter tránh thundering herd

### Ghi nhớ
- Gửi REST, nhận WebSocket: hai đường tách biệt.
- Partition theo kênh + bucket thời gian, clustering theo Snowflake.
- Fan-out theo gateway node, không theo user.
- Ghi DB ở QUORUM xong mới báo gửi thành công.
### Điểm phỏng vấn
- Vì sao WebSocket thay vì polling? → Đẩy tin ngay, không tốn request hỏi suông.
- Thứ tự tin trong kênh? → Sắp theo Snowflake `message_id`, không theo thứ tự nhận.
- Kênh 100K người online? → Fan-out theo gateway node, presence lười.
### Lỗi thường gặp
- Partition chỉ theo `channel_id`: vài năm thành partition hàng GB.
- Không có `nonce`: mạng chập chờn làm hiện hai tin.
- Mọi client kết nối lại cùng lúc khi một gateway node chết.
::::

## 1. Hỏi yêu cầu

**Ý chính:** guild nhiều kênh, DM, giao tin thời gian thực, lịch sử, presence, số tin chưa đọc; voice, video, file lớn ngoài phạm vi.

Phi chức năng: giao tin p99 < 500 ms, đúng thứ tự trong kênh, không mất tin đã báo "gửi thành công", guild tới 1 triệu thành viên.

::::deep[Danh sách chức năng]
- Guild nhiều kênh chữ; DM một-một và nhóm nhỏ; sửa, xoá tin; cuộn lịch sử không giới hạn.
- Gửi tin, mọi thành viên online của kênh thấy trong < 500 ms.
- Presence online/offline/idle (typing là điểm cộng); số chưa đọc mỗi kênh; @mention đẩy push khi offline. Sẵn sàng cao.
::::

## 2. Ước lượng

**Ý chính:** thứ đắt là số lần giao và 10M kết nối luôn mở, không phải 35K tin ghi mỗi giây.

| Đại lượng | Phép tính | Kết quả |
| --- | --- | --- |
| Ghi tin | 30M DAU × 100 = 3 × 10⁹/ngày ÷ 10⁵ | **30–35K/giây**, đỉnh ×3 ≈ **100K/giây** |
| Giao tin | 35K × 20 người online | **700K lần/giây**, đỉnh ~2M/giây |
| Lưu trữ | 3 × 10⁹ × 300 B ≈ **900 GB/ngày** ≈ 330 TB/năm, ×3 replica | **1 PB/năm** |
| Kết nối | 10M ÷ ~50K mỗi node | **~200 node**; heartbeat 10M / 40 ≈ 250K/giây |

::::deep[Giả định của phép ước lượng]
- 150M MAU, 30M DAU, đỉnh 10M kết nối đồng thời; mỗi DAU gửi 100 tin/ngày; tin trung bình 300 byte gồm metadata; mỗi tin tới trung bình 20 người đang online.
- Không xoá tin cũ, nên storage phải thêm node trực tuyến dễ dàng.
- Mỗi kết nối WebSocket tốn vài chục KB bộ nhớ; heartbeat 40 giây/lần.
::::

## 3. Kiến trúc tổng thể

**Ý chính:** tách đường gửi (REST, stateless) khỏi đường nhận (WebSocket, giữ trạng thái); ở giữa là message service và lớp fan-out biết ai online ở đâu.

```mermaid
flowchart LR
  C[Client] -->|POST tin nhắn| API[API / Message service]
  API --> DB[(ScyllaDB: messages)]
  API --> K[Kafka: theo guild_id]
  K --> GS[Guild service: ai online, ở node nào]
  GS --> G1[Gateway node 1]
  GS --> G2[Gateway node N]
  G1 -->|WebSocket| C
  GS -.->|offline + mention| PN[Push notification]
  C -->|WebSocket: heartbeat, presence| G1
```

| Thành phần | Việc |
| --- | --- |
| Gateway | Giữ WebSocket, heartbeat, đẩy sự kiện; không logic nghiệp vụ |
| Message service | Kiểm quyền, cấp `message_id`, ghi DB, phát Kafka theo `guild_id` |
| Guild service | Chia theo `guild_id` (consistent hashing); biết phiên online nằm ở node nào |
| Session registry | Redis `session:{user_id} → {gateway_node, session_id}` |

::::deep[Chi tiết từng thành phần]
- Gateway xác thực lúc kết nối; một node giữ hàng chục nghìn kết nối nhờ I/O kiểu epoll ([I/O model và epoll](/posts/io-model-epoll-va-file-descriptor)).
- Message service kiểm quyền qua cache. Kafka partition theo `guild_id` giữ thứ tự trong một guild.
- Mỗi instance guild service giữ trong RAM danh sách phiên online của các guild nó sở hữu.
- Session registry có TTL làm mới theo heartbeat.
::::

## 4. Data model và thứ tự tin nhắn

**Ý chính:** đọc lịch sử luôn là "50 tin trước tin X của kênh Y", nên partition theo kênh + cửa sổ thời gian; Snowflake cho thứ tự và cursor miễn phí.

```sql
-- ScyllaDB (CQL)
CREATE TABLE messages (
  channel_id  bigint,
  bucket      int,          -- số cửa sổ 10 ngày, tính từ timestamp trong message_id
  message_id  bigint,       -- Snowflake
  author_id   bigint,
  content     text,
  edited_at   timestamp,
  deleted     boolean,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);

CREATE TABLE read_states (  -- trạng thái đã đọc
  user_id bigint, channel_id bigint, last_read_id bigint, mention_count int,
  PRIMARY KEY (user_id, channel_id)
);
```

Đọc lịch sử: `SELECT ... WHERE channel_id = ? AND bucket = ? AND message_id < ? LIMIT 50`, hết bucket thì lùi bucket trước. Client hiển thị theo `message_id`, không theo thứ tự nhận.

:::pitfall[Partition tin nhắn chỉ theo channel_id]{level=senior}
Vài năm sau, partition của kênh bận dài hàng triệu dòng, cỡ GB: compaction, repair và tombstone làm cả node chậm. Thêm `bucket` thời gian vào partition key, giữ partition kênh bận nhất dưới ~100 MB.
:::

:::tradeoff[ScyllaDB/Cassandra hay PostgreSQL cho tin nhắn]{level=senior}
| | PostgreSQL | ScyllaDB/Cassandra |
| --- | --- | --- |
| Mạnh | Giao dịch, index linh hoạt, quen thuộc | Ghi kiểu LSM rất rẻ, phân vùng và replication sẵn, thêm node trực tuyến |
| Yếu | 330 TB/năm và 100K ghi/giây buộc tự shard; bảng chỉ thêm khổng lồ khó vận hành (VACUUM, index phình) | Chỉ truy vấn theo partition key, không join, sửa xoá tạo tombstone, consistency chọn từng câu (`QUORUM` cho ghi tin) |

Mẫu "ghi nhiều, đọc theo kênh và thời gian": wide-column thắng.
:::

::::deep[Chi tiết data model và Snowflake]
- Guild, kênh, vai trò, quyền để ở PostgreSQL + cache mạnh.
- Danh sách thành viên guild lớn (1M dòng) để ở ScyllaDB, partition `(guild_id, bucket)`. Guild, kênh, vai trò ít ghi, là dữ liệu quan hệ.
- Kênh im lặng lâu có nhiều bucket rỗng: lưu `last_message_id` của kênh để nhảy thẳng.
- Snowflake gồm thời gian + máy + sequence. Hai tin cùng mili giây từ hai máy có thứ tự tuỳ ý nhưng **nhất quán** với mọi người xem, đủ cho chat.
- Kênh chung của server lớn nhận vài trăm tin mỗi phút; đọc trang đầu của partition khổng lồ vẫn nhanh, cái chậm là bảo trì. Tombstone là dấu xoá.
- Discord công khai họ dùng bucket với cửa sổ 10 ngày.
::::

## 5. Gửi và giao một tin nhắn

**Ý chính:** gửi kèm `nonce`, ghi DB xong mới báo thành công, fan-out tới từng gateway node, client khử trùng theo `message_id`.

```mermaid
sequenceDiagram
  participant A as Client A
  participant M as Message service
  participant D as ScyllaDB
  participant K as Kafka
  participant G as Guild service
  participant N as Gateway node
  participant B as Client B
  A->>M: POST /channels/42/messages (nonce)
  M->>D: INSERT (QUORUM)
  M-->>A: 200 message_id
  M->>K: MESSAGE_CREATE
  K->>G: sự kiện theo guild
  G->>N: một bản cho mỗi node có người nhận
  N->>B: WebSocket dispatch
```

| Điểm | Cách làm |
| --- | --- |
| Idempotent | Server nhớ `(user_id, nonce) → message_id` vài phút; gửi lại trả tin cũ ([idempotency](/posts/idempotency-trong-he-thong-phan-tan)) |
| Ghi trước, phát sau | Chỉ báo thành công khi DB nhận ở `QUORUM`; muốn chắc hơn thì outbox pattern |
| Offline | @mention hoặc DM đi qua push (APNs/FCM) |

::::deep[Chi tiết đường gửi]
- `nonce` do client sinh, vì mạng chập chờn làm client gửi lại.
- Phát Kafka thất bại sau khi ghi DB: client khác vẫn thấy tin khi tải lịch sử.
- Guild service kiểm quyền trước khi giao, lọc người không được xem kênh; quyền theo vai trò, cache theo guild.
- Số chưa đọc tính lúc mở app: `read_states` so với `last_message_id` của kênh.
::::

## 6. Server một triệu thành viên

**Ý chính:** gom fan-out theo gateway node, chỉ giao cho người đang online và đang xem, presence chỉ gửi thứ người dùng đang thấy.

| Kỹ thuật | Cách làm |
| --- | --- |
| Fan-out theo node | 100K người trên ~200 node: 200 thông điệp kèm danh sách session; mạng nội bộ giảm ~500 lần |
| Chỉ người đang xem | Typing, presence chỉ gửi người đang mở kênh |
| Presence lười | Chỉ presence của thành viên đang hiện trong danh sách bên phải (phân trang) |

:::til[Gộp các lần đọc giống nhau trước database]{level=senior}
Tin @everyone tới 100K người làm rất nhiều client cùng tải lịch sử một kênh. Một "data service" trước DB gộp các request giống hệt đang chờ thành một truy vấn (request coalescing, giống singleflight): cách che hot partition hiệu quả.
:::

::::deep[Thêm về server lớn]
- Mỗi node tự lặp qua kết nối của mình để giao.
- Tin nhắn mới vẫn gửi cho mọi người có quyền xem để cập nhật dấu chưa đọc, nhưng có thể gộp thành sự kiện nhẹ hơn.
- Server 1M người không phát mọi thay đổi online/offline tới mọi người.
- Slowmode và rate limit: giới hạn tin mỗi user mỗi kênh để một kênh không thành nguồn bão.
- Guild nóng: một instance guild service không đủ sức thì tách guild thành nhiều shard theo kênh.
- Discord kể họ làm coalescing (viết bằng Rust) khi chuyển sang ScyllaDB.
::::

## 7. Kết nối, presence và kết nối lại

**Ý chính:** mất heartbeat thì đóng phiên, báo offline; mất ngắn thì resume, mất lâu thì tải bù bằng cursor.

| Tình huống | Cách xử lý |
| --- | --- |
| Heartbeat ~40 giây | Thiếu thì coi là mất, đổi presence sau ân hạn để khỏi nhấp nháy |
| Mất vài phút | Resume bằng `session_id` + số thứ tự cuối, gateway gửi lại phần thiếu |
| Không resume được | `GET /channels/{id}/messages?after=<id cuối>` cho kênh đang mở |
| Gateway node chết | 50K client kết nối lại node khác, retry có jitter ([timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker)) |

::::deep[Heartbeat, resume và các thành phần phụ]
- Chu kỳ heartbeat do gateway quy định; ân hạn tránh nhấp nháy online/offline khi mạng di động chập chờn.
- Đây đúng là bài toán liveness và timing wheel: 10M phiên, mỗi gateway node một timing wheel cho phiên của mình.
- Mỗi sự kiện gửi xuống có số thứ tự trong phiên; phần thiếu lấy từ gateway hoặc một bộ đệm sự kiện vài phút trong Redis.
- Mất lâu hơn thì tải lại từ `last_read_id`. Snowflake làm cursor nên không sót, không trùng.
- Jitter ngẫu nhiên để các client không dội cùng lúc (thundering herd).
- **Tìm kiếm**: message service phát sự kiện, một consumer index vào Elasticsearch theo lô (xem [Elasticsearch](/posts/elasticsearch-indexing-co-ban)). Index theo guild để truy vấn chỉ chạm shard của guild đó. Tìm kiếm trễ vài giây là chấp nhận được.
- **Sửa, xoá**: cập nhật dòng (`edited_at`, `deleted = true`) và phát sự kiện `MESSAGE_UPDATE`/`MESSAGE_DELETE`. Xoá mềm để client đang mở lịch sử nhận được sự kiện; dữ liệu thật xoá sau theo chính sách.
- **File đính kèm**: client xin URL ký sẵn (pre-signed URL), tải thẳng lên object storage, tin nhắn chỉ chứa link. CDN phục vụ khi tải xuống.
- **DM**: một DM là một "kênh" có hai thành viên, dùng lại toàn bộ đường đi trên; không có guild nên fan-out tra thẳng session registry.
- **Mã hoá đầu-cuối**: nếu yêu cầu E2EE, server không đọc được nội dung, nên tìm kiếm phía server và kiểm duyệt nội dung không làm được. Discord mặc định không E2EE cho tin chữ; nêu đây là trade-off sản phẩm.
- **Kiểm duyệt**: consumer riêng quét nội dung (spam, link độc), không nằm trên đường gửi để không thêm độ trễ.
::::

## 8. Trình bày trong 45 phút

**Ý chính:** dành nhiều thời gian nhất cho data model, đường giao qua gateway và server lớn.

| Phút | Việc | Điểm cần nói |
| --- | --- | --- |
| 0–5 | Yêu cầu | guild, kênh, DM, lịch sử, presence; voice ngoài phạm vi |
| 5–10 | Ước lượng | 35K ghi/giây, 700K giao/giây, 10M kết nối, 1 PB/năm |
| 10–17 | API + data model | REST gửi + WebSocket nhận, bảng `messages` với bucket, Snowflake |
| 17–27 | Đường gửi và giao | nonce, ghi QUORUM, Kafka theo guild, guild service, gateway |
| 27–37 | Server lớn, presence | fan-out theo node, presence lười, coalescing |
| 37–42 | Lỗi | gateway chết, resume, tải bù bằng cursor, thundering herd |
| 42–45 | Tóm tắt | ba quyết định: tách gửi/nhận, partition theo kênh + thời gian, fan-out theo node |

Mẹo vẽ sơ đồ: [URL shortener](/posts/thiet-ke-url-shortener).

## Ghi nhớ

- [ ] Giải thích vì sao tách đường gửi (REST) và nhận (WebSocket gateway).
- [ ] Viết bảng `messages` với partition `(channel_id, bucket)`, nói vai trò của Snowflake.
- [ ] Vẽ đường đi của một tin từ lúc gửi tới máy người nhận.
- [ ] Ba kỹ thuật cho server một triệu thành viên: fan-out theo node, presence lười, gộp đọc.
- [ ] Client làm gì khi mất kết nối vài giây và vài giờ.
- [ ] Ghi DB ở `QUORUM` xong mới báo gửi thành công.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| gateway | /ˈɡeɪt.weɪ/ | cổng giữ kết nối | "The gateway holds the WebSocket connections and nothing else." |
| guild | /ɡɪld/ | server (cộng đồng) trong Discord | "We shard the fan-out service by guild id." |
| presence | /ˈprez.əns/ | trạng thái online | "Presence updates are sent lazily in large guilds." |
| dispatch | /dɪˈspætʃ/ | đẩy sự kiện xuống client | "The gateway dispatches a MESSAGE_CREATE event." |
| bucket | /ˈbʌk.ɪt/ | cửa sổ thời gian trong partition key | "Bucketing by time keeps partitions bounded." |
| at-least-once | /ət liːst wʌns/ | ít nhất một lần | "Delivery is at-least-once, so clients dedupe by message id." |
| nonce | /nɑːns/ | giá trị dùng một lần | "The client sends a nonce so retries are idempotent." |
| resume | /rɪˈzuːm/ | nối lại phiên | "After a short drop, the client resumes and replays missed events." |
| request coalescing | /rɪˈkwest ˌkoʊ.əˈles.ɪŋ/ | gộp request giống nhau | "Request coalescing protects the hot channel's partition." |
| thundering herd | /ˈθʌn.dɚ.ɪŋ hɝːd/ | cả đàn dội cùng lúc | "Jittered backoff avoids a thundering herd on reconnect." |
