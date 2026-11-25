---
title: "Thiết kế hệ thống thông báo: push, SMS, email, hàng đợi theo kênh, chống gửi trùng và giới hạn tần suất"
description: "Case study system design cho hệ thống gửi 16 triệu thông báo mỗi ngày qua APNs, FCM, SMS và email: ước lượng, API nhận yêu cầu, hàng đợi riêng theo kênh và độ ưu tiên, worker, template và tuỳ chọn người dùng, idempotency key, retry có backoff và dead letter, rate limit theo nhà cung cấp và theo người dùng, quản lý device token, theo dõi trạng thái và chiến dịch gửi hàng loạt."
date: 2026-11-19
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [system-design, notification, message-queue, idempotency, rate-limiting]
---

Gần như hệ thống nào cũng phải gửi thông báo: OTP, xác nhận đơn, nhắc lịch, khuyến mãi. Thiết kế dưới đây là một dịch vụ thông báo dùng chung, đi theo [quy trình 4 bước phỏng vấn system design](/posts/phong-van-system-design-quy-trinh-va-yeu-cau); phần đào sâu tập trung vào chống trùng, retry và giới hạn tần suất.

:::summary
- Notification service chỉ kiểm tra, chống trùng, đọc tuỳ chọn, dựng nội dung rồi **đẩy vào hàng đợi**; worker mới gửi thật.
- **Hàng đợi riêng theo kênh và ưu tiên**: OTP không xếp sau 5 triệu email khuyến mãi.
- At-least-once + **idempotency key**; retry có backoff, jitter cho 5xx/429, không retry 4xx; quá số lần vào dead letter.
- Rate limit hai chiều: theo **nhà cung cấp** (quota của họ) và theo **người dùng** (N tin khuyến mãi/ngày, giờ yên lặng).
- Bẫy số 1: gọi thẳng nhà cung cấp trong request của service gọi tới; nhà cung cấp chậm là luồng đặt hàng chậm theo.

**Hình dung:** như bưu điện: quầy chỉ kiểm địa chỉ, dán tem, bỏ đúng túi (thư nhanh, bưu phẩm, quảng cáo); người đưa thư từng tuyến đi phát theo nhịp riêng.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  S[Service gọi tới / scheduler chiến dịch] --> API[Notification API]
  API --> C[(Cache: user, device, tuỳ chọn, template)]
  API --> Q1[[Queue OTP ưu tiên cao]]
  API --> Q2[[Queue push / SMS / email]]
  Q1 --> W[Worker theo kênh]
  Q2 --> W
  W --> P[APNs / FCM / SMS / Email provider]
  W --> L[(Notification log)]
  W -.->|hết lượt retry| D[[Dead letter]]
  P -.->|webhook trạng thái| L
```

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

## 1. Làm rõ yêu cầu

**Ý chính:** tin giao dịch (OTP, đơn hàng) cần nhanh và chắc; tin khuyến mãi chịu trễ nhưng phải tôn trọng tuỳ chọn người dùng.

| Câu hỏi | Chốt |
| --- | --- |
| Kênh | Push iOS (APNs), Android (FCM), SMS, email; in-app là mở rộng |
| Nguồn | Service nội bộ gọi API, chiến dịch đặt lịch cho một tập user |
| Độ trễ | OTP dưới vài giây; giao dịch dưới một phút; khuyến mãi trễ vài phút tới vài giờ khi tải cao |
| Đảm bảo | Không mất tin giao dịch; phải chống trùng OTP và tin trừ tiền |

::::deep[Phạm vi còn lại]
- Độ trễ chung là soft real-time. Trùng một lần hiếm khi chấp nhận được với OTP và tin trừ tiền.
- Tuỳ chọn người dùng: tắt từng loại tin theo kênh, giờ yên lặng, ngôn ngữ.
- Theo dõi: đã gửi, đã tới (nếu kênh báo lại), đã mở; thống kê theo chiến dịch.
::::

## 2. Ước lượng

**Ý chính:** trung bình nhỏ; thứ quyết định thiết kế là **đỉnh** chiến dịch và quota của nhà cung cấp.

| Đại lượng | Tính | Kết quả |
| --- | --- | --- |
| Tin mỗi ngày | 10 triệu push + 1 triệu SMS + 5 triệu email | 16 triệu |
| Trung bình | 16 triệu / 86.400 | ~185 tin/s |
| Đỉnh chiến dịch | 5 triệu push trong 30 phút | ~2.800 tin/s |
| Log trạng thái | 16 triệu × ~500 byte × 3 trạng thái | ~24 GB/ngày, ~8,7 TB/năm |
| Chi phí SMS | 1 triệu × ~400–800 đồng | 400–800 triệu đồng/ngày |

SMS đắt hơn push hàng trăm lần: ưu tiên push/email khi được phép, và chống trùng SMS bằng mọi giá.

::::deep[Quota nhà cung cấp]
- Lưu lượng trung bình chỉ vài trăm tin mỗi giây.
- Tài khoản SMS có thể chỉ cho vài trăm tin mỗi giây, gói email có giới hạn mỗi giây và mỗi ngày; worker phải chạy dưới mức đó, vì đó mới là giới hạn thật. Xem [cách ước lượng nhanh](/posts/uoc-luong-back-of-the-envelope).
::::

## 3. Thiết kế tổng thể

**Ý chính:** tách nhận yêu cầu khỏi gửi bằng hàng đợi: API trả `202 Accepted` khi tin đã vào queue, worker từng kênh gửi, cập nhật trạng thái, retry.

### 3.1. Thiết kế đơn giản và vì sao nó không đủ

Server gọi thẳng SendGrid hay APNs rồi mới trả lời: **một điểm chết**, **chậm lây lan** (SendGrid trả lời 3 giây thì service gọi tới chờ 3 giây), **không chịu được đỉnh** (chiến dịch 5 triệu tin làm OTP kẹt chung), **khó scale riêng**.

### 3.2. Các thành phần

| Thành phần | Việc |
| --- | --- |
| Notification API | Kiểm tra, chống trùng, đọc tuỳ chọn, dựng nội dung, đẩy queue, trả `202` |
| Cache (Redis) | User, device token, tuỳ chọn, template |
| Database | Như trên + log (Cassandra/DynamoDB hoặc PostgreSQL partition theo ngày) |
| Hàng đợi | Một topic/queue mỗi kênh × ưu tiên (Kafka, SQS, RabbitMQ) |
| Worker | Gọi nhà cung cấp, retry, ghi trạng thái |
| Nhà cung cấp | APNs, FCM, SMS gateway, SendGrid/SES |
| Webhook trạng thái | delivered, bounced, opened |

:::tradeoff[Kafka hay hàng đợi có delay sẵn (SQS, RabbitMQ) cho notification]{level=senior}
| | Kafka | SQS/RabbitMQ |
| --- | --- | --- |
| Mạnh | Throughput lớn, đọc lại được, nhiều consumer group | Ack từng message, visibility timeout, delay queue, DLQ sẵn |
| Yếu | Tự làm topic retry theo tầng (`retry-1m`, `retry-10m`) và DLQ; message chậm chặn partition | Không đọc lại lịch sử, throughput mỗi queue thấp hơn |

Thường gặp: Kafka nhận sự kiện nghiệp vụ, notification service chuyển thành tác vụ trên queue có retry. Xem [chọn message broker](/posts/message-broker-va-cach-chon).
:::

### 3.3. Luồng gửi

| Bước | Việc |
| --- | --- |
| 1 | `POST /v1/notifications` với `Idempotency-Key`, `userId`, `type=ORDER_CONFIRMED` |
| 2 | API kiểm key, tuỳ chọn, chọn kênh, lấy token, dựng nội dung |
| 3 | Ghi `PENDING`, đẩy queue, trả `202` kèm `notificationId` |
| 4 | Worker kiểm rate limit, gửi, cập nhật `SENT` hoặc lên lịch retry |
| 5 | Webhook báo `DELIVERED`/`BOUNCED`; app báo `OPENED` |

Ghi log và đẩy queue là hai hệ thống: dùng [transactional outbox](/posts/distributed-transaction-saga-2pc-outbox) nếu không được mất tin khi API chết giữa hai bước.

::::deep[Chi tiết thiết kế tổng thể]
- Thiết kế đơn giản: server nhận request, dựng nội dung, gọi nhà cung cấp. Server chết là mọi service không gửi được tin. Thread bị giữ khi nhà cung cấp chậm, luồng đặt hàng chậm theo ([timeout, retry, circuit breaker](/posts/timeout-retry-va-circuit-breaker)). Dựng HTML email tốn CPU, gọi APNs tốn connection; gộp chung thì không tách ra scale được.
- API xác thực service gọi, kiểm tra input; stateless, scale ngang.
- Worker scale riêng theo kênh, chạy dưới quota nhà cung cấp. Nhà cung cấp bọc sau một interface để thay được. Webhook đánh dấu email bounce cứng. Cache đọc rất nhiều, ghi ít. Log ghi rất nhiều. Hàng đợi riêng cô lập lỗi giữa các kênh. Webhook cập nhật log.
- Kafka giữ lại để đọc lại hay phân tích; nhiều consumer group kiểu worker gửi và thống kê. Kafka không có delay hay retry theo từng message; message chậm chặn cả partition nếu xử lý tuần tự.
- SQS/RabbitMQ rất hợp "gửi, lỗi thì thử lại sau 1 phút". Cách khác: toàn bộ trên Kafka với topic retry.
- Bước 1 do service đơn hàng gọi, kèm dữ liệu cho template. Bước 2 đọc cả giờ yên lặng, dựng nội dung theo ngôn ngữ và kiểm user có tắt loại tin này không.
::::

## 4. Đào sâu

**Ý chính:** phần khó ở năm chỗ: chống trùng, retry, giới hạn tần suất, device token, lưu trạng thái.

### 4.1. Chống gửi trùng

At-least-once chắc chắn có trùng; chặn ở API (một yêu cầu gửi hai lần) và worker (một tác vụ giao hai lần).

- **API**: lưu `Idempotency-Key` (ví dụ `order-98765-confirmed`) kèm `notificationId` trong Redis hoặc bảng `UNIQUE`; gặp lại trả kết quả cũ ([Idempotency phần 1](/posts/idempotency-trong-he-thong-phan-tan)).
- **Worker**: `PENDING → SENDING` có điều kiện (`UPDATE … WHERE status = 'PENDING'`); 0 dòng là worker khác đã lo.
- **Khe còn lại**: gửi xong rồi chết trước khi ghi `SENT` thì retry gửi lại; truyền id của mình cho nhà cung cấp chống trùng.

:::pitfall[Đánh dấu "đã gửi" trước khi gửi]{level=senior}
Ghi key rồi mới gọi nhà cung cấp: worker chết giữa chừng là tin **không bao giờ được gửi** (at-most-once trá hình). Dùng `SENDING` có lease vài phút, quá hạn thì worker khác nhận lại.
:::

### 4.2. Retry, backoff và dead letter

Retry lỗi tạm thời (timeout, 5xx, 429), không retry lỗi vĩnh viễn (token sai, số sai, email không tồn tại); quá số lần vào dead letter.

| Tình huống | Làm gì |
| --- | --- |
| Chờ retry | Không ngủ trong worker: dùng queue có delay |
| `429` + `Retry-After` | Tôn trọng, giảm tốc cả kênh |
| OTP hết hạn | Đặt TTL cho tác vụ, quá hạn thì bỏ |
| Nhà cung cấp chết hẳn | [circuit breaker](/posts/timeout-retry-va-circuit-breaker) mở, chuyển nhà dự phòng |

### 4.3. Rate limit và tuỳ chọn người dùng

| Giới hạn | Áp ở | Cách làm |
| --- | --- | --- |
| Theo nhà cung cấp | Worker | Token bucket chung cả cụm, ~80% quota ([rate limiter trên Redis](/posts/rate-limiting-thuat-toan-va-redis)) |
| Theo người dùng | Lúc nhận yêu cầu | `INCR notif:mkt:{user}:{yyyyMMdd}` + `EXPIRE`; giờ yên lặng dời tin |
| Spam OTP | Lúc nhận yêu cầu | Vài lần trong 10 phút cho một số điện thoại |

::::deep[Thêm về retry và tuỳ chọn]
- Giãn cách tăng dần có jitter; dead letter là để người xem.
- Queue có delay: SQS delay, RabbitMQ TTL + dead-letter exchange, Kafka topic retry theo tầng.
- `429` là tín hiệu quá quota, không phải lỗi riêng một tin. OTP có hạn vài phút: retry sau khi hết hạn là vô nghĩa.
- SMS hay có hai nhà mạng/aggregator để dự phòng.
- Token bucket đặt dưới quota thật (ví dụ 80%). Theo người dùng: tối đa N tin khuyến mãi mỗi ngày.
- Giới hạn nhà cung cấp là kỹ thuật; giới hạn người dùng là trải nghiệm. Giờ yên lặng theo múi giờ user: tin khuyến mãi lúc 2 giờ sáng được dời tới 8 giờ.
- Tin giao dịch (OTP, cảnh báo bảo mật) không bị giới hạn khuyến mãi và không bị tắt bởi tuỳ chọn marketing.
- Tuỳ chọn là dữ liệu pháp lý (đồng ý nhận quảng cáo): lưu lịch sử thay đổi, email phải có link huỷ đăng ký.
::::

### 4.4. Device token và độ tin cậy của push

Push qua hạ tầng Apple/Google không đảm bảo tới hay đúng giờ: giữ token sạch, đừng coi "đã gửi lên APNs" là "người dùng đã thấy".

APNs `410 Unregistered`, FCM `UNREGISTERED`/`NOT_FOUND`: xoá token ngay. Payload ~4 KB nên chỉ gửi tiêu đề, nội dung ngắn, id.

::::deep[Kết nối tới APNs và FCM, và chiến dịch gửi hàng loạt]
**APNs**: HTTP/2 tới `api.push.apple.com:443`, xác thực bằng JWT ký bằng khoá `.p8` (token-based) hoặc chứng chỉ. Một connection HTTP/2 chạy nhiều stream song song, nên giữ vài connection lâu dài thay vì mở mới mỗi tin. Header quan trọng: `apns-push-type`, `apns-priority` (10 gửi ngay, 5 cho tin không gấp), `apns-expiration`, `apns-collapse-id`.

**FCM**: HTTP v1 API (`POST /v1/projects/{id}/messages:send`) với OAuth2 access token của service account. API gửi hàng loạt kiểu cũ đã bị Google ngừng; gửi số lượng lớn bằng nhiều request song song, hoặc dùng topic của FCM cho tin phát chung không cá nhân hoá.

**Chiến dịch 5 triệu người dùng**:
1. Scheduler tạo chiến dịch, truy vấn tập người dùng theo segment, ghi danh sách theo lô (10.000 user mỗi lô) vào bảng hoặc object storage.
2. Một job chia lô thành tác vụ, đẩy vào queue khuyến mãi (ưu tiên thấp) với tốc độ có kiểm soát, không bắn 5 triệu message trong một giây.
3. Worker kiểm tra tuỳ chọn và giới hạn tần suất của từng user ngay lúc gửi (user có thể vừa tắt nhận tin).
4. Tiến độ, số đã gửi, số lỗi theo chiến dịch; có nút dừng khẩn cấp (nội dung sai là phải dừng được trong vài giây).

Cách chia một việc lớn cho nhiều worker cũng là chủ đề của bài [lập lịch job phân tán](/posts/lap-lich-job-phan-tan-quartz-cluster).
::::

### 4.5. Lưu trạng thái và theo dõi

Log ghi rất nhiều, đọc theo `userId` hoặc `notificationId` trong khoảng gần đây.

- Bảng `notification(id, user_id, type, channel, status, provider_message_id, created_at, updated_at)`: Cassandra/DynamoDB partition `user_id`, hoặc PostgreSQL partition theo tháng.
- Cảnh báo khi lag queue OTP vượt vài giây.

::::deep[Thêm về khe chống trùng, token và log]
- Nhà cung cấp chống trùng: APNs có `apns-collapse-id`, FCM có collapse key gộp tin cùng loại, nhiều SMS gateway nhận id của client.
- Bảng `device(user_id, platform, token, app_version, last_seen_at)`: một user nhiều thiết bị; app gửi token mới mỗi lần khởi động. Token đổi khi cài lại app hoặc khôi phục máy. Không xoá token chết thì mỗi chiến dịch lại tốn công gửi vào đó.
- App tự gọi API lấy chi tiết sau push; in-app inbox giúp user vẫn thấy khi push thất lạc (đơn hàng, giao dịch).
- Cassandra/DynamoDB dùng sort key thời gian; PostgreSQL index `(user_id, created_at)`, xoá partition cũ thay vì `DELETE`.
- Metric mỗi kênh: tin vào queue mỗi giây, lag của queue, tỉ lệ lỗi theo mã, độ trễ từ lúc nhận tới lúc gửi (p50, p99).
- Thống kê mở/nhấp cho chiến dịch đi sang kho phân tích, không truy vấn trên bảng log nóng.
::::

## Bài tập

### Bài 1: Worker chống trùng, giới hạn tần suất và retry

Viết `NotificationWorker.handle(notification, provider)` trả về `SENT`, `DUPLICATE`, `CAPPED` hoặc `DEAD_LETTER`:

- Bỏ qua idempotency key đã thấy.
- Tin `MARKETING` tối đa 2 lần mỗi user.
- Retry tối đa 4 lần với lỗi `429`/`5xx`, theo exponential backoff có full jitter (tối đa 30 giây).
- Lỗi 4xx khác (như `410`) không retry.

Thử với nhà cung cấp luôn OK, lỗi 2 lần rồi OK, luôn `503`, và trả `410`.

::::deep[Lời giải Bài 1]
```java
import java.util.*;

public class NotificationWorker {
    record Notification(String idempotencyKey, String userId, String channel, String type) {}

    enum Result { SENT, DUPLICATE, CAPPED, RETRY_LATER, DEAD_LETTER }

    static final int MAX_ATTEMPTS = 4;
    static final int MARKETING_CAP_PER_DAY = 2;

    private final Set<String> seenKeys = new HashSet<>();              // thực tế: Redis SET NX với TTL
    private final Map<String, Integer> marketingToday = new HashMap<>(); // thực tế: INCR + EXPIRE theo ngày
    private final Random random = new Random(42);

    /** Gọi provider giả: trả mã HTTP. */
    interface Provider { int send(Notification n, int attempt); }

    Result handle(Notification n, Provider provider, List<Long> backoffsOut) {
        if (!seenKeys.add(n.idempotencyKey())) return Result.DUPLICATE;
        if (n.type().equals("MARKETING")) {
            int count = marketingToday.merge(n.userId(), 1, Integer::sum);
            if (count > MARKETING_CAP_PER_DAY) return Result.CAPPED;
        }
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            int status = provider.send(n, attempt);
            if (status / 100 == 2) return Result.SENT;
            boolean retryable = status == 429 || status >= 500;
            if (!retryable) return Result.DEAD_LETTER;                // 400/410: token sai, không retry
            if (attempt < MAX_ATTEMPTS) backoffsOut.add(backoffMillis(attempt));
        }
        seenKeys.remove(n.idempotencyKey());                          // cho phép gửi lại thủ công từ DLQ
        return Result.DEAD_LETTER;
    }

    /** Exponential backoff có "full jitter": ngẫu nhiên trong [0, base * 2^(attempt-1)], tối đa 30s. */
    long backoffMillis(int attempt) {
        long cap = Math.min(30_000, 500L << (attempt - 1));
        return (long) (random.nextDouble() * cap);
    }

    public static void main(String[] args) {
        NotificationWorker w = new NotificationWorker();
        Provider ok = (n, a) -> 200;
        Provider flaky = (n, a) -> a < 3 ? 503 : 200;                   // lỗi 2 lần rồi thành công
        Provider down = (n, a) -> 503;
        Provider badToken = (n, a) -> 410;

        List<Long> b = new ArrayList<>();
        System.out.println("otp-1        " + w.handle(new Notification("otp-1", "u1", "SMS", "OTP"), ok, b));
        System.out.println("otp-1 lặp    " + w.handle(new Notification("otp-1", "u1", "SMS", "OTP"), ok, b));
        for (int i = 1; i <= 3; i++)
            System.out.println("mkt-" + i + "        " + w.handle(new Notification("mkt-" + i, "u1", "PUSH", "MARKETING"), ok, b));
        b.clear();
        System.out.println("order-7      " + w.handle(new Notification("order-7", "u2", "EMAIL", "ORDER"), flaky, b) + " backoff=" + b);
        b.clear();
        System.out.println("order-8      " + w.handle(new Notification("order-8", "u2", "EMAIL", "ORDER"), down, b) + " backoff=" + b);
        System.out.println("push-9       " + w.handle(new Notification("push-9", "u3", "PUSH", "ORDER"), badToken, new ArrayList<>()));
    }
}
```

Chạy `java NotificationWorker.java` (JDK 21, seed cố định nên số backoff lặp lại được):

```
otp-1        SENT
otp-1 lặp    DUPLICATE
mkt-1        SENT
mkt-2        SENT
mkt-3        CAPPED
order-7      SENT backoff=[363, 683]
order-8      DEAD_LETTER backoff=[154, 277, 1331]
push-9       DEAD_LETTER
```

Hai chỗ bản này đơn giản hoá so với production, đúng là những gì người phỏng vấn sẽ hỏi tiếp:
- Ghi key vào tập "đã thấy" **trước** khi gửi: worker chết giữa chừng là tin mất (xem pitfall ở 4.1). Bản thật dùng trạng thái `SENDING` có lease.
- Retry ngay trong vòng lặp: bản thật không giữ worker chờ, mà đẩy lại vào hàng đợi với delay bằng giá trị backoff. Với `410`, ngoài dead letter còn phải xoá device token.
::::

### Bài 2: Tách hàng đợi

Đội marketing chạy chiến dịch 5 triệu push lúc 20 giờ, cùng lúc người dùng đăng nhập nhận OTP qua SMS và push. Trong thiết kế "một topic `notifications` chung, 12 partition, 12 worker", chuyện gì xảy ra với OTP, và bạn sửa thiết kế thế nào?

::::deep[Lời giải Bài 2]
- Với một topic chung, OTP xếp sau hàng triệu tin khuyến mãi trên cùng partition; worker đọc tuần tự nên OTP trễ hàng phút và hết hạn. Nếu nhà cung cấp push bị throttle (429), worker chậm lại và kéo cả SMS theo.
- Sửa: tách theo **kênh × độ ưu tiên**: `otp-sms`, `otp-push`, `transactional-email`, `marketing-push`... mỗi topic một nhóm worker riêng. OTP có worker luôn chạy sẵn, không chia với khuyến mãi.
- Chiến dịch đẩy vào queue với tốc độ có kiểm soát (ví dụ 2.000 tin/s), dưới quota của nhà cung cấp; rate limiter của kênh push dành sẵn một phần quota cho tin giao dịch.
- Cảnh báo riêng cho lag của topic OTP (vài giây), khác ngưỡng của topic khuyến mãi (vài chục phút vẫn chấp nhận được).
::::

## Ghi nhớ

- [ ] Notification API chỉ đẩy vào queue, không gọi thẳng nhà cung cấp.
- [ ] Mỗi kênh và mỗi mức ưu tiên có hàng đợi riêng.
- [ ] Hai chỗ chống trùng (API, worker) và khe hở khi worker chết sau khi gửi.
- [ ] Lỗi nào retry, lỗi nào không, và vì sao cần dead letter.
- [ ] Rate limit theo nhà cung cấp khác giới hạn tần suất theo người dùng.
- [ ] Đặt `SENDING` có lease, không đánh dấu "đã gửi" trước khi gửi.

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
