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

Kafka chỉ ghi nối vào cuối file, để page cache của OS lo phần cache, gom message thành batch nén và gửi ra mạng bằng zero-copy. Partition chia tải ra nhiều đĩa, nhiều broker.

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

## 1. Broker nối cả batch vào cuối file log

Trên đĩa của broker, mỗi partition là một dãy file log. Message mới luôn được nối vào cuối, và ghi tuần tự như vậy nhanh ngay cả trên HDD.

Producer gom nhiều message thành một batch và nén trước khi gửi. Ở cấu hình mặc định, broker lưu nguyên batch đã nén, consumer tự giải nén. Mạng và đĩa đều đỡ tải.

## 2. Consumer đọc thẳng từ page cache qua `sendfile`

Dữ liệu vừa ghi vẫn còn trong page cache, tức phần RAM mà OS dùng để cache file. Consumer theo kịp producer sẽ đọc từ đó, broker không cần cache thêm trong JVM.

Lệnh `sendfile` chuyển dữ liệu từ page cache ra socket mà không chép qua bộ nhớ của broker, gọi là zero-copy. Khi bật TLS, broker phải đọc dữ liệu lên để mã hoá nên mất zero-copy và CPU tăng. Các kỹ thuật còn lại không đổi.

## 3. Đổi lại, Kafka cần RAM dư và chờ gom batch

Đừng cấp gần hết RAM cho heap, vì page cache cần phần còn lại. Consumer đọc lại dữ liệu tuần trước sẽ bắt broker đọc đĩa và đẩy dữ liệu mới ra khỏi cache.

Tăng `linger.ms` để gom batch lớn hơn thì throughput tăng, nhưng từng message tới nơi muộn hơn.

## Câu hỏi nối tiếp

- **Không fsync từng message sao gọi là bền?** Độ bền đến từ nhiều bản sao trên nhiều broker.
- **Consumer chậm ảnh hưởng gì tới broker?** Đọc đĩa nhiều hơn, làm chậm cả consumer khác.
- **Bẫy:** Nói Kafka giữ mọi thứ trong RAM là sai. Message nằm trong file log trên đĩa, RAM chỉ là cache.
