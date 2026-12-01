---
title: "Vì sao Kafka đạt throughput cao dù ghi mọi thứ xuống đĩa?"
level: mid
access: free
order: 240
subtopic: kafka-core
tags: [kafka, performance, zero-copy]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-topic-partition-offset, kafka-producer-send-batching, kafka-isr-high-watermark-durability]
quiz:
  question: "Đội bật TLS giữa consumer và broker, thấy CPU broker tăng khi consumer đọc. Lý do gắn với thiết kế của Kafka là gì?"
  options:
    - "TLS tắt page cache nên mọi lần đọc phải xuống đĩa"
    - "TLS bắt Kafka ghi ngẫu nhiên thay vì nối đuôi log"
    - "TLS làm mất nén batch end-to-end giữa hai đầu"
    - "Mất zero-copy `sendfile`, vì dữ liệu phải mã hoá trước khi gửi"
  answer: 3
  why: "Zero-copy đẩy thẳng từ page cache ra socket; với TLS dữ liệu phải được đọc lên để mã hoá nên mất tác dụng. Ghi tuần tự, page cache và nén batch không đổi."
---

## Trả lời ngắn

Kafka biến việc ghi thành **ghi tuần tự nối đuôi vào log**, dựa vào **page cache của OS**, **gom batch có nén** end-to-end và đẩy dữ liệu ra socket bằng **zero-copy**; **partition** cho song song trên nhiều đĩa và broker.

```mermaid
flowchart TD
  P["Producer: batch + nén"] --> L["Append tuần tự vào log"]
  L --> C["Page cache của OS"]
  C -->|"sendfile, zero-copy"| N["Socket tới consumer"]
  N --> D["Consumer giải nén batch"]
```

**3 ý phải nói:**

1. **Ghi tuần tự, chỉ append**, và dùng **page cache** thay vì cache riêng trong JVM.
2. **Batch + nén end-to-end**, **zero-copy** `sendfile` (mất tác dụng khi bật **TLS**), **partition** để song song.
3. Đánh đổi: latency từng message không thấp nhất, **cần RAM dư** cho page cache; consumer đọc dữ liệu cũ gây đọc đĩa.

## 1. Những kỹ thuật nào làm nên tốc độ?

- **Sequential I/O**: ghi ngẫu nhiên trên HDD chỉ vài trăm IOPS, ghi tuần tự đạt hàng trăm MB/s. Kafka chỉ append, đọc cũng tuần tự theo offset.
- **Page cache**: broker ghi vào page cache và để OS flush; consumer bắt kịp đầu log **đọc thẳng từ RAM**. Heap JVM nhỏ (khoảng 6 GB), RAM còn lại cho page cache.
- **Batching**: producer gom record theo partition (`batch.size`, `linger.ms`); một request chứa hàng nghìn record.
- **Nén end-to-end**: nén lz4/zstd ở producer, **lưu nguyên dạng nén** trên broker, giải nén ở consumer.
- **Zero-copy**: `FileChannel.transferTo` dùng `sendfile`, dữ liệu đi page cache → NIC, bỏ hai lần copy và context switch.
- **Định dạng nhị phân thống nhất**: producer, đĩa, network cùng một định dạng record batch; broker không chuyển đổi.
- **Song song**: partition rải trên nhiều broker và đĩa; consumer group đọc song song.

## 2. Zero-copy có luôn hoạt động không?

**Không.** **TLS làm mất zero-copy**, vì phải mã hoá ở user space. Topic đặt codec nén khác producer cũng buộc broker giải nén và nén lại.

## 3. Đánh đổi là gì?

| Đánh đổi | Chi tiết |
|---|---|
| Latency từng message | Không thấp nhất, vì chờ batch |
| Phụ thuộc RAM | Cần RAM dư cho page cache |
| Consumer chậm | Đọc dữ liệu cũ ngoài page cache gây đọc đĩa, có thể làm chậm producer trên cùng broker |

## Câu hỏi nối tiếp

- **Không fsync mỗi message thì sao gọi là bền?** Độ bền đến từ replication, không phải fsync.
- **Consumer chậm ảnh hưởng gì tới broker?** Đọc đĩa dữ liệu cũ, đẩy dữ liệu nóng khỏi page cache.
- **Bẫy:** "Kafka nhanh vì giữ mọi thứ trong RAM." Nó ghi đĩa, chỉ là ghi theo cách đĩa thích nhất.
