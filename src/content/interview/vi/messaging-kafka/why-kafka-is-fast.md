---
title: "Vì sao Kafka đạt throughput cao dù ghi mọi thứ xuống đĩa?"
level: mid
access: pro
order: 240
subtopic: kafka-core
tier: extended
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
  wrong:
    - "Page cache vẫn hoạt động như cũ. TLS chỉ thêm bước mã hoá sau khi dữ liệu được đọc lên từ cache."
    - "TLS chỉ tác động lên dữ liệu trên đường truyền. Log trên đĩa vẫn được ghi nối đuôi."
    - "Nén do producer làm trên batch và vẫn giữ nguyên. TLS mã hoá phần đã nén khi truyền đi."
---

## Trả lời ngắn

Kafka **ghi tuần tự nối đuôi**, dựa vào **page cache của OS**, **gom batch có nén**, và đẩy dữ liệu ra mạng bằng **zero-copy**. **Partition** cho chạy song song trên nhiều đĩa, nhiều broker.

```mermaid
flowchart TD
  P["Producer gửi batch nén"] --> L["Ghi nối đuôi vào log"]
  L --> C["Page cache của OS"]
  C -->|"zero-copy sendfile"| S["Socket tới consumer"]
  C -->|"bật TLS"| E["Phải đọc lên để mã hoá"]
```

**3 ý phải nói:**

1. Ghi tuần tự, dùng page cache.
2. Batch nén, zero-copy, partition.
3. Cần RAM dư cho page cache.

## 1. Những kỹ thuật nào làm nên tốc độ?

Giống chép sổ: viết liền mạch xuống trang cuối nhanh hơn nhiều so với lật tìm chỗ trống để chèn.

- **Ghi tuần tự**: đĩa, kể cả HDD, ghi nối đuôi rất nhanh.
- **Page cache**: OS cache sẵn, khỏi giữ thêm cache trong JVM.
- **Batch + nén**: producer nén, broker giữ nguyên, consumer giải nén.
- **Zero-copy** (`sendfile`): dữ liệu đi thẳng từ page cache ra socket, không qua bộ nhớ ứng dụng.

## 2. Zero-copy có luôn hoạt động không?

Không. Bật **TLS** thì dữ liệu phải được đọc lên để mã hoá trước khi gửi, nên mất zero-copy và CPU broker tăng.

## 3. Đánh đổi là gì?

- Latency từng message không thấp nhất, vì chờ gom batch.
- Cần **RAM dư** cho page cache; consumer đọc dữ liệu cũ phải xuống đĩa và đẩy dữ liệu nóng khỏi cache.

## Câu hỏi nối tiếp

- **Không fsync từng message sao gọi là bền?** Độ bền đến từ nhiều bản sao trên nhiều broker.
- **Consumer chậm ảnh hưởng gì tới broker?** Đọc đĩa nhiều, làm chậm cả consumer khác.
- **Bẫy:** "Kafka nhanh vì giữ mọi thứ trong RAM." Nó ghi đĩa, chỉ là ghi theo cách đĩa thích nhất.
