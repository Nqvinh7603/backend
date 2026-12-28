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

Một app bóng đá đẩy tỉ số trực tiếp cho 1 triệu người xem qua WebSocket. Có bàn thắng, tải lên cao, một node giữ kết nối chết. 200.000 máy trên node đó mất kết nối cùng lúc, và cùng một giây sau chúng đồng loạt gọi lại. Các node còn sống nhận cả đống bắt tay, xác thực, tải lại trạng thái, rồi lần lượt chết theo.

Có hai câu cần hỏi ở đây. Người xem tỉ số có cần WebSocket không? Và nếu cần thì ai giữ một triệu kết nối đó?

## Chỉ cần nghe thì SSE là đủ

Cách đơn giản nhất để biết có gì mới là hỏi lại sau mỗi 30 giây (polling). Với số thông báo chưa đọc thì vậy là ổn, đừng dựng gì thêm.

Cần nhanh hơn mà dữ liệu chỉ đi một chiều từ server xuống, như tỉ số, giá, tiến độ xử lý file, thì dùng server-sent events (SSE). Đó là một response HTTP không đóng lại, server viết thêm từng dòng khi có tin. Trình duyệt tự nối lại khi đứt. Nên chạy trên HTTP/2, vì với HTTP/1.1 trình duyệt chỉ mở được khoảng sáu kết nối tới một tên miền.

WebSocket mở một kênh hai chiều, hợp với chat, game, soạn chung tài liệu. Đổi lại bạn tự lo mọi thứ trình duyệt vừa làm giúp: heartbeat để biết bên kia còn sống, xác thực, kết nối lại. Load balancer cũng hay cắt những kết nối im lặng, nên nhịp heartbeat phải ngắn hơn idle timeout của nó.

App tỉ số ở trên chỉ đẩy một chiều. SSE đủ rồi.

## Để việc giữ kết nối ở một chỗ riêng

Dù chọn cách nào, một triệu kết nối mở vẫn cần bộ nhớ và file descriptor. Để chúng ngay trong service nghiệp vụ thì mỗi lần deploy là một lần đuổi hết mọi người ra.

```mermaid
flowchart TB
  S["Service nghiệp vụ"] --> K["Kafka / Redis pub/sub"]
  K --> G1["Gateway WebSocket 1"] --> C1["Client"]
  K --> G2["Gateway WebSocket 2"] --> C2["Client"]
```

Gateway chỉ giữ kết nối và chuyển tin. Service nghiệp vụ gửi một message vào broker, gateway nào có người cần thì đẩy xuống. Thêm gateway là thêm sức chứa.

Phần còn lại nằm ở client. Kết nối đứt thì chờ một khoảng ngẫu nhiên rồi mới gọi lại, lần sau chờ lâu hơn (backoff có jitter). 200.000 máy rải ra trong 30 giây thì mỗi giây chưa tới 7.000, các node còn lại chịu được. Server cũng nên giới hạn số bắt tay mỗi giây để tự bảo vệ.

Khi bên nhận là thiết bị yếu, mạng chập chờn, như cảm biến hay khoá cửa, thì có MQTT. Thiết bị đăng ký topic và chọn mức giao: 0 có thể mất, 1 có thể trùng, 2 đúng một lần và chậm nhất.

Còn broker ở phía sau, chọn theo số phận của message. Tỉ số cũ không ai cần nữa thì Redis pub/sub cũng xong. Khi sự kiện còn được dùng ở chỗ khác, hoặc cần đọc lại, mình chọn Kafka. Khi mỗi message là một việc phải làm, cần chia theo routing key hay hẹn giờ, thì RabbitMQ. [Bài so sánh](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/) đi qua từng trường hợp.

## Chấm gian lận trong 100 ms

Đề hay gặp: 50 triệu giao dịch mỗi ngày, đỉnh khoảng 3.000 mỗi giây, phải chấm rủi ro trước khi cho qua, p99 dưới 100 ms.

Bắt đầu bằng cách chia việc theo người đang chờ. Khách đang nhìn màn hình thanh toán, nên bước chấm phải đồng bộ: Payment gọi Risk API qua gRPC với deadline 100 ms, nhận về `ALLOW`, `REVIEW` hoặc `DENY`. Mọi thứ khác, như tính đặc trưng, học từ những giao dịch bị khiếu nại vài tuần sau, thì đi qua Kafka.

Muốn kịp 100 ms thì Risk API không được quét database. Nó đọc những con số đã tính sẵn trong Redis, ví dụ thẻ này quẹt mấy lần trong một giờ qua:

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

Mỗi giao dịch là một phần tử có điểm là thời gian, xoá phần cũ hơn một giờ rồi đếm. Gộp mấy lệnh vào một pipeline hoặc Lua script để chỉ tốn một lượt đi về.

Rồi người phỏng vấn sẽ hỏi: Risk API không trả lời kịp thì sao? Cho qua hết thì kẻ gian chờ đúng lúc đó, chặn hết thì mất doanh thu. Mình trả lời theo số tiền: giao dịch nhỏ cho qua và chấm lại sau, giao dịch lớn thì bắt nhập OTP. Đưa luật mới vào cũng nên cẩn thận, cho chạy một thời gian chỉ ghi nhận mà chưa chặn ai.

## Bài tập

### Bài 1: Chọn đường đẩy

Chọn polling, SSE, WebSocket hoặc MQTT và giải thích: (a) số thông báo chưa đọc trên web; (b) tài liệu nhiều người cùng soạn; (c) nhiệt độ từ 50.000 cảm biến trong kho lạnh, mạng hay rớt, và lệnh bật tắt gửi ngược lại cho chúng.

::::deep[Lời giải Bài 1]
(a) Polling mỗi 30 tới 60 giây. Dữ liệu nhỏ, trễ nửa phút không ai phiền. Trang đã có sẵn kết nối SSE cho việc khác thì đi chung luôn.

(b) WebSocket. Hai bên gửi liên tục, mỗi lần gõ là một message nhỏ. Cần thêm OT hoặc CRDT để ghép các chỉnh sửa, và cho những người cùng tài liệu vào chung một kênh pub/sub.

(c) MQTT. Kết nối nhẹ, có mức giao để chọn: số đo gửi mỗi phút thì QoS 0, mất một số không sao; lệnh bật tắt thì QoS 1 và viết lệnh dạng "đặt thành bật" để nhận hai lần vẫn đúng. MQTT còn báo được khi một thiết bị rớt mạng (last will).
::::

### Bài 2: Risk API quá hạn thì chặn

AI viết Payment gọi Risk API, quá deadline thì trả `DENY` "cho an toàn". Bạn nghĩ sao, đề xuất cách khác, và khi nào thì `DENY` là đúng?

::::deep[Lời giải Bài 2]
An toàn cho bên chống gian lận, còn cửa hàng thì đóng cửa. Risk API chậm 5 phút là 5 phút không ai mua được gì.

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
