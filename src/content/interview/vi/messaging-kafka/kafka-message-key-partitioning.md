---
title: "Kafka chọn partition cho record thế nào, và thay đổi số partition của topic đang chạy có vấn đề gì?"
level: junior
access: pro
order: 60
tags: [kafka, partitioning, message-key]
posts: [kafka-producer-ben-trong, kafka-vi-sao-nhanh-va-ben, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-topic-partition-offset, kafka-ordering-guarantees, kafka-partition-count-sizing]
---

## Trả lời ngắn

Record có key thì partition = `murmur2(key) % số partition`, nên cùng key luôn vào cùng partition và giữ thứ tự. Record không key thì từ Kafka 2.4 dùng sticky partitioner (Kafka 3.3+ cải tiến thành uniform sticky): dồn vào một partition đến khi đầy batch rồi chuyển, giúp batch lớn hơn. Có thể tăng số partition nhưng không giảm được, và tăng sẽ làm key được ánh xạ sang partition khác, phá thứ tự theo key trong giai đoạn chuyển tiếp.

## Giải thích sâu

### Tăng partition

Từ 6 lên 8 partition: `hash % 6` khác `hash % 8`, nên event mới của `order-42` có thể vào partition khác event cũ. Consumer khác nhau có thể xử lý event cũ và mới của cùng đơn hàng song song, sai thứ tự. Với topic compacted, bản ghi cũ và mới của một key nằm ở hai partition, compaction không còn giữ "bản mới nhất" đúng nghĩa.

Cách làm an toàn hơn: dừng producer, chờ consumer xử lý hết, rồi tăng; hoặc tạo topic mới với số partition lớn hơn và chuyển dần (dual write hoặc mirror), cho consumer đọc hết topic cũ trước.

### Giảm partition

Kafka không hỗ trợ, vì phải trộn log của nhiều partition và làm hỏng offset. Muốn giảm thì tạo topic mới và migrate.

### Partitioner tuỳ chỉnh

Khi một key quá nóng (một merchant chiếm 40% traffic), có thể thêm hậu tố (`merchant-7#0..3`) để rải ra nhiều partition, đổi lại mất thứ tự toàn cục của key đó; chỉ làm khi nghiệp vụ cho phép thứ tự theo đơn vị nhỏ hơn (theo đơn hàng thay vì theo merchant).

## Mẹo trả lời / Câu hỏi nối tiếp

- Chọn key theo đơn vị cần thứ tự (orderId, accountId), không theo thứ có ít giá trị (country) gây lệch tải.
- Hỏi tiếp: key null có giữ thứ tự không? Không.
- Ý Senior: chọn số partition dư ngay từ đầu để tránh phải tăng sau này.
- **Hiểu lầm thường gặp:** tăng partition là thao tác an toàn không ảnh hưởng gì. Nó thay đổi ánh xạ key → partition.
