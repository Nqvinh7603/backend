---
title: "Nhìn biểu đồ consumer lag: tăng đều, dồn một partition hay răng cưa. Mỗi dạng gợi ý nguyên nhân gì?"
level: senior
access: pro
order: 460
subtopic: consumer
tier: extended
tags: [kafka, consumer-lag, monitoring, troubleshooting]
posts: [kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-consumer-lag-scaling, kafka-consumer-liveness-max-poll, kafka-poison-pill-retry-dlq]
quiz:
  question: "Lag của group tăng rồi giảm về gần 0, lặp lại khoảng 5 phút một lần. Log có `consumer poll timeout has expired` và `member ... leaving group`. Nguyên nhân?"
  options:
    - "Producer gửi theo lô mỗi 5 phút"
    - "Một batch xử lý lâu hơn `max.poll.interval.ms`, consumer bị đá khỏi group, rebalance lặp lại"
    - "Retention xoá message cũ nên lag tự giảm"
    - "Auto commit 5 giây một lần nên lag dao động"
  answer: 1
  why: "Dòng log cho thấy consumer bị loại vì poll quá chậm, kéo theo rebalance; trong lúc rebalance không ai xử lý nên lag dồn lên. Giảm `max.poll.records` hoặc xử lý nhanh hơn."
  wrong:
    - "Gửi theo lô cũng tạo răng cưa, nhưng không làm consumer hết poll timeout và rời group như log ghi."
    - "Retention xoá đầu log chứ không đổi log end offset, và cũng không giải thích được dòng log rời group."
    - "Auto commit 5 giây không tạo được chu kỳ 5 phút, và commit đều thì không có log poll timeout."
---

## Trả lời ngắn

Đọc lag theo từng partition và theo thời gian, rồi so tốc độ message vào với tốc độ xử lý. Mỗi dạng biểu đồ có nhóm nguyên nhân riêng.

```mermaid
flowchart TD
  L["Lag tăng"] --> P{"Theo partition?"}
  P -->|"đều mọi partition"| U["Vào nhanh hơn xử lý:<br/>downstream chậm, thiếu consumer"]
  P -->|"dồn một partition"| H{"Offset commit có nhích?"}
  H -->|"có, chậm"| K["Hot key"]
  H -->|"đứng yên"| S["Kẹt: message độc, thread treo"]
  P -->|"răng cưa"| R["Rebalance lặp lại"]
```

**3 ý phải nói:**

1. Xem lag theo partition, không chỉ tổng.
2. Offset đứng yên khác offset nhích chậm.
3. Răng cưa thường là rebalance.

## 1. So `CURRENT-OFFSET` giữa hai lần chạy lệnh

Chạy lệnh này hai lần, cách nhau một phút:

```bash
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group order-sync
# PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG    CONSUMER-ID
# 3          120400          188900          68500  consumer-2-...
```

Partition 3 còn 68.500 message chưa xử lý. Nếu lần sau `CURRENT-OFFSET` vẫn là 120400 thì consumer đang kẹt. Nếu số này có tăng nhưng chậm hơn `LOG-END-OFFSET` thì consumer vẫn chạy, chỉ là không theo kịp.

## 2. Tra nguyên nhân theo dạng biểu đồ lag

| Dạng | Thường do | Xem gì |
|---|---|---|
| Tăng đều mọi partition | DB/API phía sau chậm, lưu lượng tăng | thời gian xử lý một record, `records-consumed-rate` |
| Dồn một partition, vẫn nhích | hot key | phân bố key |
| Một partition đứng yên | message lỗi bị retry mãi, thread treo | log lỗi, thread dump |
| Răng cưa | rebalance lặp lại | log join/leave group |

Răng cưa hay đi kèm dòng log `consumer poll timeout has expired`: batch xử lý quá `max.poll.interval.ms`, consumer rời group và lag dồn lên trong lúc chia lại partition.

## 3. Cảnh báo theo số giây trễ

10.000 message có thể là hai giây ở topic này và một giờ ở topic khác. Nên đổi lag ra thời gian chờ bằng exporter, rồi cảnh báo khi nó tăng liên tục nhiều phút.

## Câu hỏi nối tiếp

- **Lag tăng thì thêm consumer luôn được không?** Chỉ có ích khi lag đều và số consumer còn ít hơn số partition, xem [consumer lag và scale](https://steelreed.com/interview/messaging-kafka/kafka-consumer-lag-scaling/).
- **Message lỗi làm kẹt partition thì sao?** Đưa sang DLQ sau vài lần thử, xem [poison pill và DLQ](https://steelreed.com/interview/messaging-kafka/kafka-poison-pill-retry-dlq/).
- **Bẫy:** Chỉ theo dõi tổng lag của group thì dễ bỏ sót một partition đang kẹt, vì các partition còn lại đều gần 0.
