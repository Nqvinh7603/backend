---
title: "Giao tiếp trong system design, phần 2: Kafka hay RabbitMQ, đẩy realtime và case study phát hiện gian lận"
description: "Chọn Kafka hay RabbitMQ cho giao tiếp bất đồng bộ (bổ sung chỗ hay bị bỏ sót), bốn cách server đẩy dữ liệu xuống client (polling, long polling, SSE, WebSocket), MQTT cho hàng triệu thiết bị và order book, QUIC nói cho đúng, và một case study đầy đủ: thiết kế hệ thống phát hiện gian lận thanh toán trong 45 phút."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: system-design
tags: [system-design, websocket, mqtt, kafka, rabbitmq, fraud-detection]
---

> Cụm bài **Giao tiếp trong system design**: [1. Đường đi của một message, REST hay gRPC](/posts/giao-tiep-dong-bo-rest-grpc-http2) · **2. Bất đồng bộ, realtime và case study phát hiện gian lận**

Phần 1 nói về gọi đồng bộ giữa backend. Phần này đi tiếp hai hướng: backend nói với nhau qua message broker, và server chủ động đẩy dữ liệu xuống client. Cuối bài là case study phát hiện gian lận dùng cả hai.

:::summary
- Kafka (**event streaming**): throughput cao, đọc lại được, scale theo partition. RabbitMQ: định tuyến linh hoạt, TTL, delay, ack xong là xoá.
- Kafka **có** exactly-once trong phạm vi Kafka (idempotent producer + transaction).
- Server đẩy xuống: polling < long polling < SSE (một chiều) < WebSocket (hai chiều, khó scale).
- Phát tới hàng triệu thiết bị: MQTT với topic và QoS; trình duyệt dùng MQTT qua WebSocket.
- QUIC trên UDP tự gửi lại gói của nó, nên mất một gói chỉ chặn một stream.
- Chấm gian lận đồng bộ với ngân sách chặt; học và điều tra bất đồng bộ qua Kafka.

**Hình dung:** Kafka là cuốn nhật ký ai cũng đọc lại được; RabbitMQ là bưu điện phân thư rồi bỏ phong bì; WebSocket là cuộc gọi luôn mở.
:::

::::sheet
### Kafka hay RabbitMQ
**Kafka** là nền tảng event streaming: throughput cao, giữ message để đọc lại. **RabbitMQ** là message broker: định tuyến linh hoạt, TTL, delay, xoá message khi đã xử lý.

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Lưu giữ | Theo thời gian, đọc lại được | Xoá khi xử lý xong |
| Định tuyến | Topic và key | Exchange, routing key |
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
- Định tuyến message tới đúng node giữ user
- Bão kết nối lại khi một node chết

### Phát tới hàng triệu thiết bị
Dùng **publish/subscribe** qua broker như **MQTT** với topic và QoS; trình duyệt nói MQTT qua WebSocket. **QUIC** chạy trên UDP, mất một gói chỉ chặn đúng một stream.

- MQTT: bật mọi thiết bị IoT một lúc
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
- Kafka giữ để đọc lại; RabbitMQ định tuyến rồi xoá.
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

## 1. Bất đồng bộ giữa backend: Kafka hay RabbitMQ

**Ý chính:** Kafka thiên về event streaming (throughput, giữ dữ liệu); RabbitMQ thiên về định tuyến và tính năng hàng đợi.

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Delivery guarantee | At-most-once, at-least-once; exactly-once trong phạm vi Kafka | At-most-once, at-least-once (publisher confirm + ack) |
| Throughput | Rất cao, scale theo partition (hàng triệu message/giây cả cụm) | Thấp hơn một bậc (hàng chục tới vài trăm nghìn/giây cả cụm) |
| Định tuyến | Chỉ theo topic và key | Exchange, routing key, header |
| Lưu giữ | Đọc lại được | Xoá khi xử lý xong (trừ RabbitMQ Streams) |
| Tính năng khác | Connect, Streams, schema registry | Dead letter, TTL, delay, priority, request-reply |

Cách chọn broker ở [message broker và cách chọn](/posts/message-broker-va-cach-chon); vì sao Kafka nhanh ở [Kafka vì sao nhanh và bền](/posts/kafka-vi-sao-nhanh-va-ben).

:::pitfall[Bảng so sánh Kafka và RabbitMQ hay gặp thiếu hai điểm quan trọng]{level=mid}
- **Kafka có exactly-once**, nhưng chỉ **trong Kafka**; ghi ra database hay gọi API ngoài vẫn cần consumer idempotent.
- **RabbitMQ giờ cũng giữ được message**: RabbitMQ Streams (từ 3.9) là log đọc lại được.
:::

::::deep[Exactly-once của Kafka, độ bền RabbitMQ và con số throughput]
- Idempotent producer (mặc định bật từ Kafka 3.0) chống ghi trùng khi retry; transaction cho phép đọc, xử lý, ghi và commit offset như một khối.
- RabbitMQ Streams là log chỉ ghi thêm, đọc như Kafka. Quorum queue thay mirrored queue cho độ bền.
- Các con số hay gặp (Kafka ~10M, RabbitMQ ~500K message/giây) là bậc độ lớn cho cả cụm trong điều kiện thuận lợi, không phải cho một node. Throughput RabbitMQ còn tuỳ loại queue.
- Latency: Kafka ghi tuần tự xuống đĩa, consumer pull, thường vài ms; RabbitMQ giữ trong RAM trước, broker push, latency thấp ở tải vừa. Kafka giữ theo thời gian hoặc dung lượng.
- Kafka không lọc sẵn message; RabbitMQ định tuyến và lọc linh hoạt. Bài message broker còn có các bài toán gọi đồng bộ không giải được, và cách chọn giữa database-as-queue, Redis, RabbitMQ, Kafka.
::::

## 2. Server đẩy dữ liệu xuống client

**Ý chính:** có bốn cách từ đơn giản tới mạnh; chọn cái đơn giản nhất đủ dùng.

| Cách | Hoạt động | Hợp với | Điểm yếu |
| --- | --- | --- | --- |
| Polling | Client hỏi mỗi N giây | Cập nhật thưa | Request rỗng, trễ tới N giây |
| Long polling | Server giữ request tới khi có dữ liệu | Khi không dùng được SSE, WebSocket | Mở lại request sau mỗi lần |
| SSE | Một response HTTP mở mãi | Một chiều: thông báo, giá, tiến độ | Chỉ text |
| WebSocket | Nâng cấp HTTP thành kênh hai chiều | Chat, game, cộng tác, đặt lệnh | Có trạng thái, khó scale và cân bằng tải |

```mermaid
flowchart LR
  P[Service nghiệp vụ] --> K[Kafka hoặc Redis pub/sub]
  K --> G1[Gateway WebSocket 1]
  K --> G2[Gateway WebSocket 2]
  G1 --> C1[Client A]
  G1 --> C2[Client B]
  G2 --> C3[Client C]
```

Lớp **gateway WebSocket** chỉ giữ kết nối, nghe Kafka hoặc Redis pub/sub rồi đẩy đúng client.

:::tradeoff[SSE hay WebSocket]{level=mid}
Client chỉ **nhận** (thông báo, giá cổ phiếu, tiến độ job): SSE. Client cũng **gửi** liên tục (chat, game): WebSocket.
:::

::::deep[SSE và WebSocket chi tiết]
- **SSE:** là HTTP thường, đi qua proxy, CDN, load balancer dễ dàng; trình duyệt tự kết nối lại và gửi `Last-Event-ID` để nhận tiếp từ chỗ dừng. Một chiều, chỉ text. Với HTTP/2, nhiều luồng SSE dùng chung một connection.
- **WebSocket:** hai chiều, gửi binary, overhead mỗi message rất nhỏ. Nhưng tự lo kết nối lại, heartbeat, xác thực, và một số proxy cắt kết nối rảnh.
- Service nghiệp vụ không cần biết client đang nối vào node nào.
- Long polling trả về khi có dữ liệu hoặc hết hạn; polling hợp khi chấp nhận trễ. HTTP vốn là client hỏi, server trả lời.
::::

::::deep[Scale WebSocket tới một triệu kết nối]
- **Bộ nhớ:** mỗi kết nối tốn buffer và trạng thái, thường 10–50 KB tuỳ framework. 1 triệu kết nối × 20 KB ≈ 20 GB, chia cho 10–20 node gateway.
- **File descriptor:** mỗi kết nối là một fd. Tăng `ulimit -n` và `fs.file-max`; một node giữ vài trăm nghìn kết nối là bình thường với Netty.
- **Load balancer:** đặt idle timeout dài hơn chu kỳ heartbeat (ví dụ heartbeat 30 giây, timeout 60–120 giây), nếu không LB sẽ cắt kết nối rảnh.
- **Phân phối message:** gateway cần biết user nào nối vào node nào. Cách đơn giản: mọi gateway nghe chung một topic, tự lọc user của mình (tốn băng thông khi đông). Cách tốt hơn: lưu bản đồ `user → gateway` trong Redis và gửi thẳng tới node đó.
- **Bão kết nối lại:** khi một node chết, hàng trăm nghìn client cùng kết nối lại một lúc. Client phải chờ ngẫu nhiên (backoff có jitter), server rate limit ở bước bắt tay.
- **Triển khai:** rút dần kết nối khỏi node trước khi tắt (drain), báo client chuyển node có kiểm soát.
::::

## 3. Phát tới rất nhiều thiết bị: MQTT và order book

**Ý chính:** một sự kiện cần tới hàng triệu thiết bị thì dùng pub/sub qua broker như MQTT.

**MQTT**: pub/sub nhẹ cho thiết bị yếu; client đăng ký **topic** (`home/42/light`), broker (EMQX, Mosquitto, HiveMQ) phát tới mọi người đăng ký; header nhỏ nhất 2 byte.

:::til[Ba mức QoS của MQTT và hai tính năng hay bị quên]{level=mid}
| QoS | Đảm bảo |
| --- | --- |
| 0 | Gửi một lần, có thể mất (at-most-once) |
| 1 | Gửi tới khi được xác nhận, có thể trùng (at-least-once) |
| 2 | Bắt tay bốn bước, đúng một lần (exactly-once), chậm nhất |

**Retained message:** client mới đăng ký nhận ngay message cuối của topic. **Last will:** broker tự phát message khi client mất kết nối bất thường.
:::

**Order book** (sổ lệnh) cập nhật hàng trăm lần mỗi giây, nên không đẩy nguyên sổ:

1. Client tải **snapshot** kèm sequence.
2. Sau đó chỉ nhận **diff**, sequence tăng dần; hụt sequence thì tải lại snapshot.
3. Server **gộp** cập nhật (conflate), ví dụ 100 ms một lần.

::::deep[Thêm về MQTT và order book]
- Tình huống điển hình: bật mọi thiết bị IoT, cập nhật order book cho mọi người đang xem; trình duyệt nói MQTT qua WebSocket.
- MQTT bất đồng bộ, hỗ trợ broadcast. Retained message cho client mới trạng thái hiện tại; last will dùng để báo thiết bị offline.
- Diff là mức giá nào đổi khối lượng. Gộp 100 ms vì mắt người không đọc nhanh hơn thế.
::::

## 4. QUIC: nói cho đúng

**Ý chính:** QUIC chạy trên UDP, gộp bắt tay transport với TLS 1.3, mỗi stream độc lập; đó là nền của HTTP/3.

| | QUIC |
| --- | --- |
| Được | 1 RTT (kết nối lại có thể 0-RTT); hết head-of-line blocking của TCP; đổi Wi-Fi sang 4G không mất kết nối (connection ID) |
| Mất | UDP ít được tối ưu bằng TCP, có mạng còn chặn; mã hoá từng gói tốn CPU |

:::pitfall[QUIC không "gửi lại gói TCP bị mất"]{level=mid}
QUIC không dùng TCP. Nó tự đánh số gói, tự gửi lại **dữ liệu của stream bị ảnh hưởng** ngay trên UDP, nên mất một gói chỉ làm chậm đúng stream đó.
:::

::::deep[QUIC trong MQTT và chuyện gửi lại]
- Router và hệ điều hành tối ưu TCP tốt hơn UDP; một số mạng doanh nghiệp còn chặn UDP.
- EMQX dùng QUIC cho MQTT trên mạng di động.
- Câu "gửi lại gói TCP bị mất" hay gặp khi liệt kê độ tin cậy của QUIC. QUIC tự phát hiện mất và gửi lại trong gói QUIC mới; TCP thì buộc mọi thứ phía sau phải chờ.
- Bảng so sánh HTTP/1.1, 2 và 3 ở bài [web và HTTP](/posts/web-va-rest-api).
::::

## 5. Case study: hệ thống phát hiện gian lận thanh toán

**Ý chính:** chấm rủi ro **đồng bộ** trong đường thanh toán, tính đặc trưng và học **bất đồng bộ** qua Kafka; câu khó nhất là lỗi thì cho qua hay chặn.

**Yêu cầu.**

| FR (chọn ba) | NFR |
| --- | --- |
| Chấm rủi ro trước khi trừ tiền: cho qua, xem xét, chặn | p99 < 100 ms (cả luồng thanh toán ~1 giây) |
| Sửa luật không cần deploy | Availability 99,99% |
| Ghi nhận phản hồi (chargeback, mất thẻ) | Không chấm một giao dịch ra hai kết quả; luật mới hiệu lực trong 1 phút |

**Ước lượng.** 50 triệu giao dịch/ngày → ~600 TPS, đỉnh ×5 ≈ 3K TPS. Mỗi lần chấm đọc ~20 bộ đếm → ~60K lệnh Redis/giây ở đỉnh. Sự kiện ~1 KB × 50 triệu = 50 GB/ngày, ~18 TB/năm.

**API và data model.** `POST /v1/risk/assessments` trả `{decision: ALLOW|REVIEW|DENY, score, reasons[]}`, idempotent theo `transaction_id`; `POST /v1/risk/feedback` ghi nhãn. Bộ đếm vận tốc ở Redis, quyết định ở PostgreSQL, lịch sử ở kho phân tích.

```mermaid
flowchart LR
  PAY[Payment service] -->|gRPC, deadline 100 ms| RISK[Risk API]
  RISK --> RULE[Rule engine]
  RISK --> FEAT[(Redis: bộ đếm vận tốc)]
  RISK --> MODEL[Model scoring]
  RISK -->|ghi quyết định| DB[(PostgreSQL)]
  RISK -->|sự kiện| K[Kafka]
  K --> STREAM[Stream processor]
  STREAM --> FEAT
  K --> DW[(Kho phân tích)]
  DW --> TRAIN[Huấn luyện offline]
  TRAIN --> MODEL
```

**Deep dive.**

| Điểm | Cách làm |
| --- | --- |
| Đường đồng bộ ngắn | Đặc trưng tính sẵn trong Redis, luật trong bộ nhớ, mô hình cùng process |
| Bộ đếm vận tốc | Stream processor (Kafka Streams, Flink) cập nhật; Risk API tự tăng bộ đếm chính vì hai giao dịch cách 200 ms stream chưa kịp |
| Luật thay đổi nóng | Có version, tải lại mỗi 30 giây; chạy shadow trước khi chặn |
| Vòng phản hồi | Chargeback sau vài tuần thành nhãn; mô hình mới chạy shadow rồi canary |

:::tradeoff[Khi Risk API lỗi hay quá hạn: cho qua hay chặn]{level=senior}
**Fail-open** giữ doanh thu nhưng kẻ gian lợi dụng lúc sập; **fail-closed** chặn cả giao dịch hợp lệ. Hay dùng **fail-open có điều kiện**: luật dự phòng tối giản (hạn mức, danh sách đen cục bộ); giao dịch nhỏ cho qua, lớn thì REVIEW hoặc OTP, 3-D Secure; chấm lại bất đồng bộ sau.
:::

::::deep[Chi tiết API, yêu cầu, ước lượng và fail-open]
**API đầy đủ.**

- `POST /v1/risk/assessments` với `transaction_id`, `user_id`, `amount`, `currency`, `card_fingerprint`, `device_id`, `ip`, `merchant_id` → `{decision: ALLOW|REVIEW|DENY, score, reasons[]}`. Idempotent theo `transaction_id`.
- `POST /v1/risk/feedback` với `transaction_id`, `label` (FRAUD, LEGIT), `source` (chargeback, analyst).

**Data model.** `risk_decision(transaction_id PK, score, decision, rule_hits jsonb, model_version, created_at)`; `rule(id, expression, action, priority, enabled, version)`; `label(transaction_id, label, source, created_at)`. Bộ đếm vận tốc ở Redis, lịch sử ở kho phân tích.

- Bộ đếm ví dụ: số giao dịch của thẻ trong 1 giờ, số thẻ khác nhau trên một thiết bị. 60K lệnh/giây thì một cụm Redis nhỏ là đủ; 18 TB/năm đi vào kho phân tích.
- Không truy vấn kho phân tích trên đường đồng bộ; mô hình có thể nằm cùng máy. Luật lưu trong database, tải lại cả khi có sự kiện. Huấn luyện lại offline.
- REVIEW: giữ giao dịch, đưa vào hàng đợi điều tra; kết quả điều tra cũng thành nhãn.
- Idempotent nghĩa là gọi lại trả đúng quyết định cũ. Chạy luật mới ở chế độ "chỉ ghi nhận" (shadow); Risk API nhận sự kiện "luật đổi" qua Kafka.
- Fail-open: khách không bị ảnh hưởng, doanh thu giữ nguyên. Fail-closed: an toàn tuyệt đối nhưng mất doanh thu và uy tín. Luật dự phòng chạy ngay trong Payment service; mọi giao dịch được cho qua kiểu này đều được chấm lại.
::::

::::deep[Bộ đếm vận tốc bằng Redis và cách trình bày trong 45 phút]
Đếm số giao dịch của một thẻ trong 1 giờ bằng sorted set (cửa sổ trượt chính xác):

```java
// Thực hiện trong một pipeline hoặc Lua script để giữ một round trip
String key = "vel:card:" + cardFingerprint + ":1h";
long now = System.currentTimeMillis();
redis.zadd(key, now, transactionId);                 // thêm giao dịch hiện tại
redis.zremrangeByScore(key, 0, now - 3_600_000);     // bỏ phần ngoài cửa sổ 1 giờ
long count = redis.zcard(key);                       // số giao dịch trong 1 giờ qua
redis.expire(key, 3_700);                            // tự dọn khi thẻ không còn giao dịch
```

Sorted set chính xác nhưng tốn bộ nhớ theo số giao dịch. Với bộ đếm lớn, dùng các ô theo phút (`INCR` vào khoá theo phút, cộng 60 ô gần nhất) để đổi một chút độ chính xác lấy bộ nhớ cố định. Đếm số **giá trị khác nhau** (số thẻ trên một thiết bị) thì dùng HyperLogLog.

Phân bổ 45 phút:

| Phút | Nội dung |
| --- | --- |
| 0–7 | Ba FR, NFR có số (p99 100 ms, 99,99%), ngoài phạm vi: KYC, chống rửa tiền |
| 7–11 | Ước lượng: 3K TPS đỉnh, 60K lệnh Redis/giây, 50 GB/ngày |
| 11–22 | API, data model, sơ đồ đồng bộ và bất đồng bộ |
| 22–38 | Deep dive: ngân sách latency, bộ đếm vận tốc, luật thay đổi nóng, fail-open có điều kiện |
| 38–45 | Bottleneck (Redis nóng theo thẻ phổ biến, model chậm), giám sát tỉ lệ chặn, vòng phản hồi |

Chỉ số cần theo dõi khi vận hành: tỉ lệ chặn, tỉ lệ REVIEW, tỉ lệ gian lận lọt (từ chargeback), p99 của Risk API, và số lần rơi vào fail-open. Tỉ lệ chặn đột ngột tăng thường là lỗi luật, không phải gian lận tăng.
::::

**Bottleneck và lỗi.** Redis nóng nhất: cụm có replica, timeout vài ms, thiếu đặc trưng thì chấm bằng phần còn lại. Mô hình chậm: giới hạn thời gian, quá hạn chỉ dùng luật. Kafka chậm chỉ làm đặc trưng cũ đi vài giây.

## Bài tập

### Bài 1: Chọn cơ chế đẩy cho ba tình huống

**Đề (tự đặt):** chọn polling, long polling, SSE, WebSocket hoặc MQTT, và giải thích cho từng trường hợp:

- (a) số thông báo chưa đọc trên web;
- (b) tài liệu soạn chung nhiều người;
- (c) tỉ số bóng đá trực tiếp cho 1 triệu người xem trên app.

::::deep[Lời giải bài 1]
- **(a) SSE**, hoặc polling 30–60 giây nếu muốn đơn giản tối đa. Dữ liệu một chiều, ít, trễ vài giây chấp nhận được. SSE đi qua mọi proxy và tự kết nối lại.
- **(b) WebSocket.** Hai chiều, liên tục, mỗi thao tác gõ phím là một message nhỏ, cần latency thấp. Thêm thuật toán hợp nhất chỉnh sửa (OT hoặc CRDT) và gắn mọi người cùng tài liệu vào cùng một node hoặc cùng một kênh pub/sub.
- **(c) MQTT hoặc SSE qua lớp fan-out, cộng CDN cho phần ít đổi.** Một triệu người cùng nhận một message: đây là bài broadcast. Broker pub/sub (MQTT, hoặc gateway SSE nghe Kafka) phát cùng một sự kiện; gộp cập nhật theo nhịp vài giây; client kết nối lại có jitter để tránh bão kết nối khi có bàn thắng.
::::

## Ghi nhớ

- [ ] Kafka vs RabbitMQ: delivery guarantee, throughput, định tuyến, lưu giữ.
- [ ] Exactly-once của Kafka chỉ đúng trong Kafka.
- [ ] Chọn polling, long polling, SSE, WebSocket theo nhu cầu; đơn giản nhất đủ dùng.
- [ ] MQTT có ba mức QoS; order book đẩy bằng snapshot cộng diff.
- [ ] QUIC tự gửi lại theo stream, nên hết head-of-line blocking.
- [ ] Phát hiện gian lận: đường đồng bộ ngắn, đường bất đồng bộ, fail-open có điều kiện.

Đọc thêm cho thời AI: [Gọi LLM từ backend: timeout, retry, streaming và fallback](/posts/goi-llm-tu-backend), cùng cách bọc áp cho lời gọi LLM.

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
