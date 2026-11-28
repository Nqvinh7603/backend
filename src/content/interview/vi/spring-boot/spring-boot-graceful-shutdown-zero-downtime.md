---
title: "Graceful shutdown trong Spring Boot hoạt động thế nào và cần gì để deploy không rớt request?"
level: senior
access: pro
order: 210
tags: [graceful-shutdown, deployment, kubernetes]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [kubernetes-liveness-readiness-spring-boot, spring-bean-lifecycle-beanpostprocessor]
---

## Trả lời ngắn

Nhận SIGTERM, với **`server.shutdown=graceful`** (mặc định từ Boot 3.4) web server **ngừng nhận request mới** và **chờ request đang chạy** xong trong `spring.lifecycle.timeout-per-shutdown-phase` (mặc định 30s), rồi mới đóng pool DB, consumer. Chưa đủ: load balancer cần vài giây mới biết pod đang dừng, nên phải thêm **preStop sleep** và `terminationGracePeriodSeconds` đủ lớn.

## 1. Vì sao graceful thôi vẫn rớt request?

Khi pod bị xoá, hai việc chạy **song song**:

- Endpoint bị gỡ khỏi Service, lan tới mọi node mất vài giây.
- Container nhận SIGTERM.

App đóng cổng ngay thì request vẫn được route tới trong vài giây đó sẽ gặp **connection refused**.

## 2. Cấu hình thế nào?

```yaml
# Kubernetes
terminationGracePeriodSeconds: 45
lifecycle:
  preStop:
    exec: { command: ["sh", "-c", "sleep 10"] }
```

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

**Ngân sách**: 10s preStop + 25s graceful + vài giây đóng tài nguyên phải **nhỏ hơn 45s**, nếu không Kubernetes gửi SIGKILL.

## 3. Ngoài HTTP còn gì phải dừng gọn?

- **Kafka consumer**: ngừng poll, commit offset bản ghi đã xử lý; xử lý idempotent để chịu được chạy lại.
- **`@Scheduled`/`@Async`**: `spring.task.scheduling.shutdown.await-termination=true` (và tương tự cho execution), kèm thời gian chờ.
- **Job dài**: chia nhỏ, có checkpoint; không thể chờ vô hạn.
- **WebSocket, SSE**: client phải tự reconnect.

## 4. Deploy cần gì thêm?

- Rolling update với **`maxUnavailable: 0`**.
- **Readiness** đúng nghĩa: chỉ báo ready sau khi warm-up xong.
- **Đo thật**: chạy load test trong lúc rolling deploy, tỉ lệ lỗi phải bằng 0.

## Tóm tắt

- Graceful: ngừng nhận mới, chờ request đang chạy, rồi đóng tài nguyên.
- Gỡ endpoint và SIGTERM chạy song song: cần preStop sleep.
- preStop + graceful timeout < `terminationGracePeriodSeconds`.
- Consumer, scheduler, job dài cũng phải dừng gọn.

## Câu hỏi nối tiếp

- **JVM nhận SIGTERM thế nào?** Chạy shutdown hook; Spring đăng ký hook để đóng context. SIGKILL thì không gì chạy.
- **SIGTERM không tới JVM?** Java phải là PID 1, hoặc entrypoint script dùng `exec java ...`.
- **Có cách thay `sh -c sleep`?** Hành động `preStop.sleep` dựng sẵn của Kubernetes (beta, bật mặc định từ 1.30; GA từ 1.34), không cần shell trong image.
- **Bẫy:** "Bật `server.shutdown=graceful` là đủ zero-downtime." Thiếu preStop delay vẫn rớt request vì cập nhật endpoint không đồng bộ.
