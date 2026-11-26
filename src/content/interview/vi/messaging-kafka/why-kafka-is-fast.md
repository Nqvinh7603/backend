---
title: "Vì sao Kafka đạt throughput cao dù ghi mọi thứ xuống đĩa?"
level: mid
access: free
order: 90
tags: [kafka, performance, zero-copy]
posts: [kafka-vi-sao-nhanh-va-ben]
related: [kafka-topic-partition-offset, kafka-producer-send-batching, kafka-isr-high-watermark-durability]
---

## Trả lời ngắn

Kafka biến bài toán thành ghi tuần tự nối đuôi vào log, vốn nhanh gần bằng RAM trên cả HDD lẫn SSD. Nó dựa vào page cache của OS thay vì cache riêng trong JVM, gom message thành batch có nén ở cả producer, broker và consumer, và dùng zero-copy (`sendfile`) để đẩy dữ liệu từ page cache ra socket không qua user space. Partition cho phép song song hoá trên nhiều đĩa và broker.

## Giải thích sâu

- Sequential I/O: ghi ngẫu nhiên trên HDD chỉ vài trăm IOPS, còn ghi tuần tự đạt hàng trăm MB/s. Kafka chỉ append, không update tại chỗ, đọc cũng tuần tự theo offset.
- Page cache: broker ghi vào page cache và để OS flush. Consumer bắt kịp đầu log đọc thẳng từ RAM. Heap JVM nhỏ (khoảng 6 GB) nên GC ít ảnh hưởng, phần RAM còn lại để cho page cache.
- Batching: producer gom record theo partition (`batch.size`, `linger.ms`), một request chứa hàng nghìn record. Broker ghi nguyên batch, consumer kéo nguyên batch. Chi phí mỗi request được chia nhỏ.
- Nén end-to-end: batch nén bằng lz4/zstd ở producer, lưu nguyên dạng nén trên broker, giải nén ở consumer. Giảm băng thông mạng và đĩa nhiều lần với dữ liệu JSON.
- Zero-copy: `FileChannel.transferTo` dùng `sendfile`, dữ liệu đi page cache → NIC, bỏ qua hai lần copy và context switch. Lưu ý TLS làm mất zero-copy vì phải mã hoá ở user space.
- Định dạng nhị phân thống nhất: producer, đĩa và network dùng cùng một định dạng record batch, broker không phải chuyển đổi.
- Song song: partition rải trên nhiều broker và đĩa; consumer group đọc song song.

Đánh đổi: latency từng message không phải thấp nhất (do chờ batch), và broker phụ thuộc vào RAM dư cho page cache.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: không fsync mỗi message thì sao gọi là bền? Độ bền đến từ replication, không phải fsync.
- Ý Senior: consumer chậm đọc dữ liệu cũ không còn trong page cache sẽ gây đọc đĩa và có thể làm chậm producer trên cùng broker.
- **Hiểu lầm thường gặp:** Kafka nhanh vì giữ mọi thứ trong RAM. Nó ghi đĩa, chỉ là ghi theo cách đĩa thích nhất.
