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

Một server Discord có một triệu thành viên, 100.000 người đang mở app, và admin gõ `@everyone tối nay bảo trì`. Nếu service chat gửi riêng cho từng người online thì một dòng chữ thành 100.000 lời gọi nội bộ.

Mà đó là lúc hệ thống vốn đã bận. 3 tỷ tin mỗi ngày là 35.000 tin mỗi giây, mỗi tin trung bình có 20 người đang nhìn, vậy là 700.000 lượt giao mỗi giây. Cộng thêm 10 triệu kết nối phải giữ mở suốt. Ghi tin xuống database là phần nhẹ, phần nặng là đưa nó tới tay người đọc trong nửa giây.

## Gửi một đường, nhận một đường

Gửi tin là một request REST như mọi API khác, chết thì gửi lại, thêm máy thì thêm. Nhận tin mới cần WebSocket, vì server phải chủ động đẩy xuống. Các máy giữ WebSocket gọi là gateway. Mỗi máy ôm khoảng 50.000 kết nối, 10 triệu kết nối cần chừng 200 máy. Đừng nhét logic nghiệp vụ vào đó, vì mỗi lần deploy gateway là hàng chục nghìn người bị ngắt.

```mermaid
flowchart LR
  C["Client"] -->|"POST + nonce"| M["Message service"]
  M --> DB[("ScyllaDB<br/>(channel_id, bucket)")]
  M --> K["Kafka theo guild_id"]
  K --> G["Guild service"]
  G -->|"một bản mỗi node"| GW["Gateway nodes"]
  GW -->|"WebSocket"| C
```

Một tin đi như sau. Client gửi kèm `nonce`, một chuỗi ngẫu nhiên tự sinh cho tin đó. Mạng chập chờn mà client gửi lại, server thấy `nonce` quen thì trả về tin cũ, người dùng không thấy hai tin giống nhau. Message service kiểm quyền, cấp mã, ghi database ở mức `QUORUM` rồi mới báo thành công. Sau đó tin sang Kafka. Nếu bước Kafka lỗi thì tin vẫn còn trong lịch sử, ai mở lại kênh sẽ thấy. Muốn chắc hơn thì dùng outbox.

## Mỗi máy chỉ cần một bản

Quay lại `@everyone`. 100.000 người online nằm rải trên khoảng 200 gateway. Guild service biết ai đang ở máy nào, nên nó gửi mỗi máy một bản kèm danh sách người nhận, máy đó tự đẩy xuống từng kết nối của mình. 100.000 lời gọi còn 200.

Chấm xanh online và dòng "đang gõ" cũng phải tiết kiệm như vậy. Trong server lớn, chỉ gửi trạng thái của những người đang hiện trong danh sách bên phải, và chỉ báo đang gõ cho người đang mở đúng kênh đó. Bỏ qua chuyện này thì một server lớn đủ làm nghẽn cả gateway chỉ vì mọi người đăng nhập buổi tối.

## Cất tin để cuộn lên vẫn nhanh

Server, kênh, vai trò, quyền thì ít thay đổi và liên quan chằng chịt, cứ để PostgreSQL. Tin nhắn thì khác: khoảng 330 TB mỗi năm chưa tính bản sao, ghi liên tục, và gần như chỉ có một kiểu đọc là "50 tin trước mốc này trong kênh này". Kiểu đó hợp với ScyllaDB hoặc Cassandra.

Chia partition theo `channel_id` thôi thì chưa đủ. Kênh đông vài năm sẽ thành một partition nhiều GB, đọc rất ì. Thêm một cửa sổ 10 ngày vào khoá, kênh bận nhất cũng giữ được dưới khoảng 100 MB.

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

Mã Snowflake có thời gian ở mấy bit đầu, nên một con số lo được ba việc: phân biệt tin, xếp thứ tự, và làm mốc để tải tiếp. Client phải sắp tin theo mã này. Sắp theo thứ tự nhận được thì hai người có thể thấy một cuộc trò chuyện khác nhau. Giờ trên điện thoại người dùng cũng đừng tin.

## Điện thoại vừa ra khỏi thang máy

Client cứ khoảng 40 giây gửi một nhịp heartbeat để gateway biết nó còn sống. Mất mạng vài phút rồi quay lại, nó gửi `session_id` cùng số thứ tự sự kiện cuối, gateway phát bù phần thiếu. Lâu hơn thì mở phiên mới và tải bằng `?after=<mã tin cuối>`. Tin có thể tới hai lần, client thấy mã đã có thì bỏ qua.

Nguy hiểm hơn là lúc một gateway chết, 50.000 client cùng nối lại trong một giây và cùng tải lịch sử của một kênh. Hai việc giúp ở đây: client chờ một khoảng ngẫu nhiên trước khi nối lại, và phía trước database có một service gộp các lần đọc giống nhau thành một truy vấn.

## Bài tập

### Bài 1: Thiết kế AI đưa ra

Bảng PostgreSQL `messages(id serial, channel_id, created_at, body)`, index `(channel_id, created_at)`. Có tin mới thì publish riêng cho từng người online qua kênh Redis `user:{id}`. Với 35.000 tin mỗi giây và server một triệu thành viên, bạn thấy ba vấn đề nào?

::::deep[Lời giải Bài 1]
`serial` do một chỗ cấp, tới lúc chia shard sẽ thành nút thắt, còn hai tin có cùng `created_at` thì không biết tin nào trước. Dùng Snowflake.

330 TB mỗi năm trong PostgreSQL nghĩa là phải tự chia shard và chăm VACUUM cho những bảng khổng lồ. Chuyển tin nhắn sang ScyllaDB với partition `(channel_id, bucket)`.

Publish theo từng người thì một `@everyone` thành 100.000 lần. Gom theo gateway, chỉ gửi cho người online có quyền xem kênh.
::::

### Bài 2: Mất mạng 3 giờ

Điện thoại mất mạng 3 giờ rồi có lại, người dùng ở trong 40 kênh. Client làm gì để không sót tin, không trùng tin, cũng không dội server?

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
