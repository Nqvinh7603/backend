---
title: "Thiết kế hệ thống thông báo cho 16 triệu tin mỗi ngày qua push, SMS và email?"
level: senior
access: max
order: 570
subtopic: classic-designs
tags: [classic-design, notification, queue, idempotency]
posts: [thiet-ke-he-thong-thong-bao]
related: [overload-protection-traffic-spike, handling-technical-disagreement]
quiz:
  question: "OTP đăng nhập bị trễ 10 phút vì đứng sau 5 triệu tin khuyến mãi trong cùng hàng đợi. Sửa thế nào?"
  options:
    - "Tăng số lần retry cho OTP để nó được gửi nhanh hơn"
    - "Tách topic theo ưu tiên để OTP không xếp sau marketing"
    - "Áp giới hạn tần suất cho OTP giống tin khuyến mãi"
    - "Thêm consumer cho hàng đợi chung là đủ, khỏi tách"
  answer: 1
  why: "Cùng một hàng đợi thì OTP vẫn phải chờ phần tồn phía trước, và worker còn bị quota nhà cung cấp giới hạn nên thêm consumer không xoá được hàng chờ. Topic riêng theo ưu tiên cho OTP đi đường riêng."
  wrong:
    - "Retry chỉ chạy khi gửi lỗi. OTP đang nằm chờ trong hàng đợi chứ chưa được gửi lần nào."
    - "Giới hạn tần suất làm OTP bị chặn hoặc chậm thêm, trong khi OTP cần đi ngay."
    - "Hàng đợi chung vẫn vào trước ra trước: OTP mới đứng sau 5 triệu tin, và quota nhà cung cấp chặn tốc độ xả."
---

## Trả lời ngắn

Service nghiệp vụ gọi Notification API, API đẩy tin vào hàng đợi theo kênh và ưu tiên. Worker gửi trong quota, hết lượt retry thì chuyển vào DLQ.

```mermaid
flowchart TD
  S["Service nghiệp vụ"] --> A["Notification API<br/>dedup, tuỳ chọn, giới hạn"]
  A --> Q["Queue theo kênh, ưu tiên"]
  Q --> W["Worker gửi dưới quota"]
  W -->|"gọi API"| P["Nhà cung cấp"]
  W -->|"hết lượt retry"| D["DLQ, alert"]
```

**3 ý phải nói:**

1. Tách khỏi luồng nghiệp vụ.
2. Topic riêng: OTP không chờ marketing.
3. At-least-once cộng idempotency key.

## 1. Tách việc gửi tin khỏi đặt hàng bằng outbox và Kafka

```text
order-service → outbox → Notification API → Kafka (otp | transactional | marketing)
  → worker → nhà cung cấp SMS/email/push
```

`order-service` ghi đơn hàng và một dòng outbox trong cùng transaction rồi trả lời khách. Nhà cung cấp SMS chậm 30 giây thì đơn vẫn đặt xong, chỉ có tin nhắn tới muộn.

16 triệu tin mỗi ngày là khoảng 185 tin/s, đỉnh khoảng 2.800 tin/s. Tốc độ gửi bị quota giới hạn, nên đợt khuyến mãi 5 triệu tin phải xếp hàng rất lâu. OTP có topic và worker riêng thì không phải chờ.

## 2. Chỉ retry lỗi tạm thời

| Lỗi | Xử lý |
|---|---|
| Timeout, 5xx, 429 | Retry có backoff và jitter |
| 400, số bị chặn | Không retry, đánh dấu thất bại |
| Hết lượt retry | Chuyển vào DLQ (hàng đợi lỗi), alert |

Jitter là khoảng chờ ngẫu nhiên, để các tin lỗi cùng lúc không gửi lại cùng một giây.

## 3. Chống gửi trùng OTP bằng `SET NX`

Kafka có thể giao trùng tin. Trước khi gửi, worker chạy `SET otp:{request_id} 1 NX EX 300`. Không đặt được key thì bỏ qua, vì tin đã có worker xử lý. Nhà cung cấp báo lỗi thì xoá key để còn retry được.

Giới hạn 3 tin khuyến mãi mỗi ngày chỉ áp cho marketing. Áp nhầm vào OTP là người dùng không đăng nhập được.

## Câu hỏi nối tiếp

- **Nhà cung cấp SMS ngừng hoạt động?** Circuit breaker chuyển sang nhà dự phòng.
- **Thêm consumer cho hàng đợi chung có đủ không?** Không. OTP vẫn chờ phần tồn phía trước, và quota vẫn giới hạn tốc độ gửi.
- **Bẫy:** Đừng hứa exactly-once với nhà cung cấp ngoài. Lời gọi timeout thì không biết tin đã đi hay chưa, nên chỉ có at-least-once cộng chống trùng.
