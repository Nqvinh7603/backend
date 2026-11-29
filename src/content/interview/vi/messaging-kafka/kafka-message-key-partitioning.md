---
title: "Kafka chọn partition cho record thế nào, và thay đổi số partition của topic đang chạy có vấn đề gì?"
level: junior
access: pro
order: 220
subtopic: kafka-core
tags: [kafka, partitioning, message-key]
posts: [kafka-producer-ben-trong, kafka-vi-sao-nhanh-va-ben, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-topic-partition-offset, kafka-ordering-guarantees, kafka-partition-count-sizing]
---

## Trả lời ngắn

Record **có key** thì partition = **`murmur2(key) % số partition`**: cùng key luôn vào cùng partition và **giữ thứ tự**. Record **không key** dùng **sticky partitioner** (từ Kafka 2.4; 3.3+ cải tiến thành uniform sticky): dồn vào một partition tới khi đầy batch rồi chuyển, cho batch lớn hơn. Số partition **tăng được, không giảm được**, và **tăng làm key đổi partition**, phá thứ tự theo key trong giai đoạn chuyển tiếp.

## 1. Tăng partition gây gì?

Từ 6 lên 8: `hash % 6` khác `hash % 8`, nên event mới của `order-42` có thể **vào partition khác** event cũ.

- Hai consumer có thể xử lý event cũ và mới của **cùng đơn song song**, sai thứ tự.
- **Topic compacted**: bản cũ và mới của một key nằm ở hai partition; compaction không còn giữ "bản mới nhất" đúng nghĩa.

## 2. Tăng an toàn hơn thế nào?

- **Dừng producer**, chờ consumer xử lý hết, rồi tăng.
- Hoặc **tạo topic mới** nhiều partition hơn và chuyển dần (dual write hoặc mirror), cho consumer đọc hết topic cũ trước.

**Giảm partition** thì Kafka không hỗ trợ (phải trộn log nhiều partition và hỏng offset): tạo topic mới và migrate.

## 3. Một key quá nóng thì sao?

Một merchant chiếm 40% traffic: thêm **hậu tố** (`merchant-7#0..3`) để rải ra nhiều partition. Đổi lại **mất thứ tự toàn cục của key đó**; chỉ làm khi nghiệp vụ cho phép thứ tự theo đơn vị nhỏ hơn (theo đơn hàng thay vì theo merchant).

## Tóm tắt

- Có key: `murmur2(key) % N`, cùng key cùng partition.
- Không key: sticky partitioner, không giữ thứ tự.
- Tăng partition đổi ánh xạ key → partition.
- Không giảm được; muốn giảm thì tạo topic mới.
- Key nóng: salt key, chấp nhận thứ tự hẹp hơn.

## Câu hỏi nối tiếp

- **Chọn key thế nào?** Theo đơn vị cần thứ tự (`orderId`, `accountId`), không theo thứ ít giá trị (`country`) gây lệch tải.
- **Key null có giữ thứ tự không?** Không. Nên chọn số partition dư ngay từ đầu để khỏi phải tăng.
- **Bẫy:** "Tăng partition là an toàn, không ảnh hưởng gì." Nó đổi ánh xạ key → partition.
