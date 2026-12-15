---
title: "Giao tiếp trong system design, phần 2: Kafka hay RabbitMQ, đẩy realtime và case study phát hiện gian lận"
description: "Chọn Kafka hay RabbitMQ cho giao tiếp bất đồng bộ (bổ sung chỗ hay bị bỏ sót), bốn cách server đẩy dữ liệu xuống client (polling, long polling, SSE, WebSocket), MQTT cho hàng triệu thiết bị và order book, QUIC nói cho đúng, và một case study đầy đủ: thiết kế hệ thống phát hiện gian lận thanh toán trong 45 phút."
date: 2026-11-18
area: messaging
level: senior
access: pro
kind: practice
series: system-design
tags: [system-design, websocket, mqtt, kafka, rabbitmq, fraud-detection]
---

> Cụm bài **Giao tiếp trong system design**: [1. Đường đi của một message, REST hay gRPC](/posts/giao-tiep-dong-bo-rest-grpc-http2) · **2. Bất đồng bộ, realtime và case study phát hiện gian lận**

:::summary
```mermaid
flowchart TB
  S["Service nghiệp vụ"] --> K["Kafka / Redis pub/sub"]
  K --> G1["Gateway WebSocket 1"] --> C1["Client"]
  K --> G2["Gateway WebSocket 2"] --> C2["Client"]
```

- Kafka (**event streaming**): throughput cao, đọc lại được, scale theo partition. RabbitMQ: routing linh hoạt, TTL, delay, ack xong là xoá.
- Exactly-once của Kafka chỉ đúng **trong Kafka**; ghi ra DB hay API ngoài vẫn cần consumer idempotent.
- Server đẩy xuống: polling < long polling < **SSE** (một chiều) < **WebSocket** (hai chiều, khó scale).
- Phát tới hàng triệu thiết bị: **MQTT** với topic và QoS.
- Chấm gian lận đồng bộ với ngân sách chặt; học và điều tra bất đồng bộ qua Kafka.

**Đọc tiếp nếu:** bạn cần đẩy dữ liệu realtime xuống client, hoặc phân vân Kafka hay RabbitMQ.
:::

::::sheet
### Kafka hay RabbitMQ
**Kafka** là nền tảng event streaming: throughput cao, giữ message để đọc lại. **RabbitMQ** là message broker: routing linh hoạt, TTL, delay, xoá message khi đã xử lý.

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Lưu giữ | Theo thời gian, đọc lại được | Xoá khi xử lý xong |
| Routing | Topic và key | Exchange, routing key |
| Exactly-once | Có, trong phạm vi Kafka | Không |

### Server đẩy xuống client
HTTP vốn là client hỏi, server trả lời. Có bốn cách để server chủ động báo; chọn **cách đơn giản nhất đủ dùng**.

```mermaid
flowchart TD
  P["Polling: hỏi mỗi N giây"] --> L["Long polling: server giữ request"]
  L --> S["SSE: một chiều, server ghi từng sự kiện"]
  S --> W["WebSocket: kênh hai chiều luôn mở"]
```

### SSE hay WebSocket
**SSE** đủ cho thông báo, giá, tiến độ (một chiều, chỉ text). **WebSocket** cho chat, game, cộng tác, nhưng **có trạng thái** nên khó scale.

- Lo bộ nhớ và file descriptor mỗi node
- Idle timeout của load balancer
- Routing message tới đúng node giữ user
- Bão kết nối lại khi một node chết

### Phát tới hàng triệu thiết bị
Dùng **publish/subscribe** qua broker như **MQTT** với topic và QoS; trình duyệt nói MQTT qua WebSocket. **QUIC** chạy trên UDP, mất một gói chỉ chặn đúng một stream.

- MQTT: một lệnh publish bật mọi thiết bị IoT cùng lúc
- Order book: snapshot kèm sequence, sau đó chỉ gửi diff
- Gộp cập nhật khoảng 100 ms một nhịp
- QUIC tự gửi lại gói của nó, nền của HTTP/3

### Case chống gian lận thanh toán
Chấm điểm rủi ro **đồng bộ** trong đường thanh toán (p99 100 ms); tính đặc trưng và học từ phản hồi làm **bất đồng bộ** qua Kafka.

```mermaid
flowchart TD
  P["Payment service"] -->|đồng bộ| R["Risk API chấm điểm"]
  R --> C["Redis: bộ đếm vận tốc"]
  R -->|lỗi, quá hạn| F["Fail-open có điều kiện"]
  P -->|bất đồng bộ| K["Kafka: đặc trưng, phản hồi"]
```

### Ghi nhớ
- Kafka giữ để đọc lại; RabbitMQ route rồi xoá.
- Kafka có exactly-once trong phạm vi Kafka.
- Một chiều thì SSE, hai chiều thì WebSocket.
- Scale WebSocket là bài toán phân phối message giữa node.
### Điểm phỏng vấn
- Kafka có exactly-once không? → Có: idempotent producer cộng transaction, trong Kafka.
- Khi nào SSE thay WebSocket? → Chỉ cần server đẩy xuống một chiều.
- Risk API quá hạn thì sao? → Cho qua giao dịch nhỏ, chặn hoặc xác thực giao dịch lớn.
### Lỗi thường gặp
- Tưởng scale WebSocket chỉ cần thêm máy.
- Nói Kafka không có exactly-once, như nhiều bảng so sánh vẫn ghi.
- Nói QUIC "gửi lại gói TCP bị mất": QUIC chạy trên UDP.
::::

## 1. Vấn đề

App bóng đá dùng WebSocket cho **1 triệu người xem**. Một node gateway chết lúc có bàn thắng, 200.000 client kết nối lại cùng một giây, cả cụm sập theo.

## 2. Ý chính

Hai câu hỏi khác nhau: backend nói với nhau qua broker nào, và server đẩy xuống client bằng cách nào. Chọn cái đơn giản nhất đủ dùng.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Kafka | event streaming, throughput cao, cần đọc lại, nhiều consumer độc lập | cần routing phức tạp, delay, priority |
| RabbitMQ | hàng đợi việc, routing theo routing key, TTL, dead letter | cần giữ và đọc lại sự kiện lâu dài |
| Polling | cập nhật thưa, trễ N giây chấp nhận được | cần realtime |
| SSE | một chiều: thông báo, giá, tiến độ job | client gửi liên tục |
| WebSocket | hai chiều: chat, game, soạn chung | chỉ cần nhận; không muốn giữ trạng thái kết nối |
| MQTT | phát tới rất nhiều thiết bị yếu, IoT | vài client web đơn giản |

**SSE** là HTTP thường, trình duyệt tự kết nối lại; với **WebSocket** bạn phải tự lo heartbeat, xác thực, kết nối lại. Lớp **gateway** chỉ giữ kết nối, nghe Kafka hay Redis pub/sub rồi đẩy đúng client.

### 2.1 Case study: phát hiện gian lận thanh toán

50 triệu giao dịch/ngày, đỉnh ~3.000 TPS, p99 < 100 ms cho bước chấm rủi ro.

- **Đồng bộ:** Payment gọi Risk API qua gRPC với deadline 100 ms; đặc trưng tính sẵn trong Redis, luật trong bộ nhớ, trả `ALLOW`, `REVIEW` hay `DENY`.
- **Bất đồng bộ:** sự kiện qua Kafka; chargeback sau vài tuần thành nhãn huấn luyện.
- **Lỗi thì sao:** **fail-open có điều kiện**: giao dịch nhỏ cho qua, lớn thì OTP hoặc 3-D Secure, chấm lại sau.

## 3. Trong Java

Velocity counter: số giao dịch của một thẻ trong 1 giờ, bằng sorted set (cửa sổ trượt chính xác).

```java
// Chạy trong pipeline hoặc Lua script để giữ một round trip
String key = "vel:card:" + cardFingerprint + ":1h";
long now = System.currentTimeMillis();
redis.zadd(key, now, transactionId);                       // thêm giao dịch hiện tại
redis.zremrangeByScore(key, 0, now - 3_600_000);           // bỏ phần ngoài cửa sổ
long countLastHour = redis.zcard(key);                      // 7
redis.expire(key, 3_700);                                   // thẻ không dùng nữa thì key tự hết hạn
if (countLastHour > 10) return Decision.REVIEW;
```

Ngôn ngữ khác: cùng lệnh Redis trong Go (`go-redis`) và Node.js (`ioredis`).

::::deep[Kafka, RabbitMQ, MQTT và QUIC: những điểm hay nói sai]
- **Kafka có exactly-once** nhờ idempotent producer (mặc định từ Kafka 3.0) và transaction, nhưng chỉ trong Kafka.
- **RabbitMQ cũng giữ được message**: RabbitMQ Streams (từ 3.9) là log đọc lại được; quorum queue thay mirrored queue.
- Con số hay gặp (Kafka ~10 triệu, RabbitMQ ~500 nghìn message/giây) là bậc độ lớn cho cả cụm, không cho một node.
- **MQTT QoS**: 0 có thể mất, 1 có thể trùng, 2 đúng một lần và chậm nhất. **Retained message** cho client mới trạng thái hiện tại; **last will** báo thiết bị offline.
- **Order book** không đẩy nguyên sổ: snapshot kèm sequence, sau đó chỉ diff; hụt sequence thì tải lại snapshot; gộp cập nhật 100 ms một lần.
- **QUIC** không "gửi lại gói TCP bị mất": nó chạy trên UDP, tự gửi lại dữ liệu của đúng stream bị ảnh hưởng, nên mất một gói chỉ chậm stream đó.
::::

## 4. Làm việc với AI

**Giao cho AI:** gateway SSE hay WebSocket, consumer Kafka, script Lua cho counter, load test số kết nối.

**Tự kiểm trong code AI viết:**

- [ ] Consumer ghi ra DB hay gọi API ngoài là idempotent, dù Kafka bật exactly-once.
- [ ] Chỉ cần đẩy một chiều thì dùng SSE, không WebSocket.
- [ ] Client kết nối lại có backoff kèm jitter; server rate limit bước handshake.
- [ ] Idle timeout của load balancer dài hơn chu kỳ heartbeat.
- [ ] Đường đồng bộ có deadline và hành vi khi quá hạn được ghi rõ.

## 5. Bài tập

### Bài 1: Chọn cơ chế đẩy

Chọn polling, SSE, WebSocket hoặc MQTT, giải thích: (a) số thông báo chưa đọc trên web; (b) tài liệu soạn chung nhiều người; (c) tỉ số bóng đá trực tiếp cho 1 triệu người xem trên app.

::::deep[Lời giải Bài 1]
- **(a) SSE**, hoặc polling 30–60 giây nếu muốn đơn giản nhất: một chiều, ít, trễ vài giây chấp nhận được.
- **(b) WebSocket**: hai chiều, liên tục, mỗi lần gõ phím là một message nhỏ. Thêm OT hoặc CRDT để hợp nhất chỉnh sửa, gắn người cùng tài liệu vào cùng kênh pub/sub.
- **(c) MQTT hoặc SSE qua lớp fan-out**: bài broadcast. Gộp cập nhật theo nhịp vài giây; client kết nối lại có jitter để tránh bão kết nối khi có bàn thắng.
::::

### Bài 2: Chọn hành vi khi Risk API lỗi

AI viết Payment gọi Risk API, quá deadline thì `DENY` cho "an toàn". Đánh giá, đưa phương án khác, nêu khi nào `DENY` là đúng.

::::deep[Lời giải Bài 2]
**Fail-closed** chặn cả giao dịch hợp lệ: Risk API chậm 5 phút là mất 5 phút doanh thu. **Fail-open** hoàn toàn thì kẻ gian lợi dụng đúng lúc sập.

Phương án: fail-open có điều kiện. Luật dự phòng tối giản chạy cục bộ (hạn mức, danh sách đen); giao dịch nhỏ cho qua, lớn thì `REVIEW` hoặc OTP; ghi sự kiện để chấm lại bất đồng bộ; alert khi tỉ lệ quá hạn tăng.

`DENY` đúng khi rủi ro một giao dịch lớn hơn doanh thu mất: chuyển khoản giá trị cao, tài khoản mới, thị trường đang bị tấn công.
::::

## Tóm tắt

- Kafka cho event streaming đọc lại được; RabbitMQ cho hàng đợi routing linh hoạt.
- Exactly-once của Kafka chỉ trong Kafka; consumer vẫn phải idempotent.
- Đẩy một chiều dùng SSE; hai chiều mới dùng WebSocket.
- WebSocket cần heartbeat, kết nối lại có jitter, gateway tách khỏi service nghiệp vụ.
- Gian lận: đường đồng bộ ngắn, đường bất đồng bộ, fail-open có điều kiện.

Đọc thêm: [Gọi LLM từ backend](/posts/goi-llm-tu-backend).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| event streaming | /ɪˈvent ˈstriː.mɪŋ/ | luồng sự kiện | "Kafka is an event streaming platform, not just a queue." |
| retention | /rɪˈten.ʃən/ | thời gian giữ dữ liệu | "With seven days of retention we can replay events." |
| long polling | /lɔːŋ ˈpoʊ.lɪŋ/ | hỏi và chờ lâu | "Long polling holds the request open until there's data." |
| server-sent events | /ˈsɝː.vɚ sent ɪˈvents/ | server đẩy sự kiện một chiều | "For notifications, server-sent events are enough." |
| fan-out | /ˈfæn aʊt/ | phát một message tới nhiều nơi | "The gateway layer handles fan-out to connected clients." |
| reconnect storm | /ˌriː.kəˈnekt stɔːrm/ | bão kết nối lại | "Jittered backoff prevents a reconnect storm." |
| conflation | /kənˈfleɪ.ʃən/ | gộp nhiều cập nhật làm một | "We conflate order book updates every hundred milliseconds." |
| fail open | /feɪl ˈoʊ.pən/ | lỗi thì cho qua | "If scoring times out, we fail open for small amounts." |
| velocity check | /vəˈlɑː.sə.t̬i tʃek/ | kiểm tra tần suất giao dịch | "A velocity check counts card transactions in the last hour." |
| shadow mode | /ˈʃæd.oʊ moʊd/ | chạy thử chỉ ghi nhận | "New rules run in shadow mode before they can block." |
