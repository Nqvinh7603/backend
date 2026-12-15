---
title: "Thiết kế hệ thống thông báo: push, SMS, email, hàng đợi theo kênh, chống gửi trùng và giới hạn tần suất"
description: "Case study system design cho hệ thống gửi 16 triệu thông báo mỗi ngày qua APNs, FCM, SMS và email: ước lượng, API nhận yêu cầu, hàng đợi riêng theo kênh và độ ưu tiên, worker, template và tuỳ chọn người dùng, idempotency key, retry có backoff và dead letter, rate limit theo nhà cung cấp và theo người dùng, quản lý device token, theo dõi trạng thái và chiến dịch gửi hàng loạt."
date: 2026-11-19
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [system-design, notification, message-queue, idempotency, rate-limiting]
---

Gần như hệ thống nào cũng phải gửi thông báo: OTP, xác nhận đơn, nhắc lịch, khuyến mãi. Thiết kế dưới đây là một dịch vụ thông báo dùng chung, đi theo [quy trình 4 bước phỏng vấn system design](/posts/phong-van-system-design-quy-trinh-va-yeu-cau); phần đào sâu tập trung vào chống trùng, retry và giới hạn tần suất.

:::summary
```mermaid
flowchart LR
  S["Service gọi tới / chiến dịch"] --> API["Notification API<br/>trả 202"]
  API --> Q1[["Queue OTP"]]
  API --> Q2[["Queue giao dịch"]]
  API --> Q3[["Queue khuyến mãi"]]
  Q1 --> W["Worker theo kênh<br/>rate limit, retry"]
  Q2 --> W
  Q3 --> W
  W --> P["APNs, FCM, SMS, email"]
```

- Notification API chỉ kiểm tra, chống trùng, đọc tuỳ chọn rồi **đẩy vào hàng đợi**; worker mới gửi thật.
- **Hàng đợi riêng theo kênh và ưu tiên**: OTP không xếp sau 5 triệu email khuyến mãi.
- At-least-once + **idempotency key**; retry có backoff, jitter cho 5xx/429, không retry 4xx; quá số lần vào **dead letter**.
- **Rate limit** hai chiều: theo nhà cung cấp (quota của họ) và theo người dùng (N tin khuyến mãi/ngày, giờ yên lặng).
- Bẫy hay gặp: gọi thẳng nhà cung cấp trong request; nhà cung cấp chậm là luồng đặt hàng chậm theo.

**Đọc tiếp nếu:** OTP của bạn đang đi chung đường với khuyến mãi.
:::

::::sheet
### Yêu cầu và con số
Gửi qua push, SMS, email; **tin giao dịch** (OTP, đơn hàng) cần nhanh và chắc, **tin khuyến mãi** được trễ. Giới hạn thật là quota nhà cung cấp.

| Đại lượng | Ước lượng |
| --- | --- |
| Tin mỗi ngày | 16 triệu |
| Trung bình | ~185 tin/s |
| Đỉnh chiến dịch | ~2.800 tin/s |
| Log trạng thái | ~24 GB/ngày |

### Tách nhận khỏi gửi
API chỉ kiểm tra, chống trùng, đọc tuỳ chọn, dựng nội dung, **đẩy vào hàng đợi** rồi trả `202`. Worker của từng kênh mới gọi nhà cung cấp.

```mermaid
flowchart TD
  S["Service gọi tới"] --> API["Notification API"]
  API --> Q1[["Queue OTP ưu tiên cao"]]
  API --> Q2[["Queue push, SMS, email"]]
  Q1 --> W["Worker theo kênh"]
  Q2 --> W
  W --> P["APNs, FCM, SMS, email"]
  W -.->|"hết lượt retry"| D[["Dead letter"]]
```

### Chống gửi trùng
Hàng đợi và retry cho **at-least-once**, nên trùng chắc chắn xảy ra. Chặn ở API bằng **idempotency key**, ở worker bằng chuyển trạng thái có điều kiện.

```sql
UPDATE notification
SET status = 'SENDING'
WHERE id = ? AND status = 'PENDING';
-- 0 dòng: worker khác đang lo
```

### Retry và dead letter
Retry lỗi tạm thời với **backoff có jitter**, không retry lỗi vĩnh viễn. Quá số lần thì vào dead letter.

| Lỗi | Xử lý |
| --- | --- |
| Timeout, 5xx | Retry qua queue có delay |
| `429` + `Retry-After` | Tôn trọng, giảm tốc cả kênh |
| Token sai, email không tồn tại | Không retry |
| OTP đã hết hạn | Bỏ tác vụ |

### Rate limit và token
Hai loại giới hạn: theo **nhà cung cấp** (token bucket ~80% quota) và theo **người dùng** (N tin khuyến mãi mỗi ngày, giờ yên lặng).

- Tin giao dịch không bị giới hạn khuyến mãi
- Vẫn chống spam OTP: vài lần mỗi 10 phút
- APNs `410`, FCM `UNREGISTERED`: xoá token ngay
- Push không đảm bảo tới: có bản in-app

### Ghi nhớ
- Mỗi kênh × mức ưu tiên một hàng đợi riêng.
- Nhà cung cấp chậm chỉ làm kênh đó trễ.
- Circuit breaker mở thì chuyển nhà cung cấp SMS dự phòng.
- Ghi log và đẩy queue: dùng transactional outbox.
### Điểm phỏng vấn
- Sao không gọi thẳng SendGrid? → Chậm lây sang luồng đặt hàng, không chịu đỉnh.
- Không nhận OTP hai lần? → Idempotency key ở API, UPDATE có điều kiện ở worker.
- Nhà cung cấp SMS chính chết? → Circuit breaker mở, chuyển nhà cung cấp dự phòng.
### Lỗi thường gặp
- Đánh dấu "đã gửi" trước khi gửi: worker chết là tin mất hẳn.
- OTP xếp hàng sau 5 triệu email khuyến mãi.
- Không xoá token chết, mỗi chiến dịch lại gửi vào đó.
::::

## 1. Vấn đề

20 giờ, marketing bắn 5 triệu push qua một topic chung 12 partition. Cùng lúc, người dùng đăng nhập chờ OTP: OTP xếp sau hàng triệu tin khuyến mãi, tới sau **4 phút**, đã hết hạn.

## 2. Ý chính

Như bưu điện: quầy chỉ dán tem và bỏ đúng túi, người đưa thư từng tuyến phát theo nhịp riêng. API trả `202 Accepted` khi tin đã vào queue.

Trung bình chỉ ~185 tin/giây (16 triệu tin/ngày). Thứ quyết định thiết kế là **đỉnh** chiến dịch (~2.800 tin/giây) và **quota** nhà cung cấp. SMS đắt hơn push hàng trăm lần: chống trùng SMS bằng mọi giá.

| Thành phần | Việc |
| --- | --- |
| Notification API | kiểm tra, chống trùng, tuỳ chọn, dựng nội dung, ghi `PENDING`, đẩy queue |
| Hàng đợi | một queue mỗi kênh × ưu tiên |
| Worker | rate limit, gọi nhà cung cấp, retry, ghi trạng thái |

### 2.1 Chống trùng ở đâu?

- **API**: lưu `Idempotency-Key` (`order-98765-confirmed`) với `UNIQUE`; gặp lại trả kết quả cũ.
- **Worker**: `UPDATE … SET status = 'SENDING' WHERE status = 'PENDING'`; 0 dòng là worker khác đã lo. `SENDING` có **lease** vài phút để worker chết thì người khác nhận lại.
- **Khe còn lại**: gửi xong rồi chết trước khi ghi `SENT`; truyền id cho nhà cung cấp chống trùng (`apns-collapse-id`, collapse key của FCM).

### 2.2 Retry và rate limit

| Tình huống | Dùng | Không dùng |
| --- | --- | --- |
| timeout, 5xx | retry backoff + jitter qua queue có delay | `Thread.sleep` trong worker |
| `429` + `Retry-After` | giảm tốc cả kênh | retry ngay từng tin |
| 4xx (token sai, `410`) | dead letter, xoá token | retry |
| Quota nhà cung cấp | token bucket chung cả cụm, ~80% quota | rate limit riêng từng worker |
| Giới hạn người dùng | đếm tin khuyến mãi mỗi ngày, giờ yên lặng | áp cho OTP, cảnh báo bảo mật |

## 3. Trong Java

```java
SendResult handle(Notification n) {                              // n.attempt() bắt đầu từ 1, đi theo message
    if (repo.claim(n.id()) == 0) return DUPLICATE;               // PENDING -> SENDING, lease 5 phút
    if (n.attempt() == 1 && n.isMarketing() && userCap.incrementToday(n.userId()) > 2) return CAPPED;
    providerLimiter.acquire(n.channel());                     // token bucket chung cả cụm
    ProviderResponse r = provider.send(n);
    if (r.ok()) { repo.markSent(n.id(), r.providerMessageId()); return SENT; }
    if (!r.retryable() || n.attempt() == 4) {                     // 4xx hoặc hết lượt
        if (r.status() == 410) devices.delete(n.token());
        return deadLetter(n, r);
    }
    long cap = Math.min(30_000, 500L << n.attempt());
    scheduleRetry(n, ThreadLocalRandom.current().nextLong(cap)); // về PENDING, attempt + 1; full jitter, qua queue có delay
    return RETRY_SCHEDULED;
}
// luôn OK: SENT; lỗi 2 lần rồi OK: SENT ở lượt 3; luôn 503: DEAD_LETTER ở lượt 4; 410: DEAD_LETTER + xoá token
```

Ghi log và đẩy queue là hai hệ thống: dùng transactional outbox nếu không được mất tin.

::::deep[Kafka hay queue có delay sẵn?]
| | Kafka | SQS/RabbitMQ |
| --- | --- | --- |
| Mạnh | throughput lớn, đọc lại được, nhiều consumer group | ack từng message, visibility timeout, delay queue, DLQ sẵn |
| Yếu | tự làm topic retry theo tầng (`retry-1m`, `retry-10m`) và DLQ; tin chậm chặn partition | không đọc lại lịch sử |

Hay gặp: Kafka nhận sự kiện nghiệp vụ, notification service chuyển thành tác vụ trên queue có retry. Push qua APNs/FCM không đảm bảo tới hay đúng giờ: in-app inbox giúp người dùng vẫn thấy tin giao dịch khi push thất lạc.
::::

## 4. Làm việc với AI

**Giao cho AI:** bảng ước lượng, schema bảng `notification` và `device`, worker có test cho bốn loại phản hồi của nhà cung cấp.

**Tự kiểm trong thiết kế AI đưa ra:**

- [ ] API không gọi thẳng nhà cung cấp.
- [ ] OTP có queue và worker riêng, không chia với khuyến mãi.
- [ ] Không đánh dấu "đã gửi" trước khi gửi; có `SENDING` với lease.
- [ ] 4xx không retry; `410` xoá device token.

## 5. Bài tập

### Bài 1: Worker AI viết

AI viết worker "chống trùng chắc chắn": `SETNX sent:{key}` trong Redis, thành công thì gọi nhà cung cấp, lỗi thì `Thread.sleep(2^n giây)` rồi thử lại tối đa 5 lần cho mọi lỗi. Tìm ba vấn đề.

::::deep[Lời giải Bài 1]
- **Đánh dấu trước khi gửi**: worker chết sau `SETNX` là tin **không bao giờ** được gửi (at-most-once trá hình). Dùng `SENDING` có lease, quá hạn thì worker khác nhận lại.
- **`Thread.sleep` trong worker**: giữ thread và chặn tin sau trên cùng partition. Đẩy lại vào queue có delay.
- **Retry mọi lỗi**: `410 Unregistered` hay số điện thoại sai retry 5 lần là phí tiền SMS. Chỉ retry timeout, 5xx, 429; thêm jitter để các worker không dội cùng lúc.
::::

### Bài 2: Tách hàng đợi

Quay lại mục 1: một topic `notifications`, 12 partition, 12 worker. Sửa thiết kế để chiến dịch 5 triệu push không làm trễ OTP.

::::deep[Lời giải Bài 2]
- Tách theo **kênh × ưu tiên**: `otp-sms`, `otp-push`, `transactional-email`, `marketing-push`; mỗi topic một nhóm worker. OTP có worker luôn chạy sẵn.
- Chiến dịch đẩy vào queue với tốc độ có kiểm soát (2.000 tin/giây), dưới quota; rate limiter push dành sẵn một phần quota cho tin giao dịch.
::::

## Tóm tắt

- API chỉ đẩy vào queue và trả `202`.
- Mỗi kênh, mỗi mức ưu tiên một hàng đợi.
- Chống trùng ở API (idempotency key) và worker (`SENDING` có lease).
- Retry 5xx/429 có backoff và jitter; 4xx vào dead letter.
- Rate limit nhà cung cấp khác giới hạn người dùng.

Đọc thêm: [Idempotency trong hệ thống phân tán](/posts/idempotency-trong-he-thong-phan-tan).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| push notification | /pʊʃ ˌnoʊ.t̬ə.fəˈkeɪ.ʃən/ | thông báo đẩy | "Push notifications go through APNs and FCM, so delivery isn't guaranteed." |
| fan-out | /ˈfæn.aʊt/ | phát ra nhiều nơi | "The campaign fan-out is throttled to stay under the provider quota." |
| idempotency key | /ˌaɪ.dəmˈpoʊ.tən.si kiː/ | khoá chống làm trùng | "Callers send an idempotency key so retries don't send the OTP twice." |
| dead letter queue | /ded ˈlet̬.ɚ kjuː/ | hàng đợi tin hỏng | "After four attempts the task goes to the dead letter queue." |
| exponential backoff | /ˌek.spoʊˈnen.ʃəl ˈbæk.ɑːf/ | giãn cách tăng dần | "We retry with exponential backoff and full jitter." |
| throttle | /ˈθrɑː.t̬əl/ | bóp tốc độ | "The provider throttled us with 429s, so the whole channel slowed down." |
| quiet hours | /ˈkwaɪ.ət aʊrz/ | giờ yên lặng | "Marketing messages during quiet hours are rescheduled, not dropped." |
| opt-out | /ˈɑːpt.aʊt/ | từ chối nhận | "Every marketing email has a one-click opt-out." |
| device token | /dɪˈvaɪs ˈtoʊ.kən/ | mã định danh thiết bị để push | "We delete a device token as soon as APNs returns 410." |
| failover provider | /ˈfeɪlˌoʊ.vɚ prəˈvaɪ.dɚ/ | nhà cung cấp dự phòng | "When the main SMS gateway fails, traffic shifts to the failover provider." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
