---
title: "Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability"
description: "Không cấu hình nào tối đa được cả bốn mục tiêu: xếp hạng throughput, latency, durability, availability trước (hệ thống tài chính khác hệ thống ingestion), rồi chọn giá trị cho producer, consumer, topic và broker theo mặc định của Kafka 4.x; kèm Spring Boot, bẫy auto-commit, CooperativeSticky và KIP-848, số partition, lab docker compose 3 broker KRaft và cách duyệt cấu hình AI viết."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka, producer-config, consumer-config, offset-commit, spring-kafka, durability]
---

> Cụm bài **Kafka và message broker**: [1. Message broker: 4 bài toán của request-response và cách chọn broker](/posts/message-broker-va-cach-chon) · [2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication](/posts/kafka-vi-sao-nhanh-va-ben) · **3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability**

:::summary
```mermaid
flowchart TD
  G{Ưu tiên gì?} -->|Durability| D["acks=all, RF=3, min ISR=2"]
  G -->|Throughput| T["linger.ms, batch.size lớn, zstd"]
  G -->|Latency| L["linger.ms=0, fetch.min.bytes=1"]
  D -.->|đánh đổi| X["Broker chết: partition ngừng ghi"]
  C[Consumer] --> CM[Commit sau khi xử lý]
  CM --> ID[Ghi idempotent]
  B["Mặc định an toàn ở broker"] --> TP[Ghi đè theo topic]
  TP --> BM["Benchmark, monitor, tune"]
```

- Hỏi "ưu tiên gì" trước "`linger.ms` bao nhiêu". Tài chính: durability đầu; ingestion: throughput đầu.
- Durability: `acks=all`, idempotence, RF=3, `min.insync.replicas=2`, tắt unclean election; đổi lại partition ngừng ghi khi mất nhiều broker.
- Throughput: `linger.ms` và `batch.size` lớn, nén `zstd`, nhiều partition. Latency: `linger.ms=0`, `fetch.min.bytes=1`.
- Bẫy số 1: auto-commit cộng xử lý bất đồng bộ là commit trước khi xong, crash là mất. Commit sau khi ghi idempotent.
- Mặc định đổi theo phiên bản (3.0: `acks=all`; 4.0: `linger.ms=5`, chỉ còn KRaft): đặt tường minh, ghi đè theo topic, benchmark rồi tune.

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
Hai luồng chung cluster có thể cần cấu hình ngược nhau. Đặt **mặc định an toàn ở broker**, ghi đè theo topic.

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

## 1. Vấn đề thật

Ví điện tử (~2.000 giao dịch/giây) và clickstream (150.000 event/giây) chung một cluster, chung một cấu hình. Rolling restart một broker làm clickstream ngừng nhận ghi; tuần sau một pod ví crash với auto-commit và xử lý trên thread pool, mất tới 5 giây, tức khoảng 10.000 giao dịch.

## 2. Vì sao không có cấu hình tốt nhất

**Ý chính:** bốn mục tiêu kéo tham số theo các hướng khác nhau; tăng một cái là trả giá ở cái khác.

```mermaid
flowchart LR
  T["Throughput"] -->|"linger.ms lớn"| L["Latency tăng"]
  D["Durability"] -->|"min ISR 2, tắt unclean"| A["Availability giảm"]
  A2["Availability"] -->|"min ISR 1, bật unclean"| D2["Có thể mất record đã ACK"]
```

| Mục tiêu | Nghĩa | Tham số kéo về phía nó |
| --- | --- | --- |
| **Throughput** | Bao nhiêu MB hoặc message mỗi giây | `linger.ms` lớn, `batch.size` lớn, nén, `acks=1`, nhiều partition |
| **Latency** | Một message đi từ producer tới consumer mất bao lâu | `linger.ms=0`, không nén hoặc nén nhẹ, `fetch.min.bytes=1` |
| **Durability** | Record đã ACK không bao giờ mất | `acks=all`, RF=3, `min.insync.replicas=2`, idempotence, tắt unclean election |
| **Availability** | Vẫn nhận ghi/đọc khi có node chết | min ISR thấp, bật unclean election, `session.timeout.ms` nhỏ |

**ISR**: các replica đang bắt kịp leader. **Unclean election**: cho replica tụt lại lên làm leader. **Idempotence**: producer đánh số batch để broker bỏ bản trùng khi retry. Cơ chế ở [bài 2](/posts/kafka-vi-sao-nhanh-va-ben). Đánh đổi này không riêng Kafka: RabbitMQ quorum queue hay PostgreSQL có replica đồng bộ cũng phải chọn giữa "chờ đủ bản sao" và "luôn nhận ghi".

::::deep[Durability đối đầu availability, mặc định theo phiên bản]
:::tradeoff[Durability và availability kéo ngược nhau ở `min.insync.replicas` và unclean election]{level=senior}
- **Durability**: `min.insync.replicas=2` (RF=3) và `unclean.leader.election.enable=false`. ISR co còn 1, hoặc chỉ còn replica chưa bắt kịp, thì partition **ngừng nhận ghi** hoặc ngừng hẳn, nhưng không mất record đã ACK.
- **Availability**: `min.insync.replicas=1` và cho unclean election. Gần như luôn ghi được, nhưng record đã ACK có thể chỉ nằm trên một máy, và mất khi replica tụt lại lên làm leader.
- Không có giá trị "đúng" chung. Hỏi nghiệp vụ: mất một record thiệt bao nhiêu, ngừng ghi một phút thiệt bao nhiêu.
:::

| Hệ thống | Thứ tự ưu tiên | Vì sao |
| --- | --- | --- |
| Tài chính | durability > availability > latency > throughput | Thà ngừng nhận vài giây còn hơn mất giao dịch đã báo thành công |
| Nạp data warehouse | throughput > availability > durability > latency | Hàng trăm nghìn event/giây, mất vài event hay trễ vài phút không sao |

- Thứ tự có thể đổi: luồng ingestion lúc đầu chỉ cho báo cáo, sau dùng tính hoa hồng thì durability lên đầu.
- **Mặc định đổi theo phiên bản client**: từ 3.0 producer mặc định `acks=all`, `enable.idempotence=true`; từ 4.0 `linger.ms=5`; client 2.x vẫn `acks=1`. Đặt tường minh và cập nhật client đều.
- Mặc định của client Java 4.x (tài liệu Kafka 4.4): producer `acks=all`, `enable.idempotence=true`, `linger.ms=5`, `batch.size=16384`, `compression.type=none`, `delivery.timeout.ms=120000`, `request.timeout.ms=30000`, `buffer.memory=33554432` (32 MB), `max.block.ms=60000`; consumer `enable.auto.commit=true`, `auto.commit.interval.ms=5000`, `group.protocol=classic`, `partition.assignment.strategy` = `RangeAssignor`, `CooperativeStickyAssignor`.
- Kafka 4.0 chỉ còn **KRaft**, ZooKeeper bị gỡ hẳn. Broker cần Java 17, client Java 11; client và broker cũ hơn 2.1 không còn được hỗ trợ (KIP-896), nên nâng client trước khi nâng cluster.
- **Mức throughput**: thấp dưới 10K message/giây, vừa 10K–100K, cao 100K–1M.
- Giá trị trong các bảng là **điểm xuất phát**: benchmark, monitor, tune.
- Availability còn nhờ phát hiện lỗi nhanh (`session.timeout.ms` nhỏ).
- Hình dung như chọn cách gửi hàng: bảo đảm có ký nhận (durability), xe tải đầy mới chạy (throughput), hay xe máy giao ngay (latency). Không dịch vụ nào vừa rẻ, vừa nhanh, vừa chắc nhất.
::::

## 3. Mô hình tư duy

**Ý chính:** xếp hạng bốn mục tiêu cho từng luồng, chọn một "hồ sơ" cấu hình, đặt mặc định an toàn ở broker rồi ghi đè theo topic.

| Hồ sơ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Durability: `acks=all`, idempotence, RF 3, min ISR 2, tắt unclean | tiền, đơn hàng, sổ cái | chấp nhận mất để luôn nhận ghi |
| Throughput: `linger.ms` 20–50, `batch.size` lớn, `zstd`, nhiều partition | log, clickstream, nạp warehouse | từng message cần tới trong vài ms |
| Latency: `linger.ms=0`, `fetch.min.bytes=1` | thông báo, luồng tương tác | tải lớn, cần tiết kiệm request |
| Availability: min ISR 1, bật unclean | metric, log chấp nhận mất | bất kỳ dữ liệu nào đã báo "thành công" cho người dùng |
| 1 partition | cần thứ tự toàn cục, tải nhỏ | chọn "cho chắc": chỉ một consumer làm việc |

Quy tắc giữ an toàn: một luồng một hồ sơ; mặc định broker theo luồng khó tính nhất; đổi một tham số mỗi lần và đo.

::::deep[Topic và broker: RF, min ISR, offset hết hạn, ELR, số partition]
- `replication.factor=3`: chịu được một broker chết. `min.insync.replicas=2`: đi cùng `acks=all`.
- `unclean.leader.election.enable`: `false` cho durability, `true` cho availability; ghi đè được theo topic.
- `auto.create.topics.enable=false`: gõ nhầm tên không tự tạo topic 1 partition, RF 1.
- `offsets.retention.minutes` khoảng 1 tháng (mặc định 7 ngày): group nghỉ lâu hơn sẽ mất offset.
- Partition: 1 partition cho thứ tự toàn cục nhưng chỉ một consumer làm việc; nhiều partition thì thứ tự chỉ còn **theo key**, thường là đủ.

| Phạm vi | Tham số | Gợi ý | Lý do |
| --- | --- | --- | --- |
| Topic | `partitions` | 1 nếu cần thứ tự toàn cục; nhiều hơn để tăng throughput | Xem công thức ở bài 2 |
| Topic | `replication.factor` | 3 | Chịu được một broker chết |
| Topic | `min.insync.replicas` | 2 | Đi cùng `acks=all` |
| Topic | `compression.type` | `producer` | Broker giữ nguyên batch, không nén lại |
| Broker | `auto.create.topics.enable` | `false` | Gõ nhầm tên topic không tự tạo topic 1 partition, RF 1 |
| Broker | `num.replica.fetchers` | 1 (mặc định), 2–4 cho latency | Nhiều thread kéo dữ liệu replica hơn, commit nhanh hơn khi nhiều partition giữa một cặp broker |
| Broker | `num.io.threads` / `num.network.threads` | 16 / 8 | Tuỳ số core và số đĩa (mặc định 8 / 3) |
| Broker | `unclean.leader.election.enable` | `false` (durability) / `true` (availability) | Ghi đè được theo topic |
| Broker | `broker.rack` | Theo rack/AZ | Replica được trải trên nhiều rack |
| Broker | `offsets.retention.minutes` | 43.800 (khoảng 1 tháng) | Mặc định 10.080 (7 ngày); group nghỉ lâu hơn sẽ mất offset và rơi vào `auto.offset.reset` |
| Broker | `log.flush.interval.messages` | Mặc định (không ép flush) | Đặt thấp thì bền hơn với giá throughput rất lớn |

**Eligible Leader Replicas (ELR, KIP-966)**: có từ Kafka 4.0, bật mặc định trên cluster mới từ 4.1. Controller ghi nhận các replica ngoài ISR nhưng vẫn an toàn để bầu, và chọn leader theo thứ tự ISR → ELR → leader cuối cùng còn sống. Khi ELR bật, `min.insync.replicas` mức broker bị bỏ: đặt ở mức cluster hoặc theo topic.

:::pitfall[Group nghỉ lâu hơn `offsets.retention.minutes` mất offset và đọc lại hoặc bỏ qua dữ liệu]{level=mid}
Offset của một group không còn consumer nào bị xoá sau `offsets.retention.minutes` (mặc định 7 ngày). Job batch chạy mỗi tháng, hay service tắt hai tuần, khi chạy lại sẽ áp dụng `auto.offset.reset`: `earliest` xử lý lại cả retention, `latest` âm thầm bỏ qua mọi thứ trong lúc nghỉ. Tăng `offsets.retention.minutes` (gợi ý hay gặp: khoảng 1 tháng) và theo dõi các group không hoạt động.
:::

:::tradeoff[Một partition để có thứ tự toàn cục, hay nhiều partition để có throughput]{level=senior}
- **1 partition**: mọi record có một thứ tự duy nhất, nhưng chỉ một consumer trong group làm việc và throughput bị giới hạn bởi một broker.
- **Nhiều partition**: song song, throughput cao, thứ tự chỉ còn **theo key**. Hầu hết nghiệp vụ chỉ cần thứ tự theo thực thể (tài khoản, đơn hàng), nên chọn key đúng là đủ.
- Chỉ chọn 1 partition khi cần thứ tự toàn cục và tải nhỏ (ví dụ luồng lệnh cấu hình), đừng chọn "cho chắc".
:::
::::

::::deep[Case study: hai cấu hình cho hai hệ thống]
Hai luồng chung cluster có thể cần cấu hình gần như ngược nhau. (A) giao dịch ví, ~2.000 message/giây, không được mất. (B) clickstream, 150.000 event/giây lúc cao điểm, chấp nhận mất vài event và trễ vài phút.

| | (A) Giao dịch ví | (B) Clickstream |
| --- | --- | --- |
| Xếp hạng | durability > availability > latency > throughput | throughput > availability > durability > latency |
| Producer `acks` | `all` | `1` |
| `enable.idempotence` | `true` | `false` (đi kèm `acks=1`; chấp nhận trùng hiếm) |
| `linger.ms` / `batch.size` | 5 / 16 KB | 50 / 128 KB |
| `compression.type` | `lz4` | `zstd` |
| Topic partitions | 12, key = `account_id` | 48, không key (sticky) |
| RF / `min.insync.replicas` | 3 / 2 | 3 / 1 |
| `unclean.leader.election.enable` | `false` | `true` |
| Consumer commit | Tắt auto-commit, commit sau khi ghi DB idempotent | Auto-commit hoặc commit theo batch |
| `fetch.min.bytes` | 1 | 100.000 |
| Retention | 30 ngày (đối soát, replay) | 3 ngày |
| Rủi ro | Hai broker chết thì ngừng ghi: cảnh báo `UnderMinIsrPartitionCount > 0` | Bầu leader unclean có thể mất record |
| Ngưỡng **consumer lag** | Vài giây | Vài phút |

- (A) ngừng nhận ghi khi hai broker cùng chết là lựa chọn có chủ đích, nên cần cảnh báo và runbook.
- (B) mất record khi bầu leader unclean nên số liệu phân tích có thể lệch nhẹ.
- **Consumer lag**: số message consumer còn chưa đọc kịp.

:::pitfall[Một cấu hình chung cho mọi topic là cấu hình sai cho ít nhất một topic]{level=mid}
Mặc định broker theo luồng giao dịch (min ISR 2, tắt unclean) làm clickstream ngừng nhận khi có sự cố; theo clickstream thì giao dịch có thể mất. Đặt mặc định an toàn ở broker, ghi đè theo topic (`kafka-configs --alter --entity-type topics`) cho luồng ưu tiên throughput, producer cấu hình riêng từng luồng. Ghi lý do từng giá trị vào tài liệu thiết kế để người sau không "tối ưu" nhầm.
:::
::::

::::deep[Benchmark, monitor, tune: lệnh và danh sách metric]
Đo với dữ liệu thật, theo dõi đúng chỉ số, đổi một tham số mỗi lần.

| Bước | Làm gì |
| --- | --- |
| 1. Benchmark | `kafka-producer-perf-test`, `kafka-consumer-perf-test` với kích thước message thật; đo p99 latency |
| 2. Monitor | Consumer lag, `UnderMinIsrPartitionCount`, `OfflinePartitionsCount`, `record-error-rate`, số rebalance |
| 3. Tune | Một tham số mỗi lần, ghi lại kết quả |

- Lệnh: `kafka-producer-perf-test --topic t --num-records 1000000 --record-size 1024 --throughput -1 --producer-props acks=all linger.ms=10`. Đo p99 latency, không chỉ throughput trung bình.
- Broker: `UnderReplicatedPartitions`, `UnderMinIsrPartitionCount`, `OfflinePartitionsCount`; request latency (`RequestMetrics` produce/fetch).
- Producer: `record-error-rate`, `request-latency-avg`, `batch-size-avg`, `compression-rate-avg`.
- Consumer lag theo group/partition.
::::

## 4. Trong Java và Spring Boot

**Ý chính:** đặt tường minh vài khoá quyết định trade-off; để container Spring Kafka commit offset và gắn DLT cho message lỗi.

Service ví ưu tiên durability (Spring Boot ánh xạ `spring.kafka.*` vào client; Spring Boot 3 và 4 dùng cùng các khoá này):

```yaml
spring:
  kafka:
    bootstrap-servers: kafka1:9092,kafka2:9092,kafka3:9092
    producer:
      acks: all
      compression-type: lz4
      batch-size: 32768
      properties:
        enable.idempotence: true
        linger.ms: 10
        max.in.flight.requests.per.connection: 5
        delivery.timeout.ms: 60000
    consumer:
      group-id: wallet-balance
      auto-offset-reset: earliest
      enable-auto-commit: false
      max-poll-records: 200
      properties:
        partition.assignment.strategy: org.apache.kafka.clients.consumer.CooperativeStickyAssignor
    listener:
      ack-mode: record        # commit sau mỗi record xử lý thành công
      concurrency: 3          # 3 consumer trong 1 instance; tổng consumer không nên vượt số partition
```

**DLT** (dead letter topic): nơi chứa message vẫn lỗi sau khi hết retry. Thiếu nó, `DefaultErrorHandler` retry 9 lần rồi **bỏ** record. `KafkaTemplate.send()` bất đồng bộ: bắt lỗi trong `whenComplete`, không phải `try/catch`.

Ngôn ngữ khác: client dựa trên librdkafka (Go `confluent-kafka-go`, .NET `Confluent.Kafka`, Python) dùng gần như cùng tên khoá nhưng mặc định có thể khác client Java; đọc mặc định của đúng thư viện.

::::deep[Producer: bảng đầy đủ và bẫy `delivery.timeout.ms`]
`acks` và idempotence quyết định durability; `linger.ms`, `batch.size` và nén quyết định throughput hay latency. `linger.ms` là thời gian chờ gom thêm record vào batch; batch đầy thì gửi ngay.

| Tham số | Throughput | Latency | Durability | Ghi chú |
| --- | --- | --- | --- | --- |
| `acks` | `1` | `1` | `all` | Mặc định `all` từ 3.0 |
| `enable.idempotence` | `false` | `false` | `true` | Cần `acks=all`; để mặc định mà đặt `acks=1` thì client tắt ngầm, đặt tường minh `true` với `acks=1` thì lỗi cấu hình |
| `retries` / `delivery.timeout.ms` | mặc định | thấp | mặc định hoặc theo SLA | Nên điều khiển bằng `delivery.timeout.ms` (mặc định 120 s), để `retries` mặc định |
| `linger.ms` | 20 | 0 | 5–10 | Gợi ý hay gặp: 0 / 8 / 20 cho latency / vừa / throughput |
| `batch.size` | 32768–65536 | 16384 | 16384 | Batch đầy thì gửi ngay |
| `compression.type` | `zstd` | `none` hoặc `lz4` | `lz4` | `lz4` là lựa chọn cân bằng |
| `max.in.flight.requests.per.connection` | 5 | 5 | 5 | Tối đa 5 khi bật idempotence mà vẫn giữ thứ tự |
| `buffer.memory` | tăng (64–128 MB) | mặc định | mặc định | Đầy thì `send` bị chặn tới `max.block.ms` |
| Partitioner | mặc định | mặc định | mặc định | Không key: uniform sticky; có key: murmur2 |

:::pitfall[`delivery.timeout.ms` phải lớn hơn hoặc bằng `linger.ms` + `request.timeout.ms`]{level=mid}
Muốn báo lỗi nhanh, nhiều người đặt `delivery.timeout.ms=30000`. Với `request.timeout.ms` mặc định 30.000 và `linger.ms=10`, producer **không khởi tạo được**: `ConfigException: delivery.timeout.ms should be equal to or larger than linger.ms + request.timeout.ms` (gặp khi chạy lab với client 4.1).

Muốn timeout ngắn thì giảm cả hai, ví dụ `request.timeout.ms=10000`, `delivery.timeout.ms=15000`. `delivery.timeout.ms` giới hạn cả lần gửi lẫn mọi lần retry.
:::

Cấu hình durability chỉ có ích nếu code thấy được lỗi gửi:

- `KafkaTemplate.send()` bất đồng bộ: lỗi (hết `delivery.timeout.ms`, `NotEnoughReplicasException`) nằm trong `CompletableFuture`, `try/catch` quanh `send()` không bắt được; xử lý trong `whenComplete`.
- Event đi kèm ghi DB thì `acks=all` không cứu được dual write (ghi hai nơi, một nơi có thể hỏng): cần transactional outbox.
::::

::::deep[Consumer: commit offset, auto-commit, rebalance, KIP-848 và share group]
Quyết định quan trọng nhất là commit offset lúc nào; sau đó là `group.id` riêng mỗi service và assignor cooperative. **Offset**: vị trí group đã đọc tới trong một partition. **Rebalance**: group chia lại partition khi có consumer vào, ra hoặc chết.

- `group.id` riêng theo service (ví dụ `wallet-balance`): hai service chung group sẽ **chia nhau** message.
- `enable.auto.commit=false` cho dữ liệu quan trọng (gợi ý hay gặp là `true`).
- `auto.offset.reset` chỉ áp dụng khi group **chưa có offset đã commit** hoặc offset đã hết hạn.
- `max.poll.interval.ms` (mặc định 5 phút): xử lý một batch lâu hơn thì bị đá khỏi group.

:::pitfall[Auto-commit có thể vừa mất vừa trùng message]{level=senior}
Auto-commit commit offset **của các record `poll` đã trả về**, mỗi `auto.commit.interval.ms` (5 giây).

| Cách xử lý | Crash thì |
| --- | --- |
| Đồng bộ trong vòng lặp poll | Xử lý lại tối đa 5 giây dữ liệu (**trùng**) |
| Đẩy sang thread pool rồi `poll` tiếp | Offset đã commit trước khi xử lý xong: **mất** |

Thanh toán: tắt auto-commit, commit sau khi ghi idempotent.
:::

| Rebalance | Cách chạy | Hệ quả |
| --- | --- | --- |
| **Eager** (`RangeAssignor`, `RoundRobinAssignor`) | Mọi consumer thu hồi toàn bộ partition | Cả group dừng |
| **Cooperative** (`CooperativeStickyAssignor`) | Chỉ thu hồi partition phải chuyển chủ, hai vòng | Phần còn lại vẫn chạy |

| Tham số | Gợi ý | Ghi chú |
| --- | --- | --- |
| `group.id` | Tên cụ thể theo service, ví dụ `wallet-balance` | Hai service dùng chung group sẽ **chia nhau** message thay vì mỗi bên nhận đủ |
| `enable.auto.commit` | Hay được gợi ý `true`; dữ liệu quan trọng nên `false` và commit sau khi xử lý | Xem pitfall ở trên |
| `auto.offset.reset` | `latest` hoặc `earliest` | Chỉ áp dụng khi group **chưa có offset đã commit** hoặc offset đã hết hạn; client 4.x có thêm `none` và `by_duration:PnDTnHnMn.nS` |
| `partition.assignment.strategy` | `CooperativeStickyAssignor` | Rebalance từng phần, không dừng cả group |
| `fetch.min.bytes` | 1 (latency) / 50.000 (throughput) | Đi kèm `fetch.max.wait.ms` (mặc định 500 ms) |
| `receive.buffer.bytes` | 1 MB, hoặc 4 MB nếu đủ RAM | Có ích khi mạng có độ trễ cao giữa consumer và broker |
| `session.timeout.ms` | 45.000 (mặc định từ 3.0) | Nhỏ hơn thì phát hiện consumer chết nhanh hơn (availability), nhưng dễ rebalance nhầm khi GC dài |
| `max.poll.interval.ms` / `max.poll.records` | 300.000 / 500 (mặc định) | Xử lý một batch lâu hơn khoảng này thì consumer bị đá khỏi group |

Kiểm chứng `auto.offset.reset` trên lab: topic `payments` đã có 12 record. Group mới với `latest` đọc 0 record cũ, group mới với `earliest` đọc đủ 12. Consumer Java thuần bên dưới chạy lần hai với `earliest` xử lý 0 record, vì group đã có offset commit nên `auto.offset.reset` không còn tác dụng.

Auto-commit (`enable.auto.commit=true`) commit trong lần `poll` kế tiếp hoặc khi đóng. Ngoài cách tự commit, có thể để container Spring Kafka commit.

Eager là kiểu "stop-the-world": dừng cả consumer không liên quan. Mặc định của client vẫn liệt kê `RangeAssignor` (eager) đứng trước `CooperativeStickyAssignor`, nên muốn cooperative phải khai báo. Cooperative ít gián đoạn hơn nhiều khi rolling deploy hay autoscale, đổi lại mất hai vòng. Chuyển từ eager sang cooperative trên group đang chạy cần hai lần rolling deploy (lần 1 khai báo cả hai assignor, lần 2 bỏ assignor cũ).

:::til[Kafka 4.0 có giao thức consumer group mới (KIP-848)]{level=senior}
Từ Kafka 4.0, giao thức rebalance mới đã GA: đặt `group.protocol=consumer` ở client (broker cũng phải 4.0+). Client 4.x vẫn mặc định `classic`, nên phải tự bật.

Việc gán partition chuyển về broker, rebalance tăng dần mặc định, không còn rào đồng bộ toàn group. Assignor chọn bằng `group.remote.assignor`, còn `partition.assignment.strategy` không dùng nữa. Với client 4.1, đặt `session.timeout.ms`, `heartbeat.interval.ms` hay `partition.assignment.strategy` cùng `group.protocol=consumer` thì consumer ném `ConfigException` lúc khởi động ([kiểm chứng ở bài consumer group](/posts/kafka-consumer-group-rebalance-va-liveness)). Cluster và client đều 4.x thì nên thử cách này trước khi tinh chỉnh assignor cũ.
:::

**Share group** (KIP-932, "Queues for Kafka"): preview ở 4.1, sẵn sàng cho production từ 4.2. Nhiều consumer (`KafkaShareConsumer`) cùng đọc một partition và ack từng record, nên số consumer không còn bị giới hạn bởi số partition, nhưng mất thứ tự theo partition. Hợp hàng đợi công việc kiểu "mỗi job chạy một lần, thứ tự không quan trọng"; luồng số dư ví vẫn cần consumer group thường.
::::

::::deep[Listener, error handler có DLT và consumer Java thuần đã chạy]
```java
@Component
class BalanceListener {
    private final BalanceService balances;
    BalanceListener(BalanceService balances) { this.balances = balances; }

    @KafkaListener(topics = "wallet-transactions")
    void on(ConsumerRecord<String, TransactionEvent> record) {
        balances.apply(record.value());   // idempotent: unique theo event id trong DB
    }
}

@Configuration
class KafkaErrorConfig {
    @Bean
    DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
        var recoverer = new DeadLetterPublishingRecoverer(template);   // mặc định gửi sang <topic>.DLT
        var backOff = new ExponentialBackOffWithMaxRetries(5);          // có giới hạn, đừng retry mãi
        backOff.setInitialInterval(500);
        backOff.setMultiplier(2.0);
        var handler = new DefaultErrorHandler(recoverer, backOff);
        handler.addNotRetryableExceptions(InvalidTransactionException.class); // lỗi nghiệp vụ: vào DLT ngay
        return handler;
    }
}
```

Đoạn Spring ở trên chưa được chạy: lab chỉ dùng client Java thuần, và message hỏng định dạng cần cấu hình thêm `ErrorHandlingDeserializer` để vào được DLT. Ý tưởng tương ứng với consumer thuần đã chạy dưới đây: tắt auto-commit, xử lý xong mới `commitSync`, thoát bằng `wakeup()`.

```java
props.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);
props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
props.put(ConsumerConfig.PARTITION_ASSIGNMENT_STRATEGY_CONFIG, CooperativeStickyAssignor.class.getName());

var consumer = new KafkaConsumer<String, String>(props);
Runtime.getRuntime().addShutdownHook(new Thread(consumer::wakeup)); // poll() ném WakeupException
try {
    consumer.subscribe(List.of("payments"));
    while (true) {
        var records = consumer.poll(Duration.ofMillis(500));
        for (var r : records) applyToBalance(r);   // idempotent
        if (!records.isEmpty()) consumer.commitSync();   // at-least-once
    }
} catch (WakeupException e) {
    // đang tắt
} finally {
    consumer.close();
}
```

:::pitfall[Trong Spring Kafka, `enable.auto.commit` mặc định là false và container commit]{level=mid}
Tài liệu chung khuyên `enable.auto.commit=true`, nhưng Spring Kafka (từ 2.3) tự đặt `false` nếu không khai báo. Container commit theo `AckMode` (mặc định `BATCH`: commit khi listener xử lý xong cả batch của một lần `poll`). Bật auto-commit là quay về commit theo thời gian, mất quyền kiểm soát.

Bẫy thứ hai: `DefaultErrorHandler` mặc định retry 9 lần không chờ rồi **log và bỏ qua** record. Thiếu `DeadLetterPublishingRecoverer` thì message lỗi biến mất.
:::

**Consumer không mất, không trùng** (at-least-once cộng consumer idempotent):

- **Không mất**: tắt auto-commit, chỉ commit offset sau khi ghi DB thành công (consumer thuần ở trên, hoặc Spring với `ack-mode: record`).
- **Không trùng**: crash sau khi ghi DB nhưng trước commit offset sẽ khiến record được giao lại, nên phần ghi DB phải idempotent. Trong **cùng một transaction DB**: `INSERT INTO processed_event(event_id) VALUES (?) ON CONFLICT DO NOTHING`. Không chèn được dòng nào thì record đã xử lý, bỏ qua; chèn được thì cập nhật số dư.

Kết quả là at-least-once delivery cộng consumer idempotent, tức tác dụng đúng một lần. Một cách khác: lưu offset vào chính DB trong cùng transaction và `seek` tới đó khi được gán partition.
::::

::::deep[Lab: cluster 3 broker KRaft bằng docker compose]
Dựng 3 broker KRaft (không cần ZooKeeper), dừng một broker để thấy ISR co lại và `acks` cùng min ISR quyết định có ghi được không. Image `confluentinc/cp-kafka:7.5.3` (Kafka 3.5), mỗi node vừa là broker vừa là controller (production nên tách controller riêng).

KRaft: Kafka tự quản metadata. Docker compose dựng và xoá cluster nhanh, cô lập tài nguyên, chạy được ở mọi máy.

Lặp lại khối `kafka1` cho `kafka2` và `kafka3`, đổi `KAFKA_NODE_ID`, `container_name`, hostname và cổng 19093, 19094:

```yaml
services:
  kafka1:
    image: confluentinc/cp-kafka:7.5.3
    container_name: kafka1
    hostname: kafka1
    ports: ["19092:19092"]
    environment:
      CLUSTER_ID: "MkU3OEVBNTcwNTJENDM2Qk"
      KAFKA_NODE_ID: 1
      KAFKA_PROCESS_ROLES: "broker,controller"
      KAFKA_CONTROLLER_QUORUM_VOTERS: "1@kafka1:29093,2@kafka2:29093,3@kafka3:29093"
      KAFKA_LISTENERS: "INTERNAL://:29092,CONTROLLER://:29093,EXTERNAL://:19092"
      KAFKA_ADVERTISED_LISTENERS: "INTERNAL://kafka1:29092,EXTERNAL://localhost:19092"
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: "INTERNAL:PLAINTEXT,CONTROLLER:PLAINTEXT,EXTERNAL:PLAINTEXT"
      KAFKA_INTER_BROKER_LISTENER_NAME: "INTERNAL"
      KAFKA_CONTROLLER_LISTENER_NAMES: "CONTROLLER"
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: "false"
      KAFKA_DEFAULT_REPLICATION_FACTOR: 3
      KAFKA_MIN_INSYNC_REPLICAS: 2
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 3
      KAFKA_UNCLEAN_LEADER_ELECTION_ENABLE: "false"
```

```bash
docker compose up -d
docker exec kafka1 kafka-topics --bootstrap-server kafka1:29092 \
  --create --topic payments --partitions 6 --replication-factor 3 --config min.insync.replicas=2
docker exec kafka1 kafka-topics --bootstrap-server kafka1:29092 --describe --topic payments
docker stop kafka3        # quan sát Isr co lại, thử gửi với acks=all và acks=1
docker exec kafka1 kafka-consumer-groups --bootstrap-server kafka1:29092 --describe --group wallet-balance
```

Chạy trên Kafka 4.x: `controller.quorum.voters` (`KAFKA_CONTROLLER_QUORUM_VOTERS`) vẫn dùng được nhưng tài liệu gọi là cách cũ, quorum tĩnh. Cluster mới nên dùng `controller.quorum.bootstrap.servers` với quorum động (KIP-853, có từ 3.9), tập voter chốt lúc format bằng `--standalone` hoặc `--initial-controllers`. Image `apache/kafka` nhận biến môi trường `KAFKA_*` tương tự nhưng CLI nằm ở `/opt/kafka/bin/*.sh`. Mình chưa chạy lại lab này trên 4.x; các số đo trên Kafka 4.3 có ở [bài producer bên trong](/posts/kafka-producer-ben-trong) và [bài consumer group](/posts/kafka-consumer-group-rebalance-va-liveness).
::::

## 5. Làm việc với AI

**Ý chính:** AI viết cấu hình Kafka trông hợp lý, chạy được ở máy dev; bạn tự kiểm mặc định theo phiên bản, đường đi của lỗi và lúc commit offset.

**Giao cho AI:** dựng docker compose 3 broker, viết script `kafka-producer-perf-test` cho nhiều cấu hình, tóm tắt `kafka-configs --describe` của mọi topic thành bảng.

**Tự kiểm trong code AI viết:**

- [ ] Mọi producer ghi vào topic quan trọng có `acks=all` và idempotence; không còn service nào `acks=1`.
- [ ] `delivery.timeout.ms` ≥ `linger.ms` + `request.timeout.ms`.
- [ ] Không có auto-commit đi cùng `@Async`, thread pool hay `CompletableFuture` trong listener.
- [ ] Có `DeadLetterPublishingRecoverer` và retry có giới hạn.
- [ ] Topic quan trọng: RF 3, `min.insync.replicas=2`, unclean `false` (kiểm bằng `kafka-configs --describe`, không tin mô tả).
- [ ] Bật `group.protocol=consumer` thì client không còn `session.timeout.ms`, `heartbeat.interval.ms`, `partition.assignment.strategy`.
- [ ] Mặc định AI nhắc tới khớp phiên bản `kafka-clients` trong `pom.xml` (ví dụ `linger.ms` 0 hay 5).

**Prompt mẫu:**

```text
Đây là application.yml Kafka và listener của service ví, kafka-clients 4.1, cluster Kafka 4.3, 3 broker.
1. Xếp hạng throughput, latency, durability, availability cho luồng này và nói vì sao.
2. Với từng khoá, ghi giá trị đang đặt, mặc định của đúng phiên bản client, và hệ quả nếu để mặc định.
3. Chỉ ra mọi đường làm mất record đã ACK hoặc offset bị commit trước khi xử lý xong.
4. Liệt kê lệnh kafka-configs để kiểm RF, min.insync.replicas, unclean election của topic.
Chưa sửa gì cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt cấu hình AI viết, chọn giữa các đề xuất, đọc sự cố.

### Bài 1: Duyệt cấu hình "không bao giờ mất message"

AI sinh cấu hình dưới đây cho service ví, kèm mô tả "durable, không mất message, báo lỗi nhanh". Listener gọi `executor.submit(() -> balances.apply(event))` rồi trả về ngay. Tìm lỗi và sửa.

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
- `enable-auto-commit: true` cộng xử lý trên executor: offset được commit trước khi `apply` xong, pod crash là mất. Tắt auto-commit, xử lý đồng bộ trong listener, `ack-mode: record`, ghi DB idempotent.
- Thiếu error handler có DLT: `DefaultErrorHandler` retry 9 lần rồi bỏ record.
- "Durable" còn phụ thuộc topic: kiểm RF 3, `min.insync.replicas=2`, unclean `false`; producer không quyết định được những thứ đó.
::::

### Bài 2: Chọn trong đề xuất của AI

Ba hệ thống: (a) gửi thông báo đẩy marketing; (b) đồng bộ đơn hàng sang hệ thống kho; (c) thu log ứng dụng về hệ thống tìm kiếm log. AI đề xuất cùng một cấu hình durability cho cả ba. Bạn xếp hạng bốn mục tiêu thế nào, và chọn `acks`, `min.insync.replicas`, `linger.ms`, `compression.type`, unclean election cho từng hệ thống?

::::deep[Lời giải Bài 2]
- (a) Thông báo marketing: latency > availability > throughput > durability (mất một thông báo không sao, gửi trễ 10 phút thì hết giá trị khuyến mãi). `acks=1`, min ISR 1, `linger.ms` 0–5, `lz4`, unclean `true`.
- (b) Đơn hàng sang kho: durability > availability > latency > throughput. `acks=all`, idempotence, min ISR 2, `linger.ms` 5, `lz4`, unclean `false`, key `order_id`, consumer commit sau khi xử lý.
- (c) Log ứng dụng: throughput > availability > latency > durability. `acks=1`, min ISR 1, `linger.ms` 20–50, `batch.size` lớn, `zstd`, unclean `true`.
::::

### Bài 3: Đọc sự cố mất broker

Cluster 3 broker, hai topic RF=3: `payments` (`min.insync.replicas=2`) và `strict` (`min.insync.replicas=3`). Một broker dừng. Dashboard: `UnderMinIsrPartitionCount` > 0; service A (`acks=all`) báo lỗi timeout sau 2 phút, service B (`acks=1`) vẫn ghi bình thường. Topic nào bị ảnh hưởng, lỗi gốc là gì, vì sao app chỉ thấy timeout?

::::deep[Lời giải Bài 3: kết quả mình chạy trên lab]
- Topic min ISR 2: cả `acks=all` và `acks=1` đều ghi được.
- Topic min ISR 3: `acks=1` ghi được, `acks=all` thất bại. Ứng dụng nhận `TimeoutException: Expiring 1 record(s)` sau `delivery.timeout.ms`, vì `NotEnoughReplicasException` được retry tự động.
- `--describe` cho thấy `Isr: 1,2`. Khởi động lại broker, ISR trở về `1,2,3` sau vài giây.
- Việc làm ngay: khởi động lại broker; dài hạn, `min.insync.replicas=3` với RF 3 làm mọi lần rolling restart ngừng ghi, nên hạ về 2. Service B "vẫn ghi" không có nghĩa là an toàn: `acks=1` bỏ qua min ISR.
::::

::::deep[Tham khảo]
- [Kafka 4.4: producer configs](https://kafka.apache.org/44/configuration/producer-configs/) (mặc định `acks`, `enable.idempotence`, `linger.ms` đổi từ 0 thành 5 ở 4.0, `batch.size`).
- [Kafka 4.4: consumer configs](https://kafka.apache.org/44/configuration/consumer-configs/) (`group.protocol` mặc định `classic`, `auto.offset.reset`, assignor mặc định).
- [Kafka 4.4: broker configs](https://kafka.apache.org/44/configuration/broker-configs/) (`controller.quorum.voters` và `controller.quorum.bootstrap.servers`, `offsets.retention.minutes`).
- [Kafka: upgrade notes 4.0–4.4](https://kafka.apache.org/44/getting-started/upgrade/) (chỉ còn KRaft, KIP-848 GA, KIP-896, ELR, share group).
- [Kafka 4.4: Eligible Leader Replicas](https://kafka.apache.org/44/operations/eligible-leader-replicas/).
- [Apache Kafka 4.2.0 release announcement](https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/) (share group sẵn sàng cho production).
::::

## Ghi nhớ

- [ ] Xếp hạng bốn mục tiêu cho từng luồng trước khi chọn `acks`, min ISR, `linger.ms`, nén, unclean election.
- [ ] Durability và availability kéo ngược nhau ở `min.insync.replicas` và unclean election.
- [ ] Auto-commit trùng khi xử lý đồng bộ, mất khi xử lý bất đồng bộ; commit sau khi ghi idempotent.
- [ ] Eager dừng cả group, cooperative chỉ chuyển partition cần chuyển; KIP-848 ở Kafka 4.0, phải tự bật `group.protocol=consumer`.
- [ ] Mặc định an toàn ở broker, ghi đè theo topic; đặt tường minh vì mặc định đổi theo phiên bản.
- [ ] Spring Kafka cần error handler có DLT; benchmark, monitor lag, đổi một tham số mỗi lần.
- [ ] Duyệt cấu hình Kafka AI viết theo checklist ở mục 5, đối chiếu mặc định với đúng phiên bản client.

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
