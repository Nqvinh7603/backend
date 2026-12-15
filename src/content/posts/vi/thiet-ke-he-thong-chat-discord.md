---
title: "Thiết kế hệ thống chat kiểu Discord: WebSocket gateway, lưu tin nhắn và fan-out cho server lớn"
description: "Lời giải bài tập 'thiết kế hệ thống nhắn tin như Discord': yêu cầu, ước lượng có phép tính, WebSocket gateway, data model tin nhắn trên ScyllaDB theo kênh và bucket thời gian, thứ tự bằng Snowflake, giao tin cho server một triệu thành viên, presence, trạng thái đã đọc, kết nối lại và cách trình bày trong 45 phút."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: system-design
tags: [chat-system, websocket, case-study, scylladb, fan-out, presence]
---

Lời giải của mình cho bài tập tiếp theo sau [news feed](/posts/thiet-ke-news-feed-threads): thiết kế hệ thống nhắn tin kiểu Discord. Khác feed, chat phải giao tin trong vài trăm ms qua kết nối luôn mở, đúng thứ tự từng kênh và lưu lịch sử vô hạn.

:::summary
```mermaid
flowchart LR
  C["Client"] -->|"POST + nonce"| M["Message service"]
  M --> DB[("ScyllaDB<br/>(channel_id, bucket)")]
  M --> K["Kafka theo guild_id"]
  K --> G["Guild service"]
  G -->|"một bản mỗi node"| GW["Gateway nodes"]
  GW -->|"WebSocket"| C
```

- Gửi qua REST (có `nonce` để **idempotent**), nhận qua **WebSocket gateway** luôn mở.
- Quy mô: 10M kết nối đỉnh, 3 tỷ tin/ngày ≈ **35K/giây**, ~1 PB/năm.
- ScyllaDB, partition `(channel_id, bucket)`, `message_id` giảm dần: đọc lịch sử là đọc liền một partition.
- `message_id` là **Snowflake**: duy nhất, sắp theo thời gian, vừa là thứ tự vừa là cursor.
- **Fan-out theo gateway node**, không theo user: 100K người online thành vài trăm thông điệp nội bộ.

**Đọc tiếp nếu:** bạn sắp gặp đề "thiết kế Discord/Slack" trong phỏng vấn.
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
- Presence lazy: chỉ người đang hiện trong danh sách
- Gộp các lần đọc giống nhau trước database

### Mất kết nối và gửi lại
Giao **ít nhất một lần**, client khử trùng theo `message_id`. Gửi lại cùng `nonce` trả về tin cũ.

- Heartbeat ~40 giây, mất thì báo offline sau ân hạn
- Mất vài giây: resume bằng `session_id` + số thứ tự cuối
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
- Kênh 100K người online? → Fan-out theo gateway node, presence lazy.
### Lỗi thường gặp
- Partition chỉ theo `channel_id`: vài năm thành partition hàng GB.
- Không có `nonce`: mạng chập chờn làm hiện hai tin.
- Mọi client kết nối lại cùng lúc khi một gateway node chết.
::::

## 1. Vấn đề

Một tin @everyone ở server 1 triệu thành viên, 100K người đang online. Fan-out theo từng user là **100K thông điệp nội bộ** cho một tin, trong khi hệ thống đã phải giao 700K lần mỗi giây.

## 2. Ý chính

Tách **đường gửi** (REST, stateless) khỏi **đường nhận** (WebSocket, giữ trạng thái). Thứ đắt không phải 35K tin ghi mỗi giây, mà là **700K lần giao mỗi giây** (35K × 20 người online) và **10M kết nối** luôn mở (~200 gateway node, ~50K kết nối mỗi node).

| Thành phần | Việc |
| --- | --- |
| Gateway | giữ WebSocket, heartbeat, đẩy sự kiện; không logic nghiệp vụ |
| Message service | kiểm quyền, cấp `message_id`, ghi DB ở `QUORUM`, phát Kafka theo `guild_id` |
| Guild service | chia theo `guild_id`; biết session online của guild nằm ở node nào |
| Session registry | Redis `session:{user_id} → gateway_node`, TTL làm mới theo heartbeat |

### 2.1 Lưu tin nhắn ở đâu?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| PostgreSQL | guild, kênh, vai trò, quyền: ít ghi, quan hệ | 330 TB/năm, 100K ghi/giây: phải tự shard |
| ScyllaDB/Cassandra | tin nhắn: ghi nhiều, đọc theo kênh và thời gian | cần join, giao dịch nhiều dòng |
| Partition chỉ `channel_id` | | kênh bận vài năm thành partition hàng GB |

Thêm `bucket` (cửa sổ 10 ngày tính từ `message_id`) vào partition key để partition kênh bận nhất dưới ~100 MB.

### 2.2 Server một triệu người, mất kết nối

- **Fan-out theo node**: 100K người trên ~200 node là 200 thông điệp kèm danh sách session.
- **Presence lazy**: chỉ gửi presence của người đang hiện trong danh sách bên phải; typing chỉ cho người đang mở kênh.
- **Gộp đọc**: nhiều client cùng tải lịch sử một kênh thì một data service trước DB gộp thành một truy vấn (request coalescing).
- **Mất kết nối**: mất vài phút thì resume bằng `session_id` + số thứ tự cuối; lâu hơn thì `GET ?after=<id cuối>`. Gateway chết: 50K client kết nối lại có jitter.

## 3. Trong Java

```java
// Snowflake: 41 bit mili giây | 10 bit máy | 12 bit sequence
synchronized long nextId() {
    long now = clock.millis() - EPOCH;
    if (now == lastMs) {
        seq = (seq + 1) & 0xFFF;
        if (seq == 0) now = waitNextMs(now);          // 4096 id/ms/máy
    } else seq = 0;
    lastMs = now;
    return (now << 22) | (machineId << 12) | seq;
}
static int bucket(long messageId) {                   // cửa sổ 10 ngày
    long ms = (messageId >> 22) + EPOCH;
    return (int) (ms / Duration.ofDays(10).toMillis());
}
// SELECT ... WHERE channel_id = ? AND bucket = ? AND message_id < ? LIMIT 50
// hết bucket thì lùi bucket trước; client sắp theo message_id, không theo thứ tự nhận
```

Ngôn ngữ khác: gateway thường viết bằng Go, Elixir hoặc Rust vì cần giữ nhiều kết nối mỗi node; thiết kế không đổi.

::::deep[Đường gửi chi tiết]
1. Client `POST /channels/{id}/messages` kèm `nonce`. Server nhớ `(user_id, nonce) → message_id` vài phút: gửi lại trả tin cũ.
2. Ghi ScyllaDB ở `QUORUM` xong mới trả thành công. Phát Kafka lỗi sau khi ghi DB thì client khác vẫn thấy tin khi tải lịch sử; muốn chắc hơn dùng outbox.
3. Guild service lọc người không được xem kênh, gửi một bản tới mỗi gateway node có người nhận.
4. Giao **ít nhất một lần**: client khử trùng theo `message_id`.
5. Người offline được @mention hoặc DM: push qua APNs/FCM.
::::

## 4. Làm việc với AI

**Giao cho AI:** bảng ước lượng, schema CQL, sơ đồ sequence đường gửi, bảng failure mode.

**Tự kiểm trong thiết kế AI đưa ra:**

- [ ] Partition key có cửa sổ thời gian, không chỉ `channel_id`.
- [ ] Thứ tự tin dựa trên `message_id` (Snowflake), không dựa trên giờ client.
- [ ] Fan-out gom theo gateway node.
- [ ] Gửi có `nonce`; client khử trùng theo `message_id`.
- [ ] Có đường tải bù bằng cursor khi mất kết nối lâu.

## 5. Bài tập

### Bài 1: Thiết kế AI đề xuất

AI đề xuất: bảng PostgreSQL `messages(id serial, channel_id, created_at, body)`, index `(channel_id, created_at)`; khi có tin, message service gửi riêng cho từng thành viên online qua Redis pub/sub kênh `user:{id}`. Chỉ ra ba vấn đề ở quy mô 35K tin/giây, 1M thành viên.

::::deep[Lời giải Bài 1]
- **`serial` + `created_at`**: id một chỗ cấp là bottleneck khi shard; hai tin cùng mili giây không có thứ tự ổn định. Dùng Snowflake.
- **PostgreSQL cho 330 TB/năm**: phải tự shard, bảng append-only khổng lồ khó VACUUM. Dùng ScyllaDB partition `(channel_id, bucket)`.
- **Fan-out theo user**: tin @everyone thành 100K publish. Gom theo gateway node, chỉ người online và có quyền xem.
::::

### Bài 2: Mất mạng 3 giờ

Điện thoại mất mạng 3 giờ rồi kết nối lại, người dùng ở 40 kênh. Client làm gì để không sót, không trùng tin, và không dội server?

::::deep[Lời giải Bài 2]
Quá cửa sổ resume, nên mở session mới. Chỉ tải bù kênh đang mở bằng `GET /channels/{id}/messages?after=<last_message_id>`; các kênh khác chỉ cần số chưa đọc (so `read_states` với `last_message_id` của kênh), tải khi người dùng mở. Snowflake làm cursor nên không sót; khử trùng theo `message_id` nên không trùng. Kết nối lại với backoff có jitter.
::::

## Tóm tắt

- Gửi qua REST có `nonce`, nhận qua WebSocket gateway.
- Tin nhắn ở ScyllaDB, partition `(channel_id, bucket)`.
- Snowflake là thứ tự và cursor.
- Fan-out theo gateway node; presence lazy; gộp đọc.
- Ghi `QUORUM` xong mới báo thành công; client khử trùng theo `message_id`.

Đọc thêm: [Thiết kế URL shortener](/posts/thiet-ke-url-shortener).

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
