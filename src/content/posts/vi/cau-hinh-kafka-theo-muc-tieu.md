---
title: "Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability"
description: "Ví điện tử và dữ liệu click dùng chung một cụm Kafka với chung một cấu hình, và cả hai đều gặp sự cố. Cách xếp xem luồng nào chịu mất gì, rồi mới chọn acks, linger.ms, min.insync.replicas cho từng luồng."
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
Không có cấu hình Kafka nào vừa bền nhất, vừa nhanh nhất, vừa luôn nhận ghi. Với từng luồng, hãy quyết trước là thà ngừng ghi hay thà mất vài record, rồi mới chọn số. Luồng tiền cần `acks=all`, ba bản sao, `min.insync.replicas=2` và commit offset sau khi xử lý xong. Luồng click thì nới ra để chở được nhiều hơn.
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

Một cụm Kafka phục vụ hai luồng. Ví điện tử có khoảng 2.000 giao dịch mỗi giây. Dữ liệu click có 150.000 event mỗi giây. Lúc dựng, người ta đặt một cấu hình cho cả hai, vì "để mặc định chung cho dễ quản".

Rồi một tối đang restart lần lượt từng broker thì một broker khác hỏng đĩa. Hai bản sao vắng mặt cùng lúc, topic click ngừng nhận ghi, và dữ liệu của cả buổi tối rơi rụng dù chẳng ai cần nó bền tới vậy. Tuần sau, một pod của ví crash và khoảng 10.000 giao dịch không được xử lý. Cùng một bộ số, quá chặt cho luồng này và quá lỏng cho luồng kia.

## Quyết trước là chịu mất thứ gì

```mermaid
flowchart TD
  G{"Ưu tiên gì?"} -->|Durability| D["acks=all, RF=3, min ISR=2"]
  G -->|Throughput| T["linger.ms, batch.size lớn, zstd"]
  G -->|Latency| L["linger.ms=0, fetch.min.bytes=1"]
  D -.->|đánh đổi| X["Mất 2 broker: partition ngừng ghi"]
```

Hình này đọc từ trên xuống, và câu ở trên cùng là câu dành cho người làm nghiệp vụ. Ví điện tử mà mất hai broker thì họ muốn ngừng nhận giao dịch hơn là mất giao dịch đã báo thành công. Với dữ liệu click, họ sẽ bảo cứ ghi tiếp, thiếu vài nghìn lượt cũng không sao.

Hai câu trả lời đó kéo cấu hình về hai phía, không có số nào ở giữa làm vừa lòng cả hai. Vậy nên mỗi luồng một bộ số. Ở broker thì đặt mặc định theo luồng khó tính nhất, luồng nào cần nới thì nới trên topic của nó. Quên cấu hình một topic mới thì nó vẫn an toàn.

## Bộ số cho ví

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

`acks: all` chỉ có nghĩa khi topic có ba bản sao và `min.insync.replicas=2`, vì lúc đó mỗi record được ack đã nằm trên ít nhất hai máy. Kiểm bằng `kafka-topics --describe`, đừng tin vào mô tả trong tài liệu. `unclean.leader.election.enable` để tắt, nếu không một bản sao bị tụt lại có thể lên làm leader và kéo theo mất dữ liệu.

Phần consumer giải thích cho 10.000 giao dịch bị mất. Auto-commit ghi offset theo chu kỳ 5 giây lúc gọi `poll()`. Xử lý ngay trong vòng poll thì crash chỉ gây trùng. Nhưng service ví đẩy từng giao dịch sang một thread pool rồi quay lại `poll()` ngay, nên offset được ghi trong khi việc còn đang xếp hàng. Pod chết là phần đang xếp hàng mất hẳn, 5 giây với 2.000 giao dịch mỗi giây. `ack-mode: record` commit sau khi listener xử lý xong từng record, và phần ghi database phải chịu được một giao dịch tới hai lần.

Còn thiếu một thứ mà YAML không khai được là dead letter topic. Không có nó, Spring Kafka thử lại một record lỗi 9 lần rồi bỏ qua. Cách khai nằm ở [bài về Spring Kafka](https://steelreed.com/posts/spring-kafka-spring-amqp-thuc-chien/).

## Bộ số cho dữ liệu click

Ở đây việc quan trọng là chở được nhiều. Tăng `linger.ms` lên 20 tới 50 để gom batch to hơn, tăng `batch.size` theo, nén bằng `zstd`, và chia nhiều partition, không cần key. Mỗi event tới chậm hơn vài chục mili giây, không ai để ý.

Topic đặt `min.insync.replicas=1` và bật unclean election. Mất hai broker nó vẫn nhận ghi, và có thể mất phần chưa kịp chép. Đừng để hai thiết lập này lọt sang topic nào đã báo "thành công" cho người dùng.

Thỉnh thoảng có luồng thứ ba, như thông báo đang gõ, cần từng message tới thật sớm. Khi đó để `linger.ms=0` và `fetch.min.bytes=1`, chấp nhận nhiều request nhỏ.

## Ghi rõ số ra file

Mặc định của Kafka đổi theo phiên bản. `linger.ms` từ 0 lên 5 ở bản 4.0, `acks` và idempotence đổi ở bản 3.0. Nâng thư viện là hành vi đổi theo mà diff không hiện dòng nào. Những số bạn dựa vào thì viết hẳn ra. Còn khi chỉnh cho nhanh hơn, đổi một số mỗi lần và đo bằng message thật, `kafka-producer-perf-test` có sẵn trong bộ cài.

## Bài tập

### Bài 1: "Bền và báo lỗi nhanh"

AI viết cấu hình dưới cho service ví với lời giới thiệu như trên. Listener gọi `executor.submit(() -> balances.apply(event))` rồi trả về ngay. Tìm lỗi và sửa.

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
Producer không khởi động được. `delivery.timeout.ms` phải ít nhất bằng `linger.ms` cộng `request.timeout.ms`, ở đây là 10 + 30.000, nên 30.000 là thiếu. Muốn báo lỗi nhanh thì hạ cả hai, ví dụ `request.timeout.ms=10000` và `delivery.timeout.ms=15000`.

Auto-commit đi cùng executor là đúng lỗi đã làm mất 10.000 giao dịch. Tắt auto-commit, xử lý ngay trong listener, `ack-mode: record`, ghi database chống trùng theo id giao dịch.

Chưa có dead letter topic, nên record lỗi bị bỏ sau 9 lần thử lại.

Chữ "bền" còn phụ thuộc topic: ba bản sao, `min.insync.replicas=2`, unclean election tắt. File này không nói gì về chuyện đó.
::::

### Bài 2: Một broker dừng, chỉ một service kêu

Cụm 3 broker có hai topic ba bản sao: `payments` với `min.insync.replicas=2` và `strict` với `min.insync.replicas=3`. Một broker dừng. Service A gửi `acks=all`, sau 2 phút báo timeout. Service B gửi `acks=1`, vẫn ghi bình thường. Topic nào bị ảnh hưởng, lỗi thật là gì, và vì sao ứng dụng chỉ thấy timeout?

::::deep[Lời giải Bài 2]
`strict`. Nó đòi 3 bản sao mà chỉ còn 2, nên mọi lần ghi `acks=all` bị từ chối. `payments` vẫn đủ 2 nên ghi bình thường.

Lỗi thật là `NotEnoughReplicasException`. Producer coi đó là lỗi tạm thời và tự thử lại, tới hết `delivery.timeout.ms` (mặc định 2 phút) mới báo `TimeoutException: Expiring 1 record(s)`.

Trước mắt khởi động lại broker. Về lâu dài hạ xuống 2, vì để 3 thì lần restart nào cũng ngừng ghi. Còn service B ghi được không có nghĩa là an toàn: `acks=1` không bị kiểm số bản sao.
::::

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
