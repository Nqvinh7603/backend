---
title: "Ôn CCDAK: 40 câu hỏi Kafka đáng nhớ"
description: "Bốn mươi câu hỏi tự viết theo các mảng kiến thức của kỳ thi Confluent Certified Developer for Apache Kafka (cluster và KRaft, producer, consumer, topic, Streams, Schema Registry, Connect), kèm đáp án ngắn, bẫy thường gặp và bảng đổi đáp án thời ZooKeeper sang KRaft."
date: 2026-11-18
area: system-design
level: mid
kind: practice
series: backend-advanced
tags: [ccdak, kraft, kafka-producer, kafka-consumer, schema-registry]
---

> Cụm bài **Kafka và message broker**: [1. Message broker: 4 bài toán của request-response và cách chọn broker](/posts/message-broker-va-cach-chon) · [2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication](/posts/kafka-vi-sao-nhanh-va-ben) · [3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability](/posts/cau-hinh-kafka-theo-muc-tieu) · [4. Case study: gọi fraud-check đồng bộ qua Kafka và Redis — nên hay không?](/posts/kafka-request-reply-case-study) · **5. Ôn CCDAK: 40 câu hỏi Kafka đáng nhớ**

CCDAK (Confluent Certified Developer for Apache Kafka) kiểm tra xem bạn có hiểu Kafka ở mức người viết ứng dụng không: producer, consumer, offset, replication, và một ít Streams, Schema Registry, Connect. Bài này là bộ câu hỏi mình tự viết để ôn hằng ngày, chia theo mảng kiến thức, mỗi câu có đáp án ngắn và lý do. Đây **không** phải đề thi thật, và cũng không phải "dump".

Nên đọc trước ba bài đầu của cụm: phần lớn đáp án ở đây được giải thích kỹ trong [Vì sao Kafka nhanh và bền](/posts/kafka-vi-sao-nhanh-va-ben) và [Cấu hình Kafka theo mục tiêu](/posts/cau-hinh-kafka-theo-muc-tieu).

## 1. Kỳ thi và cách ôn

- **Hình thức**: thi online có giám sát qua webcam, 90 phút, câu chọn một/nhiều đáp án, ghép cặp và sắp xếp thứ tự; chứng chỉ có hiệu lực 2 năm. Slide khoá học ghi khoảng 60 câu và lệ phí 150 USD; kiểm tra lại trên [trang chứng chỉ chính thức của Confluent](https://www.confluent.io/certification/) vì các con số này thay đổi theo thời gian.
- **Mảng kiến thức** (theo đề cương): thiết kế ứng dụng (CLI, pub/sub, metadata của message, chọn key, quản lý schema, metric); phát triển (producer/consumer, thứ tự và đảm bảo giao nhận, serdes, offset, consumer group và rebalance, retention, co-partitioning, hiệu năng); triển khai và kiểm thử (bảo mật, giám sát client, Streams, ksqlDB).
- **Tài liệu chính thức**: [hướng dẫn ôn thi CCDAK của Confluent](https://training.confluent.io/learn/courses/1072/confluent-certified-developer-exam-preparation-guide) (đề cương kỳ thi; kiểm tra trên trang này xem Confluent có cung cấp câu hỏi mẫu hay không), [tài liệu Apache Kafka](https://kafka.apache.org/documentation/), và một cluster chạy trên máy của bạn (xem lab ở [bài 3](/posts/cau-hinh-kafka-theo-muc-tieu)).
- **Giá trị**: xác nhận kiến thức tốt, giá trị trên CV ở mức vừa phải. Thời gian ôn hợp lý 1–3 tháng nếu đã làm Kafka, lâu hơn nếu chưa. Không có điểm âm, nên câu nào cũng trả lời; câu khó thì đánh dấu, làm câu khác rồi quay lại.

:::pitfall[Học thuộc "dump" làm bạn học cả đáp án sai và đáp án đã lỗi thời]{level=mid}
Slide khoá học khuyên "làm dump trước". Mình không làm theo: dùng câu hỏi thi bị lộ vi phạm thoả thuận thí sinh của Confluent và có thể bị thu hồi chứng chỉ. Lý do thực dụng hơn: các ngân hàng câu hỏi lưu hành phần lớn soạn từ thời ZooKeeper, và có đáp án sai hẳn. Ví dụ trong bộ khoá học phát: câu "consumer at-most-once" chọn "commit offset sau khi xử lý" (đúng phải là commit **trước** khi xử lý); câu "log compaction được đánh giá khi nào" chọn thêm "mỗi khi tạo partition"; câu "ai từ chối schema không tương thích" chọn cả broker, trong khi broker không đọc payload. Học từ tài liệu chính thức, rồi tự kiểm chứng bằng lab.
:::

## 2. Đáp án thời ZooKeeper và tương đương KRaft

Kafka 4.0 (2025) đã **bỏ hẳn chế độ ZooKeeper**; metadata của cluster nằm trong log `__cluster_metadata` do một nhóm controller vận hành bằng giao thức Raft (KRaft). Nhiều câu hỏi cũ vẫn hỏi về ZooKeeper. Bảng đổi nhanh:

| Câu hỏi cũ | Đáp án thời ZooKeeper | Tương đương KRaft |
| --- | --- | --- |
| ACL lưu ở đâu | znode `/kafka-acl/...` | record trong `__cluster_metadata`, authorizer `StandardAuthorizer` |
| Cấu hình động của topic lưu ở đâu | znode `/config/topics/<topic>` | record trong `__cluster_metadata`; xem bằng `kafka-configs --bootstrap-server ... --describe` |
| Controller được bầu thế nào | broker tạo ephemeral znode `/controller` trước thì thắng | leader của Raft quorum, cần đa số voter |
| Ensemble 5 node chịu được mấy node chết | 2 (cần đa số 3/5) | quorum controller 5 voter cũng chịu được 2 |
| Cổng giao tiếp | 2181 (client), 2888 (follower), 3888 (bầu leader) | listener `CONTROLLER` (thường 9093), khai báo ở `controller.quorum.voters` hoặc `controller.quorum.bootstrap.servers` (3.9+) |
| Lệnh CLI | `kafka-topics --zookeeper host:2181` | `--bootstrap-server host:9092` (cờ `--zookeeper` bị bỏ từ 3.0) |
| Kiểm tra trạng thái metadata | `zkCli.sh` | `kafka-metadata-quorum --bootstrap-server ... describe --status` |

:::til[Kafka 4.0 không còn ZooKeeper, kể cả để chuyển đổi]{level=mid}
Từ Kafka 4.0 broker chỉ chạy ở chế độ KRaft. Cluster ZooKeeper phải được migrate sang KRaft trên một bản 3.x (3.9 là bản bridge cuối) trước khi nâng lên 4.x. Metadata (topic, partition, ACL, cấu hình động, quota) nằm trong topic nội bộ `__cluster_metadata`, do quorum controller ghi theo Raft; `kafka-metadata-quorum describe --status` cho biết `LeaderId`, `CurrentVoters` và độ trễ của follower. Gặp câu hỏi ôn thi nhắc tới ZooKeeper, hãy trả lời theo đề nhưng nhớ cả đáp án KRaft cho phỏng vấn.
:::

Vài câu trả lời mình kiểm chứng trên cluster 3 node KRaft (cp-kafka 7.5.3, client 4.1.1) trước khi viết: gọi `subscribe()` rồi `assign()` trên cùng consumer ném `IllegalStateException`; 30 record không key gửi dồn trong một batch đều rơi vào **một** partition (sticky); `kafka-console-consumer` không truyền `--group` tạo group tên `console-consumer-11563`; xoá sạch dữ liệu của một broker rồi khởi động lại thì nó tự bắt kịp và quay lại ISR (`Isr: 1,2,3`).

## 3. Cluster, replication và KRaft

:::interview[1. ACL của Kafka được lưu ở đâu?]{level=mid}
Thời ZooKeeper: trong ZooKeeper, dưới znode `/kafka-acl`. Thời KRaft: là record metadata trong log `__cluster_metadata`, được controller quorum nhân bản, áp dụng bởi `StandardAuthorizer`. Cả hai trường hợp đều **không** nằm trong thư mục dữ liệu của broker hay một topic người dùng đọc được.
:::

:::interview[2. Cấu hình động của một topic (ví dụ `retention.ms` đổi bằng `kafka-configs`) nằm ở đâu?]{level=mid}
Không nằm trong `server.properties` (đó là cấu hình tĩnh của broker). Thời ZooKeeper: znode `/config/topics/<topic>`. Thời KRaft: record trong `__cluster_metadata`. Xem bằng `kafka-configs --bootstrap-server ... --entity-type topics --entity-name <topic> --describe`.
:::

:::interview[3. Controller làm gì, và nó được chọn ra thế nào?]{level=mid}
Controller quản lý metadata cluster: bầu leader cho partition khi broker chết, theo dõi broker tham gia/rời đi, ghi thay đổi topic. Nó **không** điều phối rebalance của consumer group (việc đó của group coordinator trên broker). Thời ZooKeeper: broker nào tạo được znode `/controller` trước thì làm controller. Thời KRaft: leader của Raft quorum giữa các controller voter, được đa số bầu. Tại mỗi thời điểm chỉ có một controller hoạt động, bất kể số producer hay consumer.
:::

:::interview[4. Quorum 5 node chịu được tối đa mấy node chết?]{level=junior}
Hai. Cả ZooKeeper ensemble lẫn KRaft controller quorum cần **đa số** (3/5) còn sống để hoạt động. Vì thế số node nên lẻ: 4 node cũng chỉ chịu được 1 node chết như 3 node. Thời ZooKeeper các node nói chuyện qua 2181 (client), 2888 (follower tới leader), 3888 (bầu leader); KRaft dùng listener `CONTROLLER`.
:::

:::interview[5. Topic có replication factor 3 thì dữ liệu của mỗi partition nằm ở đâu?]{level=junior}
Trên 3 broker khác nhau, mỗi broker giữ một replica (một leader, hai follower). Không thể đặt RF lớn hơn số broker; tạo topic RF=3 trên cluster 2 broker sẽ bị từ chối. Với `broker.rack`, Kafka còn rải replica qua các rack/AZ khác nhau.
:::

:::interview[6. Một broker bị xoá sạch đĩa rồi khởi động lại, chuyện gì xảy ra?]{level=senior}
Nó quay lại cluster như follower rỗng, kéo lại dữ liệu từ leader của từng partition và chỉ vào ISR khi đã bắt kịp; khi unclean election tắt, nó không thể làm leader trước lúc đó, nên không mất dữ liệu. Ở KRaft, thư mục log phải có `meta.properties` (cluster id, node id), nên phải chạy `kafka-storage format` trước (image Confluent tự làm khi có `CLUSTER_ID`). Nếu node đó còn là controller voter thì cẩn thận hơn: từ 3.9 (KIP-853) có quy trình thay voter đúng cách.
:::

:::interview[7. Client nhận lỗi `NOT_LEADER_OR_FOLLOWER` khi fetch, nó làm gì?]{level=mid}
Gửi metadata request tới **bất kỳ** broker nào (broker nào cũng trả lời được metadata), biết leader mới rồi gửi lại tới broker đó. Client không bao giờ hỏi ZooKeeper hay controller trực tiếp. Lỗi này trước đây tên là `NOT_LEADER_FOR_PARTITION`; producer cũng xử lý y hệt khi leader đổi, nên với RF ≥ 2 việc mất leader không làm producer dừng.
:::

## 4. Producer

:::interview[8. Ba cấu hình bắt buộc của producer, kể cả khi không dùng key?]{level=junior}
`bootstrap.servers`, `key.serializer`, `value.serializer`. Không có key vẫn phải khai báo key serializer. Từ Kafka 3.0 mặc định đã là `acks=all` và `enable.idempotence=true`, nhưng nên ghi tường minh.
:::

:::interview[9. `producer.send()` trong Java trả về gì?]{level=junior}
`Future<RecordMetadata>` (topic, partition, offset, timestamp). Có overload nhận `Callback` được gọi khi broker trả lời hoặc khi lỗi. Gọi `.get()` trên mọi record biến producer thành đồng bộ và giết throughput.
:::

:::interview[10. Rủi ro khi `max.in.flight.requests.per.connection` > 1 cùng với retry?]{level=mid}
Đảo thứ tự: batch 1 lỗi và được gửi lại sau khi batch 2 đã thành công, nên trong partition batch 2 đứng trước. Với `enable.idempotence=true`, broker dùng producer id và sequence number để giữ thứ tự và loại bản trùng, cho phép tới 5 request in-flight. Tắt idempotence mà cần thứ tự thì phải đặt 1.
:::

:::interview[11. Muốn chỉ leader xác nhận lần ghi thì đặt gì?]{level=junior}
`acks=1`. `acks=0` không chờ gì, `acks=all` (hay `-1`) chờ mọi replica trong ISR. Với `acks=1`, nếu leader chết trước khi follower kịp sao chép, record đã được xác nhận có thể mất.
:::

:::interview[12. Bộ ba cấu hình cho độ bền cao nhất mà vẫn chịu được một broker chết?]{level=mid}
`acks=all`, replication factor 3, `min.insync.replicas=2`. Mỗi lần ghi nằm trên ít nhất 2 broker trước khi được xác nhận, và một broker chết vẫn ghi được. RF=3 với min ISR 1 thì `acks=all` có thể chỉ ghi lên một bản; RF=2 với min ISR 2 thì một broker chết là dừng ghi.
:::

:::interview[13. `acks` và `min.insync.replicas` là cấu hình của ai, và khi nào min ISR có tác dụng?]{level=mid}
`acks` là cấu hình của producer. `min.insync.replicas` là cấu hình của topic (mặc định lấy từ broker). Min ISR **chỉ** có tác dụng khi producer dùng `acks=all`: nếu ISR nhỏ hơn giá trị này, broker từ chối ghi bằng `NotEnoughReplicasException`. Với `acks=0` hoặc `1` nó bị bỏ qua.
:::

:::interview[14. RF=3, `min.insync.replicas=1`, `acks=all`: tối đa mấy broker chết mà vẫn ghi được?]{level=mid}
Hai. Chỉ cần leader còn sống (ISR = 1 vẫn thoả min ISR 1). Đổi lại, record được xác nhận có thể chỉ nằm trên một đĩa.
:::

:::interview[15. Batch luôn đầy và muốn tăng throughput producer, chỉnh gì?]{level=mid}
Tăng `batch.size` (batch lớn hơn mỗi request) và bật `compression.type` (`lz4` hoặc `zstd`): nén theo batch nên batch càng lớn nén càng tốt, đỡ băng thông mạng và đĩa. Nếu batch chưa đầy thì tăng `linger.ms` để chờ gom thêm record. Tăng `buffer.memory` nếu producer bị chặn vì hết buffer.
:::

:::interview[16. Lỗi nào producer tự retry được, lỗi nào không?]{level=senior}
Retry được (lỗi tạm thời): `NOT_ENOUGH_REPLICAS`, `NOT_LEADER_OR_FOLLOWER`, `REQUEST_TIMED_OUT`, lỗi mạng. Không retry (retry cũng vô ích): `MESSAGE_TOO_LARGE`, `TOPIC_AUTHORIZATION_FAILED`, `INVALID_REQUIRED_ACKS`, lỗi serialize. Producer tự retry lỗi tạm thời trong giới hạn `delivery.timeout.ms` (mặc định 2 phút); lỗi không retry được trả thẳng về callback.
:::

:::interview[17. Record không có key, với partitioner mặc định, sẽ vào partition nào?]{level=mid}
Partition bất kỳ. Trước 2.4: round-robin từng record. Từ 2.4: sticky partitioner, dồn record vào một partition tới khi batch đầy hoặc hết `linger.ms` rồi đổi partition, nên batch to hơn. Từ 3.3 (KIP-794) logic này nằm sẵn trong producer (`partitioner.class` để trống) và ưu tiên partition của broker đang nhanh; `DefaultPartitioner` bị deprecated. Trên lab, 30 record không key gửi dồn đều nằm ở cùng một partition.
:::

:::interview[18. Tăng số partition của topic đang dùng key thì sao?]{level=mid}
Record cũ nằm nguyên partition cũ (log bất biến, không xáo lại). Record mới cùng key có thể vào partition khác vì `hash(key) % số partition` đổi, nên đảm bảo "cùng key cùng partition" chỉ đúng khi số partition không đổi. Số broker, số producer hay replication factor đổi không ảnh hưởng ánh xạ này.
:::

## 5. Consumer và offset

:::interview[19. Group đã commit offset 643, partition đang có offset 45 tới 2311, `auto.offset.reset=latest`: consumer đọc từ đâu?]{level=junior}
Từ 643. `auto.offset.reset` chỉ dùng khi group **chưa có** offset hợp lệ cho partition đó. Offset đã commit còn nằm trong khoảng dữ liệu nên được dùng, `latest` bị bỏ qua.
:::

:::interview[20. Group đã commit offset 10 nhưng dữ liệu còn giữ bắt đầu từ 45, `auto.offset.reset=none`: chuyện gì xảy ra?]{level=mid}
Consumer ném exception (offset ngoài khoảng, không có chính sách reset). `none` nghĩa là "đừng tự đoán, báo lỗi cho tôi". Với `earliest` nó sẽ nhảy tới 45, với `latest` nhảy tới cuối log. Tình huống này hay gặp khi consumer dừng lâu hơn retention.
:::

:::interview[21. Vòng lặp gọi `commitSync()` ngay sau `poll()` rồi mới xử lý record: đảm bảo giao nhận gì?]{level=mid}
At-most-once: offset đã commit trước khi xử lý, crash giữa chừng thì các record còn lại không bao giờ được xử lý. Commit **sau** khi xử lý là at-least-once (crash thì xử lý lại). Muốn tác dụng đúng một lần thì at-least-once cộng xử lý idempotent, hoặc lưu offset cùng transaction với kết quả.
:::

:::interview[22. Commit offset 2000 bị mất trên mạng, sau đó commit 3000 thành công. Cần làm gì?]{level=mid}
Không cần làm gì. Offset commit là "đã xử lý xong tới đây", nên 3000 bao trùm 2000. Đó cũng là lý do `commitAsync` không tự retry: retry một commit cũ có thể ghi đè một commit mới hơn.
:::

:::interview[23. Gọi `subscribe()` rồi `assign()` trên cùng một consumer thì sao?]{level=junior}
`IllegalStateException` ("Subscription to topics, partitions and pattern are mutually exclusive"), mình đã chạy thử. `subscribe()` dùng cơ chế consumer group (broker chia partition), `assign()` là tự chọn partition và không có rebalance. Muốn đọc đúng partition 0 và 1 thì chỉ dùng `assign()`.
:::

:::interview[24. Những sự kiện nào gây rebalance cho consumer group?]{level=mid}
Một consumer tham gia group; một consumer rời đi hoặc bị coi là chết (quá `session.timeout.ms` không heartbeat, hoặc quá `max.poll.interval.ms` không gọi `poll`); số partition của topic đang subscribe tăng; một topic mới khớp pattern subscribe. Gửi thêm message hay thêm producer không gây rebalance.
:::

:::interview[25. Mỗi batch xử lý mất khoảng 6 phút và consumer liên tục bị rebalance. Sửa thế nào?]{level=mid}
Vượt `max.poll.interval.ms` (mặc định 5 phút) nên consumer bị đá khỏi group. Tăng `max.poll.interval.ms` cho phù hợp, giảm `max.poll.records` để mỗi vòng ít việc hơn, hoặc tách xử lý nặng sang thread khác và `pause()`/`resume()` partition. Tăng `session.timeout.ms` không giúp, vì heartbeat chạy ở thread riêng.
:::

:::interview[26. Làm sao dừng consumer ngay và tắt ứng dụng gọn gàng?]{level=mid}
Từ thread khác (ví dụ shutdown hook) gọi `consumer.wakeup()`; `poll()` đang chạy ném `WakeupException`; bắt nó, commit offset nếu cần, rồi `close()` trong `finally` để rời group ngay thay vì chờ session timeout. `KafkaConsumer` không thread-safe, `wakeup()` là phương thức duy nhất được gọi từ thread khác.
:::

:::interview[27. Producer ghi với `acks=1`, follower chưa kịp sao chép. Khi nào consumer thấy record?]{level=senior}
Khi high watermark vượt qua offset của record, tức mọi replica trong ISR đã có nó. Consumer chỉ đọc được tới high watermark. Nên `acks=1` làm producer nhanh hơn nhưng không làm consumer thấy dữ liệu sớm hơn; nó chỉ cho phép producer được xác nhận một record mà sau đó có thể mất.
:::

:::interview[28. Partition RF=3, `min.insync.replicas=2`, hai replica chết. Consumer đọc được không?]{level=mid}
Được: leader còn lại vẫn phục vụ fetch. Min ISR chỉ chặn producer `acks=all` (`NotEnoughReplicasException`); producer `acks=1` vẫn ghi được. Min ISR là luật cho việc ghi, không phải cho việc đọc.
:::

:::interview[29. Hai ứng dụng (giao hàng và giám sát) đều cần đọc mọi đơn hàng từ một topic. Cấu hình thế nào?]{level=junior}
Mỗi ứng dụng một `group.id` riêng. Trong một group, mỗi partition chỉ giao cho một consumer, nên dùng chung group thì hai ứng dụng sẽ chia nhau message. Mỗi group có offset riêng nên đọc độc lập.
:::

:::interview[30. Mục tiêu 1 GB/s, mỗi consumer xử lý được 50 MB/s. Topic cần tối thiểu bao nhiêu partition?]{level=junior}
20 partition (1000 / 50), và 20 consumer trong group để đạt mức đó, vì một partition chỉ được một consumer trong group đọc. Thực tế cộng dự phòng cho tăng trưởng vì giảm số partition là không thể và tăng thì đổi ánh xạ key.
:::

## 6. Topic, retention và compaction

:::interview[31. Đặt cả `log.retention.hours=168`, `log.retention.minutes=168` và `log.retention.ms=168` thì dữ liệu giữ bao lâu?]{level=mid}
168 mili giây. Thứ tự ưu tiên là `ms` > `minutes` > `hours`. Câu này kiểm tra bạn biết thứ tự, không phải một cấu hình nên dùng. Lưu ý xoá diễn ra theo segment: segment đang ghi (active) không bị xoá dù đã quá hạn.
:::

:::interview[32. Topic compacted nhận record key K với value null. Chuyện gì xảy ra, và compaction chạy khi nào?]{level=mid}
Record đó là tombstone: khi log cleaner chạy, mọi bản cũ của K bị xoá, tombstone được giữ thêm `delete.retention.ms` (mặc định 24 giờ) để consumer kịp thấy rồi cũng bị xoá. Cleaner chỉ làm việc trên segment đã đóng (không phải segment active), khi tỉ lệ "dirty" vượt `min.cleanable.dirty.ratio` (mặc định 0.5) hoặc quá `max.compaction.lag.ms`. Record đã ghi không sửa được; muốn "sửa" thì ghi bản mới cùng key.
:::

:::interview[33. Producer ghi vào topic chưa tồn tại khi broker bật `auto.create.topics.enable=true`?]{level=junior}
Broker tạo topic với cấu hình **của broker**: `num.partitions` và `default.replication.factor` (producer không truyền được số partition). Production nên tắt tính năng này: một lỗi gõ tên topic tạo ra topic rác với cấu hình mặc định, thường là 1 partition.
:::

## 7. Streams, Schema Registry và Connect

:::interview[34. Toán tử nào của Kafka Streams là stateful, và KStream join KTable cho ra gì?]{level=mid}
Stateful: `aggregate`, `count`, `reduce`, `join`, các thao tác windowed; chúng cần state store (RocksDB) và changelog topic. Stateless: `map`, `filter`, `flatMap`, `branch`, `peek`. KStream–KTable join cho ra **KStream**: mỗi record mới của stream tra cứu giá trị hiện tại của table.
:::

:::interview[35. Topic "purchase" có 5 partition, "customer" có 3 partition, muốn join stream với bảng khách hàng. Làm sao?]{level=senior}
Join KStream–KTable yêu cầu co-partitioning (cùng số partition, cùng cách chia key). Hai cách: dùng **GlobalKTable** cho `customer` (mỗi instance giữ toàn bộ bảng, hợp với bảng nhỏ, không cần co-partitioning), hoặc repartition một bên cho khớp số partition (thêm một topic trung gian, tốn I/O).
:::

:::interview[36. Topic nội bộ của Streams đặt tên theo gì, và exactly-once của Streams áp dụng cho luồng nào?]{level=mid}
Theo `application.id`, ví dụ `<application.id>-<store>-changelog` và `-repartition`, nên đổi `application.id` là mất state. Exactly-once (`processing.guarantee=exactly_once_v2`) áp dụng cho luồng **Kafka → Kafka** (đọc, xử lý, ghi, commit offset trong một transaction); tác dụng ra ngoài như gọi HTTP, ghi DB khác không được bao gồm.
:::

:::interview[37. Ứng dụng Streams trên Kubernetes khởi động lại rất lâu vì phải dựng lại state. Cải thiện thế nào?]{level=senior}
Gắn persistent volume cho thư mục state (`state.dir`, RocksDB) để khi khởi động lại chỉ phải đọc phần changelog còn thiếu thay vì toàn bộ. Thêm standby replica (`num.standby.replicas`) để task chuyển sang instance đã có sẵn bản sao state. Thêm partition hay thêm thread không giải quyết việc phải đọc lại changelog.
:::

:::interview[38. Schema Registry lưu schema ở đâu, nói giao thức gì, và ai từ chối một schema không tương thích?]{level=mid}
Schema nằm trong topic Kafka `_schemas` (compacted); Registry là dịch vụ REST qua HTTP/HTTPS. Khi producer dùng `KafkaAvroSerializer` gửi schema mới không tương thích, **Schema Registry** từ chối đăng ký và serializer ném lỗi ở phía producer. Broker không đọc payload nên không bao giờ từ chối vì schema. Registry lưu schema, không lưu dữ liệu Avro (dữ liệu nằm trên broker). Consumer gặp schema id chưa có trong cache thì gọi Registry để lấy.
:::

:::interview[39. Trong Avro, thêm một field không có default và xoá một field không có default là kiểu tiến hoá gì?]{level=senior}
Thêm field không default: **forward compatible** (consumer với schema cũ đọc được dữ liệu mới, bỏ qua field lạ; consumer schema mới không đọc được dữ liệu cũ vì thiếu giá trị). Xoá field không default: **backward compatible** (consumer schema mới đọc được dữ liệu cũ, bỏ qua field thừa). Field có default thì thêm/xoá đều full compatible, nên luôn đặt default cho field mới. Mặc định của Registry là `BACKWARD`.
:::

:::interview[40. JDBC source connector đọc 3 bảng với `tasks.max=2` trên cluster 3 worker. Có bao nhiêu task?]{level=mid}
Hai: số task = min(`tasks.max`, số đơn vị chia được), ở đây là min(2, 3); số worker không quyết định số task. Tương tự sink S3 đọc topic 2 partition thì tối đa 2 task có việc làm, dù cluster có 10 broker. Connect lưu cấu hình, offset và trạng thái trong ba topic nội bộ (`config.storage.topic`, `offset.storage.topic`, `status.storage.topic`).
:::

## Bài tập

### Bài 1: Kiểm chứng ba đáp án bằng lab

Dựng cluster 3 broker ở [bài 3](/posts/cau-hinh-kafka-theo-muc-tieu). Kiểm chứng: (a) câu 23 (`subscribe` + `assign`); (b) câu 17 (record không key gửi dồn); (c) câu 6 (broker mất dữ liệu).

**Lời giải.** (Kết quả mình chạy.)

```java
consumer.subscribe(List.of("orders"));
consumer.assign(List.of(new TopicPartition("orders", 0)));
// IllegalStateException: Subscription to topics, partitions and pattern are mutually exclusive

for (int i = 0; i < 30; i++) futures.add(producer.send(new ProducerRecord<>("orders", null, "x")));
// linger.ms=50 -> 30 null-key records sent in one burst -> partitions {0=30}
```

```bash
docker compose rm -sf kafka3 && docker compose up -d kafka3   # container mới = đĩa trống
docker exec kafka1 kafka-topics --bootstrap-server kafka1:29092 --describe --topic orders
# sau khoảng 20 giây: Isr: 1,2,3
```

Với (c), ảnh `cp-kafka` tự chạy `kafka-storage format` khi có `CLUSTER_ID`; với bản Apache thuần bạn phải tự format trước khi broker chịu khởi động.

### Bài 2: Viết lại một câu hỏi thời ZooKeeper

Viết lại câu "Liệt kê partition under-replicated bằng `kafka-topics --zookeeper localhost:2181 --describe --under-replicated-partitions`" cho Kafka hiện tại, và nêu cách xem trạng thái quorum controller.

**Lời giải.** `kafka-topics --bootstrap-server localhost:9092 --describe --under-replicated-partitions` (có replica ngoài ISR) và `--unavailable-partitions` (không có leader). Trạng thái quorum: `kafka-metadata-quorum --bootstrap-server localhost:9092 describe --status` (leader, voter, độ trễ của follower) và `describe --replication`. Trong giám sát, dùng metric `UnderReplicatedPartitions`, `OfflinePartitionsCount` và `ActiveControllerCount`.

## Câu hỏi phỏng vấn

### Junior

:::interview[Bạn ôn CCDAK thế nào mà không dùng dump?]{level=junior}
Đọc đề cương chính thức để biết phạm vi, học từ tài liệu Apache Kafka và Confluent, dựng một cluster trên máy để thử từng hành vi (offset reset, rebalance, `acks` khi mất broker), tự viết câu hỏi cho từng mảng và ôn lặp lại. Nếu Confluent có cung cấp câu hỏi mẫu chính thức thì làm thêm để quen dạng đề.
:::

:::interview[Vì sao nhiều đáp án ôn thi Kafka đã lỗi thời?]{level=junior}
Vì nhiều bộ câu hỏi được soạn thời Kafka còn dùng ZooKeeper: ACL, cấu hình động, bầu controller, cờ `--zookeeper` của CLI. Từ Kafka 4.0, ZooKeeper bị bỏ hẳn; metadata nằm trong `__cluster_metadata` do quorum controller KRaft quản lý. Ngoài ra mặc định của producer đổi ở 3.0 (`acks=all`, idempotence bật).
:::

### Mid

:::interview[Giải thích at-most-once, at-least-once và exactly-once ở phía consumer.]{level=mid}
At-most-once: commit trước khi xử lý, crash thì mất. At-least-once: xử lý rồi mới commit, crash thì xử lý lại, nên cần xử lý idempotent. Exactly-once trong Kafka là đọc–xử lý–ghi trong một transaction Kafka (Streams `exactly_once_v2`), chỉ cho luồng Kafka → Kafka; với hệ thống ngoài thì dùng at-least-once cộng khử trùng hoặc lưu offset cùng transaction với kết quả.
:::

:::interview[`acks`, `min.insync.replicas` và unclean leader election liên quan nhau thế nào?]{level=mid}
`acks=all` chờ mọi replica trong ISR; `min.insync.replicas` đặt số ISR tối thiểu để chấp nhận ghi với `acks=all`; tắt unclean election đảm bảo chỉ replica trong ISR được làm leader. Ba thứ cùng nhau (thường `all`, 2 trên RF 3, tắt unclean) cho đảm bảo: record đã xác nhận không mất khi một broker chết.
:::

### Senior

:::interview[KRaft thay đổi gì so với ZooKeeper, về vận hành?]{level=senior}
Một hệ thống thay vì hai: không còn ensemble ZooKeeper riêng để vá, giám sát, bảo mật. Metadata là một log được nhân bản bằng Raft, broker nhận thay đổi dạng sự kiện nên failover controller nhanh hơn và cluster chịu được nhiều partition hơn. Phải lên kế hoạch cho controller quorum (3 hoặc 5 voter, nên tách khỏi broker ở production), dùng `kafka-metadata-quorum` để giám sát, và migrate trên 3.x trước khi lên 4.x.
:::

:::interview[Chứng chỉ CCDAK có ý nghĩa gì khi tuyển senior backend?]{level=senior}
Nó cho thấy ứng viên nắm vững API và ngữ nghĩa của Kafka (offset, delivery guarantee, replication), nhưng không chứng minh khả năng thiết kế: chọn có dùng Kafka hay không, đặt key, xử lý lỗi, outbox, vận hành và giám sát. Khi phỏng vấn mình vẫn hỏi một tình huống thực, ví dụ thiết kế consumer cập nhật số dư không mất không trùng.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| certification | /ˌsɜːtɪfɪˈkeɪʃn/ | chứng chỉ | "The certification checks API semantics, not system design." |
| proctored exam | /ˈprɒktəd ɪɡˈzæm/ | thi có giám sát | "It's a proctored exam, so you need a webcam and an empty room." |
| quorum | /ˈkwɔːrəm/ | nhóm đa số để ra quyết định | "A five-voter quorum survives two controller failures." |
| controller | /kənˈtrəʊlə/ | node quản lý metadata | "The active controller elects partition leaders." |
| high watermark | /haɪ ˈwɔːtəmɑːk/ | offset cao nhất mọi ISR đã có | "Consumers only read up to the high watermark." |
| tombstone | /ˈtuːmstəʊn/ | record value null để xoá key | "We send a tombstone to delete a key from the compacted topic." |
| log compaction | /lɒɡ kəmˈpækʃn/ | giữ bản mới nhất của mỗi key | "Log compaction keeps only the latest value per key." |
| co-partitioning | /kəʊ pɑːˈtɪʃənɪŋ/ | hai topic chia partition giống nhau | "A stream-table join requires co-partitioned inputs." |
| forward compatible | /ˈfɔːwəd kəmˈpætəbl/ | schema cũ đọc được dữ liệu mới | "Adding a field without a default is only forward compatible." |
| backward compatible | /ˈbækwəd kəmˈpætəbl/ | schema mới đọc được dữ liệu cũ | "Schema Registry enforces backward compatibility by default." |
| retriable error | /rɪˈtraɪəbl ˈerə/ | lỗi tạm thời, retry được | "Not enough replicas is retriable; message too large is not." |
| brain dump | /breɪn dʌmp/ | đề thi bị lộ | "I avoided brain dumps and studied from the docs and a local cluster." |
| deprecated | /ˈdeprəkeɪtɪd/ | không còn khuyên dùng, sắp bỏ | "The `--zookeeper` flag was deprecated and then removed." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
