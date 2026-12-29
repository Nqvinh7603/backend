---
title: "Thiết kế hệ thống thông báo: push, SMS, email, hàng đợi theo kênh, chống gửi trùng và giới hạn tần suất"
description: "5 triệu push khuyến mãi và mã OTP đi chung một hàng, OTP tới trễ 4 phút. Cách tách hàng đợi, tránh gửi một tin hai lần, biết lỗi nào nên thử lại và giữ nhịp dưới quota của nhà cung cấp."
date: 2026-11-19
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [system-design, notification, message-queue, idempotency, rate-limiting]
---

:::summary
API chỉ nhận yêu cầu, ghi lại rồi đẩy vào hàng đợi, còn việc gửi thật do worker làm. Mỗi kênh và mỗi mức gấp có một hàng riêng để OTP không phải chờ khuyến mãi. Tin có thể được xử lý hai lần, nên cần khoá chống trùng ở API và một bước nhận việc có thời hạn ở worker.
:::

::::sheet
### Ước lượng số tin và quota nhà cung cấp
Tin giao dịch như OTP và đơn hàng cần tới nhanh, tin khuyến mãi có thể trễ. Quota của nhà cung cấp quyết định tốc độ gửi tối đa.

| Đại lượng | Ước lượng |
| --- | --- |
| Tin mỗi ngày | 16 triệu |
| Trung bình | ~185 tin/s |
| Đỉnh chiến dịch | ~2.800 tin/s |
| Log trạng thái | ~24 GB/ngày |

### Notification API nhận yêu cầu, worker gửi tin
API kiểm tra dữ liệu, chống trùng, đẩy tin vào hàng đợi rồi trả `202`. Worker của từng kênh mới gọi nhà cung cấp.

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

### Chống gửi trùng bằng idempotency key
Hàng đợi giao tin **at-least-once**, nên một tin có thể được xử lý hai lần. API chặn trùng bằng **idempotency key**, worker chặn bằng `UPDATE` có điều kiện.

```sql
UPDATE notification
SET status = 'SENDING'
WHERE id = ? AND status = 'PENDING';
-- 0 dòng: worker khác đang lo
```

### Retry với backoff và dead letter queue
Lỗi tạm thời thì retry với **backoff có jitter**, tức là chờ lâu dần và ngẫu nhiên. Lỗi vĩnh viễn hoặc hết lượt thì vào **dead letter queue**.

| Lỗi | Xử lý |
| --- | --- |
| Timeout, 5xx | Retry qua hàng đợi có hẹn giờ |
| `429` + `Retry-After` | Chờ đúng hạn, giảm tốc cả kênh |
| Token sai, email không tồn tại | Không retry |
| OTP đã hết hạn | Bỏ, không gửi |

### Rate limit theo nhà cung cấp và người dùng
Tốc độ gửi giữ ở khoảng 80% quota nhà cung cấp. Mỗi người dùng chỉ nhận vài tin khuyến mãi mỗi ngày và không nhận ban đêm.

- Tin giao dịch không chịu giới hạn khuyến mãi
- OTP có giới hạn riêng, vài lần mỗi 10 phút
- APNs `410`, FCM `UNREGISTERED` thì xoá token ngay
- Push có thể không tới, nên lưu bản in-app

### Ghi nhớ
- Mỗi kênh và mức ưu tiên có hàng đợi riêng.
- Nhà cung cấp chậm chỉ làm trễ kênh của họ.
- Circuit breaker mở thì chuyển nhà cung cấp SMS dự phòng.
- Ghi database và đẩy hàng đợi qua transactional outbox.
### Điểm phỏng vấn
- Sao không gọi thẳng SendGrid? → SendGrid chậm thì trang đặt hàng chậm theo.
- Làm sao để không gửi OTP hai lần? → Idempotency key ở API, `UPDATE` có điều kiện ở worker.
- Nhà cung cấp SMS chính chết? → Circuit breaker mở, chuyển sang nhà cung cấp dự phòng.
### Lỗi thường gặp
- Đánh dấu "đã gửi" trước khi gửi, worker chết là mất tin.
- Để OTP xếp hàng sau 5 triệu push khuyến mãi.
- Không xoá token hỏng, chiến dịch nào cũng gửi vào đó.
::::

Tám giờ tối, marketing bấm gửi 5 triệu push khuyến mãi. Cùng phút đó có người đứng ở màn hình đăng nhập chờ mã OTP. Hai loại tin đi chung một topic 12 partition, nên mã OTP xếp sau hàng triệu lời mời giảm giá, tới nơi sau 4 phút, lúc đã hết hạn.

Server hôm đó không quá tải. Cả ngày hệ thống gửi 16 triệu tin, chia ra chỉ khoảng 185 tin mỗi giây. Nguyên nhân là tin gấp phải xếp hàng sau tin không gấp.

## Tách hàng đợi theo kênh gửi và mức ưu tiên

Tách theo hai chiều: kênh gửi (push, SMS, email) và mức gấp (OTP, giao dịch, khuyến mãi). `otp-sms` có worker riêng luôn chạy sẵn, `marketing-push` chậm tới đâu cũng không ảnh hưởng tới nó. Tách theo kênh còn có một cái lợi nữa: nhà cung cấp email chậm thì chỉ email trễ.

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

Service đặt hàng gọi vào API thông báo rồi nhận `202` ngay. API kiểm dữ liệu, xem người dùng có tắt loại tin này không, dựng nội dung, ghi một dòng trạng thái `PENDING` rồi đẩy vào hàng. Đừng gọi thẳng SendGrid trong lúc xử lý đơn, vì hôm SendGrid mất 10 giây để trả lời thì trang đặt hàng của bạn cũng mất 10 giây. Ghi database và đẩy hàng đợi là hai hệ thống khác nhau, tin nào không được phép mất thì nối hai bước bằng [outbox](https://steelreed.com/interview/messaging-kafka/kafka-dual-write-outbox/).

## Chống gửi trùng thông báo ở API và ở worker

Hàng đợi có thể giao một việc hai lần, service gọi tới cũng có thể thử lại. Với email thì hơi phiền, với SMS thì mất tiền thật, và khách nhận hai mã OTP khác nhau sẽ không biết nhập mã nào.

Ở API, bên gọi gửi kèm một khoá như `order-98765-confirmed`. Cột đó có ràng buộc `UNIQUE`, gặp lại khoá cũ thì trả kết quả cũ.

Ở worker, trước khi gửi phải nhận việc bằng một câu `UPDATE` đổi `PENDING` thành `SENDING`. Sửa được 0 dòng nghĩa là worker khác đang làm. Trạng thái `SENDING` chỉ có hiệu lực vài phút, quá hạn mà chưa xong thì người khác được nhận lại, phòng khi worker chết giữa chừng.

Vẫn còn một trường hợp gửi trùng: gửi xong rồi worker chết trước khi kịp ghi `SENT`. Chỉ sửa ở phía mình thì không loại bỏ hẳn được trường hợp này. Với push, gửi kèm một mã cố định để máy người dùng thay thông báo cũ bằng thông báo mới: iOS dùng `apns-collapse-id`, Android dùng `tag`. Nhiều người dùng `collapse_key` của FCM cho việc này, nhưng nó chỉ gộp những tin chưa giao tới máy. Với SMS thì hỏi nhà cung cấp xem họ có nhận khoá chống trùng không.

## Phân loại lỗi để retry hoặc đưa vào dead letter queue

```java
SendResult handle(Notification n) {                              // n.attempt() bắt đầu từ 1, đi theo message
    if (repo.claim(n.id()) == 0) return DUPLICATE;               // PENDING -> SENDING, giữ việc 5 phút
    if (n.attempt() == 1 && n.isMarketing() && userCap.incrementToday(n.userId()) > 2) return CAPPED;
    providerLimiter.acquire(n.channel());                        // giới hạn chung cho cả cụm
    ProviderResponse r = provider.send(n);
    if (r.ok()) { repo.markSent(n.id(), r.providerMessageId()); return SENT; }
    if (!r.retryable() || n.attempt() == 4) {                    // lỗi vĩnh viễn hoặc hết lượt
        if (r.tokenGone()) devices.delete(n.token());            // APNs 410, FCM UNREGISTERED
        return deadLetter(n, r);
    }
    long cap = Math.min(30_000, 500L << n.attempt());
    scheduleRetry(n, ThreadLocalRandom.current().nextLong(cap)); // về PENDING, attempt + 1, qua hàng có hẹn giờ
    return RETRY_SCHEDULED;
}
```

Timeout, lỗi 5xx và 429 là tạm thời, chờ một chút rồi thử lại. Khoảng chờ tăng dần và có phần ngẫu nhiên, để cả trăm worker không cùng quay lại một lúc. Số điện thoại sai hay app đã gỡ thì thử mấy lần cũng vậy, đưa sang dead letter và xoá token luôn. OTP quá hạn thì bỏ, gửi muộn chỉ làm khách bối rối.

Việc thử lại phải đi qua một hàng có hẹn giờ. SQS có sẵn tính năng này, RabbitMQ làm được bằng TTL kèm dead letter exchange, còn Kafka thì phải tự dựng thêm topic, đây là một điểm nên cân nhắc khi [chọn giữa Kafka và RabbitMQ](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/).

## Rate limit theo quota nhà cung cấp và theo người dùng

Lúc chiến dịch lên đỉnh, hệ thống cần khoảng 2.800 tin mỗi giây. Thêm worker thì dễ, nhưng nhà cung cấp có mức trần của họ, vượt là nhận 429 hàng loạt. Đặt một bộ giới hạn chung cho cả cụm ở khoảng 80% quota, mỗi worker tự giới hạn riêng thì cộng lại vẫn vượt. Nhận `429` kèm `Retry-After` thì giảm tốc cả kênh.

Giới hạn thứ hai tính theo từng người dùng, để khách không thấy phiền: hai tin khuyến mãi mỗi ngày, ban đêm không gửi. OTP và cảnh báo bảo mật không chịu giới hạn này, chỉ cần chặn chuyện xin OTP liên tục. Push cũng không chắc tới nơi, nên tin về đơn hàng và thanh toán hãy lưu thêm một bản trong app.

## Bài tập

### Bài 1: Tìm lỗi trong worker chống trùng bằng SETNX

AI viết worker như sau: `SETNX sent:{key}` trong Redis, thành công thì gọi nhà cung cấp, gặp bất kỳ lỗi nào thì `Thread.sleep(2^n giây)` rồi thử lại tối đa 5 lần. Tìm ba vấn đề.

::::deep[Lời giải Bài 1]
Nó đánh dấu "đã gửi" trước khi gửi. Worker chết ngay sau `SETNX` thì tin đó không bao giờ được gửi. Dùng trạng thái `SENDING` có thời hạn, quá hạn thì worker khác nhận lại.

`Thread.sleep` giữ cả thread, mọi tin phía sau trong partition phải đứng chờ. Đẩy tin sang hàng có hẹn giờ.

Lỗi nào cũng thử lại thì số điện thoại sai cũng bị gửi 5 lần, SMS tốn tiền thật. Chỉ thử lại với timeout, 5xx, 429, và thêm phần ngẫu nhiên vào thời gian chờ.
::::

### Bài 2: Tách topic để chiến dịch push không làm trễ OTP

Một topic `notifications`, 12 partition, 12 worker, như ở đầu bài. Sửa sao để chiến dịch 5 triệu push không làm trễ OTP nữa?

::::deep[Lời giải Bài 2]
Chia thành `otp-sms`, `otp-push`, `transactional-email`, `marketing-push`, mỗi cái một nhóm worker, worker của OTP luôn chạy sẵn.

Chiến dịch đẩy vào hàng từ từ, khoảng 2.000 tin mỗi giây, thấp hơn quota. `otp-push` và `marketing-push` dùng chung quota của APNs và FCM, nên phải chừa sẵn một phần cho OTP. Quên bước này thì dù đã tách hàng, OTP vẫn bị chậm ở bước gọi APNs và FCM.
::::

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
