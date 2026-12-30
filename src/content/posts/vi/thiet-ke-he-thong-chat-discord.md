---
title: "Thiết kế hệ thống chat kiểu Discord: WebSocket gateway, lưu tin nhắn và fan-out cho server lớn"
description: "Admin gõ @everyone trong một server có 100.000 người đang online. Từ dòng tin đó đi qua đường gửi, đường nhận, bảng tin nhắn chia theo kênh và thời gian, rồi tới chiếc điện thoại vừa có mạng lại."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: system-design
tags: [chat-system, websocket, case-study, scylladb, fan-out, presence]
---

:::summary
Tin gửi lên bằng một request REST bình thường và đi xuống qua WebSocket luôn mở. Phần đắt là giao tin, nên mỗi máy giữ kết nối chỉ nhận một bản rồi tự chia cho người dùng của nó. Tin nhắn nằm trong ScyllaDB, chia theo kênh và cửa sổ 10 ngày, sắp theo mã Snowflake.
:::

::::sheet
### Ước lượng tải của hệ thống chat
Tin phải tới trong dưới 500 ms và đúng thứ tự từng kênh. Tốn tài nguyên nhất là số lần giao tin và số kết nối luôn mở.

| Đại lượng | Ước lượng |
| --- | --- |
| Ghi tin | 35K/giây, đỉnh 100K |
| Giao tin | 700K lần/giây |
| Kết nối | 10M, ~200 gateway node |
| Lưu trữ | ~1 PB/năm kể cả replica |

### Gửi tin qua REST, nhận tin qua WebSocket
Client gửi tin bằng REST và nhận qua **WebSocket gateway**. Ở giữa, message service ghi database rồi đẩy sự kiện vào Kafka theo `guild_id`.

```mermaid
flowchart TD
  A["Client A"] -->|"POST + nonce"| M["Message service"]
  M --> D[("ScyllaDB")]
  M --> K["Kafka theo guild"]
  K --> G["Guild service"]
  G --> N["Gateway node"]
  N -->|WebSocket| B["Client B"]
```

### Partition bảng tin nhắn theo kênh và thời gian
Partition key là `(channel_id, bucket)`, mỗi bucket 10 ngày để partition không quá lớn. `message_id` là **Snowflake ID** tăng theo thời gian, dùng để sắp thứ tự và làm cursor.

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int,
  message_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket),
               message_id)
) WITH CLUSTERING ORDER BY
  (message_id DESC);
```

### Fan-out theo gateway node cho server lớn
Khi **fan-out**, mỗi gateway node chỉ nhận một bản. 100.000 người online chỉ cần khoảng 200 thông điệp nội bộ.

- Mỗi node tự giao tin cho kết nối của mình
- Chỉ báo đang gõ cho người đang mở kênh
- Chỉ gửi presence của người đang hiện trong danh sách
- Gộp các lần đọc giống nhau trước database

### Nối lại WebSocket và khử tin trùng
Tin được giao **ít nhất một lần**, nên client bỏ tin trùng theo `message_id`. Gửi lại cùng `nonce` thì server trả về tin cũ.

- Client gửi heartbeat khoảng 40 giây một lần
- Mất mạng vài phút thì resume bằng `session_id`
- Mất mạng lâu thì tải bù bằng `?after=<id cuối>`
- Gateway chết thì client chờ ngẫu nhiên rồi nối lại

### Ghi nhớ
- Gửi tin qua REST, nhận tin qua WebSocket.
- Partition theo kênh và bucket, clustering theo Snowflake ID.
- Fan-out theo gateway node để giảm số lời gọi nội bộ.
- Ghi database ở QUORUM xong mới báo thành công.
### Điểm phỏng vấn
- Vì sao dùng WebSocket thay polling? → Server đẩy tin ngay, client không phải hỏi liên tục.
- Giữ thứ tự tin thế nào? → Client sắp theo `message_id`, không theo thứ tự nhận.
- Kênh 100.000 người online? → Fan-out theo gateway node, chỉ gửi presence cần hiển thị.
### Lỗi thường gặp
- Partition chỉ theo `channel_id`, vài năm sau lên nhiều GB.
- Không có `nonce`, nên gửi lại là hiện hai tin.
- Mọi client nối lại cùng lúc khi một gateway chết.
::::

Một server Discord có 100.000 người đang mở app, và admin gõ `@everyone tối nay bảo trì`. Gửi riêng cho từng người là 100.000 lời gọi nội bộ. Lúc đó hệ thống vốn đã bận: 35.000 tin mỗi giây, mỗi tin 20 người đang nhìn là 700.000 lượt giao, phải tới nơi trong nửa giây.

## Gửi tin bằng REST và nhận tin qua WebSocket gateway

**Gửi tin là một request REST bình thường. Chỉ chiều nhận mới cần WebSocket, vì server phải chủ động đẩy xuống.**

```mermaid
flowchart LR
  C["Client"] -->|"POST + nonce"| M["Message service"]
  M --> DB[("ScyllaDB<br/>(channel_id, bucket)")]
  M --> K["Kafka theo guild_id"]
  K --> G["Guild service"]
  G -->|"một bản mỗi node"| GW["Gateway nodes"]
  GW -->|"WebSocket"| C
```

1. Client gửi tin kèm `nonce`, chuỗi ngẫu nhiên tự sinh. Gửi lại cùng `nonce` thì server trả về tin cũ.
2. Message service kiểm quyền, cấp mã, ghi database ở mức `QUORUM` rồi mới báo thành công.
3. Tin sang Kafka. Lỗi ở đây thì tin vẫn còn trong lịch sử, muốn chắc hơn thì dùng outbox.

Máy giữ WebSocket gọi là gateway. Mỗi máy giữ khoảng 50.000 kết nối, 10 triệu kết nối cần chừng 200 máy. Đừng đặt logic nghiệp vụ ở đó, vì mỗi lần deploy là hàng chục nghìn người bị ngắt.

## Fan-out @everyone theo gateway để giảm lời gọi nội bộ

**Gửi mỗi gateway một bản kèm danh sách người nhận, để máy đó tự chia. 100.000 lời gọi còn 200.**

Guild service biết ai đang ở máy nào nên làm được việc này. Hai loại sự kiện sau cũng phải gửi ít đi, nếu không một server lớn đủ làm nghẽn gateway khi mọi người đăng nhập buổi tối:

- Trạng thái online (presence): chỉ gửi của những người đang hiện trong danh sách.
- "Đang gõ": chỉ gửi cho người đang mở đúng kênh đó.

## Lưu tin nhắn trong ScyllaDB với bucket và Snowflake ID

**Tin nhắn chia partition theo kênh và cửa sổ 10 ngày, để kênh bận nhất cũng dưới khoảng 100 MB mỗi partition.**

| Dữ liệu | Đặc điểm | Lưu ở |
| --- | --- | --- |
| Server, kênh, vai trò, quyền | Ít thay đổi, nhiều quan hệ | PostgreSQL |
| Tin nhắn | 330 TB mỗi năm chưa tính bản sao, ghi liên tục, chỉ đọc kiểu "50 tin trước mốc này trong kênh này" | ScyllaDB hoặc Cassandra |

Chỉ chia theo `channel_id` thì kênh đông vài năm thành một partition nhiều GB, đọc rất chậm.

```java
// Snowflake: 41 bit mili giây | 10 bit máy | 12 bit sequence
synchronized long nextId() {
    long now = clock.millis() - EPOCH;
    if (now < lastMs) throw new IllegalStateException("clock moved backwards");
    if (now == lastMs) {
        seq = (seq + 1) & 0xFFF;
        if (seq == 0) now = waitNextMs(now);          // hết 4096 id trong mili giây này
    } else seq = 0;
    lastMs = now;
    return (now << 22) | (machineId << 12) | seq;
}
static int bucket(long messageId) {                   // cửa sổ 10 ngày
    long ms = (messageId >> 22) + EPOCH;
    return (int) (ms / Duration.ofDays(10).toMillis());
}
// SELECT ... WHERE channel_id = ? AND bucket = ? AND message_id < ? LIMIT 50
// chưa đủ 50 tin thì lùi về bucket trước
```

Mã Snowflake có thời gian ở mấy bit đầu, nên dùng được để xếp thứ tự và làm mốc tải tiếp. Client phải sắp theo mã này, vì thứ tự nhận có thể khác nhau giữa hai người và giờ trên điện thoại có thể sai.

## Nối lại WebSocket và tải bù tin sau khi mất mạng

**Client nhớ sự kiện cuối đã nhận để tải bù, và chờ một khoảng ngẫu nhiên trước khi nối lại.**

| Tình huống | Cách xử lý |
| --- | --- |
| Còn kết nối | Gửi heartbeat khoảng 40 giây một lần |
| Mất mạng vài phút | Gửi `session_id` và số thứ tự sự kiện cuối, gateway phát bù |
| Lâu hơn | Mở phiên mới, tải bằng `?after=<mã tin cuối>` |
| Tin tới hai lần | Bỏ qua mã đã có |
| Một gateway chết, 50.000 client cùng nối lại | Client chờ ngẫu nhiên. Một service trước database gộp các lần đọc giống nhau |

## Bài tập

### Bài 1: Tìm lỗi trong thiết kế chat dùng PostgreSQL và Redis

Bảng PostgreSQL `messages(id serial, channel_id, created_at, body)`, index `(channel_id, created_at)`. Có tin mới thì publish riêng cho từng người online qua kênh Redis `user:{id}`. Với 35.000 tin mỗi giây và server một triệu thành viên, bạn thấy ba vấn đề nào?

::::deep[Lời giải Bài 1]
`serial` do một chỗ cấp, tới lúc chia shard sẽ thành nút thắt, còn hai tin có cùng `created_at` thì không biết tin nào trước. Dùng Snowflake.

330 TB mỗi năm trong PostgreSQL nghĩa là phải tự chia shard và chăm VACUUM cho những bảng khổng lồ. Chuyển tin nhắn sang ScyllaDB với partition `(channel_id, bucket)`.

Publish theo từng người thì một `@everyone` thành 100.000 lần. Gom theo gateway, chỉ gửi cho người online có quyền xem kênh.
::::

### Bài 2: Đồng bộ tin nhắn sau 3 giờ mất mạng

Điện thoại mất mạng 3 giờ rồi có lại, người dùng ở trong 40 kênh. Client làm gì để không sót tin, không trùng tin, cũng không làm server quá tải?

::::deep[Lời giải Bài 2]
Quá lâu để nối tiếp phiên cũ, nên mở phiên mới, có chờ ngẫu nhiên trước khi kết nối. Chỉ tải bù kênh đang mở bằng `GET /channels/{id}/messages?after=<last_message_id>`.

39 kênh còn lại chỉ cần biết có tin chưa đọc hay không: so tin cuối đã đọc với `last_message_id` của kênh. Người dùng mở kênh nào thì tải kênh đó. Tải theo mốc Snowflake nên không sót, bỏ mã đã có nên không trùng.
::::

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
