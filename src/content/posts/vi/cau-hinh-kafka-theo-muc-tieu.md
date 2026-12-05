---
title: "Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability"
description: "Không cấu hình nào tối đa được cả bốn mục tiêu: xếp hạng throughput, latency, durability, availability trước (hệ thống tài chính khác hệ thống ingestion), rồi chọn giá trị cho producer, consumer, topic và broker theo mặc định của Kafka 4.x; kèm Spring Boot, bẫy auto-commit, CooperativeSticky và KIP-848 và cách duyệt cấu hình AI viết."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, producer-config, consumer-config, offset-commit, spring-kafka, durability]
---

> Cụm bài **Kafka và message broker**: [1. Message broker: 4 bài toán của request-response và cách chọn broker](/posts/message-broker-va-cach-chon) · [2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication](/posts/kafka-vi-sao-nhanh-va-ben) · **3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability**

:::summary
```mermaid
flowchart TD
  G{"Ưu tiên gì?"} -->|Durability| D["acks=all, RF=3, min ISR=2"]
  G -->|Throughput| T["linger.ms, batch.size lớn, zstd"]
  G -->|Latency| L["linger.ms=0, fetch.min.bytes=1"]
  D -.->|đánh đổi| X["Mất 2 broker: partition ngừng ghi"]
```

- Hỏi "ưu tiên gì" trước "`linger.ms` bao nhiêu". Tài chính: durability đầu; ingestion: throughput đầu.
- Durability: `acks=all`, idempotence, RF=3, `min.insync.replicas=2`, tắt unclean election; đổi lại partition ngừng ghi khi mất nhiều broker.
- Throughput: `linger.ms` và `batch.size` lớn, nén `zstd`, nhiều partition. Latency: `linger.ms=0`, `fetch.min.bytes=1`.
- Auto-commit cộng xử lý bất đồng bộ là commit trước khi xong, crash là mất. Commit sau khi ghi idempotent.
- Mặc định đổi theo phiên bản (4.0: `linger.ms=5`, chỉ còn KRaft): đặt tường minh, override theo topic, benchmark rồi tune.

**Đọc tiếp nếu:** bạn sắp tạo topic cho luồng tiền và luồng log trên cùng một cluster, hoặc phải duyệt `application.yml` Kafka do AI viết.
:::

::::sheet
### Xếp hạng bốn mục tiêu
Không bộ tham số nào tối đa cùng lúc **throughput**, **latency**, **durability**, availability. Hỏi "ưu tiên gì" theo nghiệp vụ từng luồng trước.

- **Tài chính**: durability > availability > latency > throughput
- **Nạp data warehouse**: throughput > availability > durability > latency
- Thứ tự đổi khi dữ liệu được dùng cho việc khác

### Producer theo mục tiêu
Producer quyết định phần lớn trade-off. **`linger.ms`** là thời gian chờ gom thêm record vào batch trước khi gửi.

| Tham số | Throughput | Durability |
| --- | --- | --- |
| `acks` | `1` | `all` |
| `linger.ms` | 20 | 5–10 |
| `compression.type` | `zstd` | `lz4` |
| idempotence | `false` | `true` |

### Durability đổi lấy availability
RF=3 với **`min.insync.replicas=2`** và tắt unclean election thì không mất record đã ACK, nhưng broker chết nhiều thì partition ngừng ghi.

```mermaid
flowchart TD
  A["Producer acks=all"] --> B{"ISR còn ≥ 2?"}
  B -->|có| C["Ghi được, không mất"]
  B -->|không| D["NotEnoughReplicas: ngừng ghi"]
```

### Commit offset ở consumer
Quyết định quan trọng nhất: **commit lúc nào**. Mỗi service một `group.id` riêng, dùng assignor cooperative để rebalance không dừng cả group.

```mermaid
flowchart TD
  P["poll"] --> X["Xử lý, ghi DB idempotent"]
  X --> C["Commit offset"]
  C --> P
  X -.->|crash trước commit| R["Đọc lại: trùng, không mất"]
```

### Hai luồng, hai cấu hình
Hai luồng chung cluster có thể cần cấu hình ngược nhau. Đặt **mặc định an toàn ở broker**, override theo topic.

| | Giao dịch ví | Clickstream |
| --- | --- | --- |
| min ISR | 2 | 1 |
| Unclean election | `false` | `true` |
| Partition | 12, key `account_id` | 48, không key |

### Ghi nhớ
- Đặt mặc định tường minh: client 3.0, 4.0 đổi mặc định.
- Thứ tự chỉ được giữ theo key, không toàn cục.
- Spring Kafka cần error handler có DLT.
- Benchmark, monitor, đổi một tham số mỗi lần.
### Điểm phỏng vấn
- Cấu hình không mất message? → `acks=all`, idempotence, RF=3, min ISR 2.
- Auto-commit nguy hiểm khi nào? → Xử lý bất đồng bộ: commit trước khi xong, mất.
- Eager khác cooperative rebalance? → Eager dừng cả group, cooperative chỉ chuyển phần cần.
### Lỗi thường gặp
- Một cấu hình chung cho mọi topic: sai cho ít nhất một topic.
- `try/catch` quanh `send()`: lỗi nằm trong `CompletableFuture`, không bắt được.
- Thiếu DLT: `DefaultErrorHandler` retry 9 lần rồi bỏ record.
::::

## 1. Vấn đề

Ví điện tử (~2.000 giao dịch/giây) và clickstream (150.000 event/giây) chung một cluster, chung một cấu hình. Rolling restart một broker làm clickstream ngừng nhận ghi; tuần sau một pod ví crash với auto-commit và xử lý trên thread pool, mất khoảng 10.000 giao dịch.

## 2. Ý chính

Bốn mục tiêu kéo tham số theo các hướng khác nhau. Tăng một cái là trả giá ở cái khác. **ISR** là các replica đang bắt kịp leader; **unclean election** cho replica tụt lại lên làm leader (có thể mất record đã ACK).

| Mục tiêu | Tham số kéo về phía nó | Trả giá |
| --- | --- | --- |
| **Throughput** | `linger.ms` lớn, `batch.size` lớn, nén, nhiều partition | latency tăng |
| **Latency** | `linger.ms=0`, `fetch.min.bytes=1` | nhiều request nhỏ |
| **Durability** | `acks=all`, RF=3, `min.insync.replicas=2`, idempotence, tắt unclean | availability giảm |
| **Availability** | min ISR thấp, bật unclean election | có thể mất record |

### 2.1 Chọn hồ sơ nào cho từng luồng?

| Hồ sơ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Durability | tiền, đơn hàng, sổ cái | chấp nhận mất để luôn nhận ghi |
| Throughput: `linger.ms` 20–50, `zstd` | log, clickstream, nạp warehouse | từng message cần tới trong vài ms |
| Latency | thông báo, luồng tương tác | tải lớn |
| Availability: min ISR 1, bật unclean | metric, log chấp nhận mất | dữ liệu đã báo "thành công" cho người dùng |

Quy tắc: một luồng một hồ sơ; mặc định broker theo luồng khó tính nhất, override theo topic; đổi một tham số mỗi lần và đo.

## 3. Trong Spring Boot

Service ví ưu tiên durability:

```yaml
spring.kafka:
  producer:
    acks: all
    compression-type: lz4
    properties:
      enable.idempotence: true
      linger.ms: 10
      delivery.timeout.ms: 60000       # phải ≥ linger.ms + request.timeout.ms
  consumer:
    group-id: wallet-balance
    enable-auto-commit: false
    properties:
      partition.assignment.strategy: org.apache.kafka.clients.consumer.CooperativeStickyAssignor
  listener:
    ack-mode: record                   # commit sau mỗi record xử lý xong
    concurrency: 3                     # tổng consumer không vượt số partition
```

Cần thêm `DefaultErrorHandler` với `DeadLetterPublishingRecoverer`: thiếu **DLT** (dead letter topic) thì record retry 9 lần rồi bị bỏ. `KafkaTemplate.send()` bất đồng bộ: bắt lỗi trong `whenComplete`, không phải `try/catch`. Ngôn ngữ khác: client librdkafka (Go, .NET, Python) dùng gần cùng tên khoá nhưng mặc định có thể khác.

::::deep[Consumer: commit offset, rebalance và KIP-848]
- **Auto-commit** commit theo chu kỳ lúc `poll()`. Xử lý đồng bộ thì crash gây **trùng**; xử lý trên thread khác thì crash gây **mất**. Commit sau khi xử lý, và ghi DB idempotent (unique theo event id).
- **Eager rebalance** dừng cả group; **CooperativeSticky** chỉ chuyển partition cần chuyển.
- **KIP-848** (Kafka 4.0): broker điều phối rebalance, bật bằng `group.protocol=consumer`. Khi bật, client không còn dùng `session.timeout.ms`, `heartbeat.interval.ms`, `partition.assignment.strategy`.
- Topic quan trọng: kiểm RF, `min.insync.replicas`, unclean bằng `kafka-configs --describe`, không tin mô tả.
::::

## 4. Làm việc với AI

**Giao cho AI:** dựng docker compose 3 broker KRaft, script `kafka-producer-perf-test` cho nhiều cấu hình, tóm tắt cấu hình mọi topic thành bảng.

**Tự kiểm trong code AI viết:**

- [ ] Producer ghi topic quan trọng có `acks=all` và idempotence.
- [ ] `delivery.timeout.ms` ≥ `linger.ms` + `request.timeout.ms`.
- [ ] Không có auto-commit đi cùng `@Async`, thread pool hay `CompletableFuture` trong listener.
- [ ] Có error handler với DLT và retry có giới hạn.
- [ ] Mặc định AI nhắc tới khớp phiên bản `kafka-clients` trong `pom.xml`.

## 5. Bài tập

### Bài 1: Duyệt cấu hình "không bao giờ mất message"

AI viết cấu hình dưới cho service ví, mô tả "durable, báo lỗi nhanh". Listener gọi `executor.submit(() -> balances.apply(event))` rồi trả về ngay. Tìm lỗi và sửa.

```yaml
producer:
  acks: all
  properties:
    enable.idempotence: true
    linger.ms: 10
    delivery.timeout.ms: 30000
consumer:
  enable-auto-commit: true
```

::::deep[Lời giải Bài 1]
- `delivery.timeout.ms=30000` nhỏ hơn `linger.ms` + `request.timeout.ms` (10 + 30.000): producer ném `ConfigException` lúc khởi động. Muốn báo lỗi nhanh thì giảm cả hai, ví dụ `request.timeout.ms=10000`, `delivery.timeout.ms=15000`.
- Auto-commit cộng executor: offset commit trước khi `apply` xong, pod crash là mất. Tắt auto-commit, xử lý đồng bộ, `ack-mode: record`, ghi DB idempotent.
- Thiếu DLT: record lỗi bị bỏ sau 9 lần retry.
- "Durable" còn phụ thuộc topic: RF 3, `min.insync.replicas=2`, unclean `false`.
::::

### Bài 2: Đọc sự cố mất broker

Cluster 3 broker, hai topic RF=3: `payments` (`min.insync.replicas=2`) và `strict` (`min.insync.replicas=3`). Một broker dừng. Service A (`acks=all`) báo timeout sau 2 phút, service B (`acks=1`) vẫn ghi bình thường. Topic nào bị ảnh hưởng, lỗi gốc là gì, vì sao app chỉ thấy timeout?

::::deep[Lời giải Bài 2]
- `payments` còn 2 replica trong ISR: ghi bình thường với mọi `acks`.
- `strict` cần 3: `acks=all` thất bại. Broker trả `NotEnoughReplicasException`, producer tự retry, nên app chỉ thấy `TimeoutException: Expiring 1 record(s)` sau `delivery.timeout.ms`.
- Việc làm ngay: khởi động lại broker. Dài hạn: min ISR 3 với RF 3 làm mọi lần rolling restart ngừng ghi, hạ về 2.
- B "vẫn ghi" không có nghĩa là an toàn: `acks=1` bỏ qua min ISR.
::::

## Tóm tắt

- Xếp hạng bốn mục tiêu cho từng luồng trước khi chọn `acks`, min ISR, `linger.ms`, nén.
- Durability và availability kéo ngược nhau ở `min.insync.replicas` và unclean election.
- Auto-commit trùng khi xử lý đồng bộ, mất khi xử lý bất đồng bộ; commit sau khi ghi idempotent.
- Spring Kafka cần error handler có DLT.
- Mặc định đổi theo phiên bản: đặt tường minh, override theo topic.

Đọc thêm: [Vì sao Kafka nhanh và bền](/posts/kafka-vi-sao-nhanh-va-ben).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| trade-off | /ˈtreɪd ɒf/ | đánh đổi | "You can't max out throughput and durability at the same time; it's a trade-off." |
| durability | /ˌdjʊərəˈbɪləti/ | độ bền dữ liệu | "For the ledger we rank durability above availability." |
| availability | /əˌveɪləˈbɪləti/ | khả năng sẵn sàng | "Clickstream favours availability, so unclean election is on." |
| offset commit | /ˈɒfset kəˈmɪt/ | lưu vị trí đã xử lý | "We commit offsets only after the database write succeeds." |
| auto-commit | /ˈɔːtəʊ kəˈmɪt/ | tự động commit theo chu kỳ | "Auto-commit can lose records if processing is asynchronous." |
| rebalance | /ˌriːˈbæləns/ | chia lại partition | "Cooperative rebalancing keeps most partitions processing during a deploy." |
| consumer lag | /kənˈsjuːmə læɡ/ | độ trễ của consumer | "Our SLO is consumer lag under five seconds for payments." |
| dead letter topic | /ded ˈletə ˈtɒpɪk/ | topic chứa message lỗi | "Poison messages go to a dead letter topic after retries." |
| override | /ˌəʊvəˈraɪd/ | ghi đè | "We keep safe broker defaults and override them per topic." |
| runbook | /ˈrʌnbʊk/ | tài liệu hướng dẫn xử lý sự cố | "The runbook explains what to do when partitions go under min ISR." |
