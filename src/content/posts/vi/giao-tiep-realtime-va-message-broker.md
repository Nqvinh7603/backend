---
title: "Giao tiếp trong system design, phần 2: Kafka hay RabbitMQ, đẩy realtime và case study phát hiện gian lận"
description: "Một node WebSocket chết đúng lúc có bàn thắng, 200.000 máy kết nối lại cùng một giây và cả cụm sập theo. Cách chọn đường đẩy dữ liệu xuống client, cách giữ một triệu kết nối, và một bài thiết kế chấm gian lận thanh toán trong 100 ms."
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
Client chỉ cần nhận thì dùng SSE, nó là HTTP thường và trình duyệt tự kết nối lại. WebSocket dành cho lúc hai bên cùng nói, và khi đó việc khó là giữ kết nối, nên tách nó ra một lớp gateway riêng. Phía sau gateway là broker: cần đọc lại sự kiện thì Kafka, cần chia việc thì RabbitMQ. Việc nào khách đang đứng chờ thì làm đồng bộ với hạn giờ rõ ràng, phần còn lại đưa qua broker.
:::

::::sheet
### Kafka và RabbitMQ khác nhau thế nào
**Kafka** là nền tảng event streaming, giữ message để đọc lại. **RabbitMQ** là message broker định tuyến linh hoạt, có TTL, hẹn giờ và xoá message đã xử lý.

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Lưu giữ | Theo thời gian, đọc lại được | Queue xoá khi xử lý xong |
| Routing | Topic và key | Exchange, routing key |
| Exactly-once | Có, trong phạm vi Kafka | Không |

### Polling, long polling, SSE và WebSocket
Với HTTP thường, client hỏi thì server mới trả lời. Có bốn cách để client nhận dữ liệu mới, nên chọn cách đơn giản nhất đủ dùng.

```mermaid
flowchart TD
  P["Polling: hỏi mỗi N giây"] --> L["Long polling: server giữ request"]
  L --> S["SSE: một chiều, server ghi từng sự kiện"]
  S --> W["WebSocket: kênh hai chiều luôn mở"]
```

### Khi nào dùng SSE, khi nào dùng WebSocket
**SSE** gửi text một chiều, đủ cho thông báo, giá và tiến độ. **WebSocket** hợp với chat, game, nhưng server phải giữ kết nối nên khó scale hơn.

- Mỗi node cần đủ bộ nhớ và file descriptor.
- Heartbeat phải ngắn hơn idle timeout của load balancer.
- Message phải tới đúng node đang giữ user.
- Client kết nối lại bằng backoff có jitter.

### Gửi dữ liệu tới hàng triệu thiết bị với MQTT và QUIC
Thiết bị đăng ký topic trên broker MQTT và chọn mức QoS. QUIC chạy trên UDP, mất gói chỉ chặn stream có dữ liệu trong gói đó.

- Một lệnh publish MQTT tới mọi thiết bị đăng ký topic.
- Order book gửi snapshot kèm số sequence, sau đó chỉ gửi thay đổi.
- Gộp các cập nhật và gửi khoảng 100 ms một lần.
- QUIC tự gửi lại gói bị mất và là nền của HTTP/3.

### Phát hiện gian lận thanh toán trong 100 ms
Bước chấm điểm rủi ro chạy đồng bộ vì khách đang chờ. Tính đặc trưng và học từ phản hồi chạy bất đồng bộ qua Kafka.

```mermaid
flowchart TD
  P["Payment service"] -->|đồng bộ| R["Risk API chấm điểm"]
  R --> C["Redis: bộ đếm vận tốc"]
  R -->|lỗi, quá hạn| F["Fail-open có điều kiện"]
  P -->|bất đồng bộ| K["Kafka: đặc trưng, phản hồi"]
```

### Ghi nhớ
- Kafka giữ message để đọc lại, RabbitMQ xoá sau khi xử lý.
- Kafka có exactly-once trong phạm vi Kafka.
- Dữ liệu một chiều dùng SSE, hai chiều dùng WebSocket.
- Scale WebSocket cần cách chuyển message tới đúng node.
### Điểm phỏng vấn
- Kafka có exactly-once không? → Có, nhờ idempotent producer và transaction, trong Kafka.
- Khi nào dùng SSE thay WebSocket? → Khi chỉ server cần gửi dữ liệu xuống.
- Risk API quá hạn thì sao? → Cho giao dịch nhỏ qua, bắt xác thực hoặc chặn giao dịch lớn.
### Lỗi thường gặp
- Nghĩ rằng scale WebSocket chỉ cần thêm máy.
- Nói Kafka không có exactly-once, như một số bảng so sánh vẫn ghi.
- Nói QUIC gửi lại gói TCP bị mất, trong khi QUIC chạy trên UDP.
::::

Một app bóng đá đẩy tỉ số trực tiếp cho 1 triệu người xem qua WebSocket. Có bàn thắng, tải lên cao, một node giữ kết nối chết. 200.000 máy mất kết nối, và một giây sau đồng loạt kết nối lại. Các node còn lại phải bắt tay, xác thực, tải lại trạng thái cùng lúc, rồi lần lượt sập theo.

## Dùng SSE khi client chỉ nhận dữ liệu từ server

**Dữ liệu chỉ đi từ server xuống thì dùng SSE. WebSocket dành cho trường hợp hai bên cùng gửi.**

| Cách | Hợp với | Phải biết |
| --- | --- | --- |
| Polling: hỏi lại sau mỗi 30 giây | Số thông báo chưa đọc | Đủ dùng thì đừng dựng gì thêm |
| Server-sent events (SSE): một response HTTP không đóng, server viết thêm từng dòng | Tỉ số, giá, tiến độ xử lý file | Trình duyệt tự nối lại. Nên chạy HTTP/2, vì HTTP/1.1 chỉ cho khoảng sáu kết nối tới một tên miền |
| WebSocket: kênh hai chiều | Chat, game, soạn chung tài liệu | Tự lo xác thực, kết nối lại, và heartbeat để biết bên kia còn sống |

Load balancer hay cắt kết nối im lặng, nên nhịp heartbeat phải ngắn hơn idle timeout của nó. App tỉ số ở trên chỉ gửi một chiều nên dùng SSE là đủ.

## Tách WebSocket gateway và chọn broker phía sau

**Để gateway riêng giữ kết nối và nhận message qua broker, nhờ vậy deploy service nghiệp vụ không ngắt kết nối của người dùng.**

```mermaid
flowchart TB
  S["Service nghiệp vụ"] --> K["Kafka / Redis pub/sub"]
  K --> G1["Gateway WebSocket 1"] --> C1["Client"]
  K --> G2["Gateway WebSocket 2"] --> C2["Client"]
```

Một triệu kết nối mở vẫn cần bộ nhớ và file descriptor. Gateway chỉ giữ kết nối và chuyển tin, nên thêm gateway là thêm sức chứa.

Để tránh mọi máy kết nối lại cùng lúc:

- Client chờ một khoảng ngẫu nhiên, lần sau chờ lâu hơn (backoff có jitter). 200.000 máy rải ra trong 30 giây thì mỗi giây chưa tới 7.000.
- Server giới hạn số bắt tay mỗi giây.

Chọn broker theo việc message có còn cần sau khi gửi không:

| Nhu cầu | Chọn |
| --- | --- |
| Tin cũ không ai cần, như tỉ số | Redis pub/sub |
| Sự kiện còn dùng ở chỗ khác, hoặc cần đọc lại | Kafka |
| Mỗi message là một việc phải làm, chia theo routing key hay hẹn giờ | RabbitMQ |
| Thiết bị yếu, mạng chập chờn, như cảm biến, khoá cửa | MQTT, chọn mức giao: 0 có thể mất, 1 có thể trùng, 2 đúng một lần và chậm nhất |

Xem thêm [bài so sánh](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/) Kafka và RabbitMQ.

## Chấm điểm gian lận thanh toán trong 100 ms

**Bước khách phải chờ thì gọi đồng bộ và chỉ đọc số đã tính sẵn. Mọi việc khác đi qua Kafka.**

Đề hay gặp: 50 triệu giao dịch mỗi ngày, đỉnh khoảng 3.000 mỗi giây, chấm rủi ro trước khi cho qua, p99 dưới 100 ms.

| Việc | Cách chạy |
| --- | --- |
| Chấm rủi ro | Payment gọi Risk API qua gRPC với deadline 100 ms, nhận `ALLOW`, `REVIEW` hoặc `DENY` |
| Tính đặc trưng, học từ giao dịch bị khiếu nại vài tuần sau | Qua Kafka |

Risk API không được quét database. Nó đọc số tính sẵn trong Redis, ví dụ thẻ này quẹt mấy lần trong một giờ qua:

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

Gộp các lệnh vào một pipeline hoặc Lua script để chỉ tốn một lượt đi về.

Risk API không trả lời kịp mà cho qua hết thì kẻ gian chờ đúng lúc đó, chặn hết thì mất doanh thu. Mình chia theo số tiền:

- Giao dịch nhỏ: cho qua và chấm lại sau.
- Giao dịch lớn: bắt nhập OTP.

Luật mới thì cho chạy một thời gian chỉ ghi nhận, chưa chặn ai.

## Bài tập

### Bài 1: Chọn polling, SSE, WebSocket hay MQTT

Chọn polling, SSE, WebSocket hoặc MQTT và giải thích: (a) số thông báo chưa đọc trên web; (b) tài liệu nhiều người cùng soạn; (c) nhiệt độ từ 50.000 cảm biến trong kho lạnh, mạng hay rớt, và lệnh bật tắt gửi ngược lại cho chúng.

::::deep[Lời giải Bài 1]
(a) Polling mỗi 30 tới 60 giây. Dữ liệu nhỏ, trễ nửa phút không ai phiền. Trang đã có sẵn kết nối SSE cho việc khác thì đi chung luôn.

(b) WebSocket. Hai bên gửi liên tục, mỗi lần gõ là một message nhỏ. Cần thêm OT hoặc CRDT để ghép các chỉnh sửa, và cho những người cùng tài liệu vào chung một kênh pub/sub.

(c) MQTT. Kết nối nhẹ, có mức giao để chọn: số đo gửi mỗi phút thì QoS 0, mất một số không sao; lệnh bật tắt thì QoS 1 và viết lệnh dạng "đặt thành bật" để nhận hai lần vẫn đúng. MQTT còn báo được khi một thiết bị rớt mạng (last will).
::::

### Bài 2: Xử lý khi Risk API quá deadline

AI viết Payment gọi Risk API, quá deadline thì trả `DENY` "cho an toàn". Bạn nghĩ sao, đề xuất cách khác, và khi nào thì `DENY` là đúng?

::::deep[Lời giải Bài 2]
Cách này chặn được gian lận nhưng cũng chặn luôn khách thật. Risk API chậm 5 phút thì trong 5 phút đó không ai mua được gì.

Cách khác: giữ vài luật đơn giản chạy ngay trong Payment, như hạn mức và danh sách đen. Khi quá hạn thì dùng tạm các luật này, giao dịch nhỏ cho qua, giao dịch lớn thì `REVIEW` hoặc OTP. Ghi lại sự kiện để chấm bù sau, và đặt cảnh báo khi tỉ lệ quá hạn tăng.

`DENY` đúng khi một giao dịch lọt qua đắt hơn nhiều so với một lần bán hụt: chuyển khoản giá trị lớn, tài khoản vừa mở, hoặc lúc đang bị tấn công.
::::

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
