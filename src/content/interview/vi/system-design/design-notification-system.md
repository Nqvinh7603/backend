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

Service nghiệp vụ **không gọi thẳng nhà cung cấp** mà gọi **Notification API**, đẩy vào **hàng đợi theo kênh và ưu tiên**; worker gửi dưới quota, retry lỗi tạm thời, hết lượt thì vào **DLQ**.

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
2. Topic riêng theo ưu tiên: OTP không chờ marketing.
3. At-least-once cộng idempotency key.

## 1. Luồng đi thế nào?

Giống bưu điện có quầy chuyển phát nhanh riêng: thư khẩn không phải xếp sau xe tải quảng cáo.

```text
order-service → outbox → Notification API → Kafka (otp | transactional | marketing)
  → worker → nhà cung cấp SMS/email/push
```

16 triệu tin/ngày ≈ 185 tin/s, đỉnh ~2.800 tin/s. Nhà cung cấp chậm thì **không kéo hỏng đặt hàng**.

## 2. Lỗi nào retry?

| Lỗi | Xử lý |
|---|---|
| Timeout, 5xx, 429 | Retry có backoff + jitter |
| 400, số bị chặn | Không retry, đánh dấu thất bại |
| Hết lượt | **DLQ** (hàng đợi lỗi), alert |

## 3. Không gửi OTP hai lần thế nào?

- Key `otp:{request_id}`, **`SET NX`** trong Redis trước khi gửi.
- Giới hạn tần suất ("3 tin khuyến mãi/ngày") **chỉ áp cho marketing**, không áp cho OTP.

## Câu hỏi nối tiếp

- **Nhà cung cấp SMS chết?** Circuit breaker, chuyển sang nhà dự phòng.
- **Thêm consumer có đủ không?** Không; OTP vẫn chờ phần tồn phía trước trong cùng hàng đợi.
- **Bẫy:** "Exactly-once với nhà cung cấp ngoài." Không có; chỉ có at-least-once cộng dedup.
