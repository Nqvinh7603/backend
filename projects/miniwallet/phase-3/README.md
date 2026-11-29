# Phase 3: `payment` (nạp tiền, IPN) và `notification` qua Kafka / `payment` (topups, IPN) and `notification` over Kafka

```bash
cd starter && ./mvnw verify   # Docker (PostgreSQL, Kafka) / Docker (PostgreSQL, Kafka)
```

Xong khi lệnh trên báo BUILD SUCCESS. / Done when it prints BUILD SUCCESS.

| Test nghiệm thu / Acceptance test | Bài tập / Labs |
| --- | --- |
| `PaymentAcceptanceTest` | microservices-ranh-gioi-service, message-broker-va-cach-chon, kafka-vi-sao-nhanh-va-ben |

Cần viết / To write: `TopupService.handleIpn`, `TopupEvents.topupSucceeded`, `NotificationListener`, cấu hình producer / producer config.

Ví thật cần thêm `POST /accounts/{id}/credits` nhận `Idempotency-Key` (dùng lại cách làm ở chặng 2); test dùng một ví giả. / The real wallet needs `POST /accounts/{id}/credits` with `Idempotency-Key` (reuse stage 2); the tests use a fake wallet.
