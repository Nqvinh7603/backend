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

Khi nhận SIGTERM, với `server.shutdown=graceful` (mặc định từ Boot 3.4), web server ngừng nhận request mới và chờ request đang chạy xong trong khoảng `spring.lifecycle.timeout-per-shutdown-phase` (mặc định 30s), rồi mới đóng context, pool DB, consumer. Nhưng chỉ thế chưa đủ: load balancer/kube-proxy cần vài giây để biết pod đang dừng, nên phải có độ trễ trước khi ngừng nhận (preStop sleep), readiness chuyển sang không sẵn sàng, và `terminationGracePeriodSeconds` lớn hơn tổng thời gian chờ.

## Giải thích sâu

Trình tự trên Kubernetes khi pod bị xoá, hai việc diễn ra **song song**: endpoint bị gỡ khỏi Service (lan tới mọi node mất vài giây) và container nhận SIGTERM. Nếu app đóng cổng ngay, request vẫn được route tới trong vài giây đó sẽ bị lỗi connection refused.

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

Ngân sách thời gian: 10s preStop + 25s graceful + vài giây đóng tài nguyên phải nhỏ hơn 45s, nếu không Kubernetes gửi SIGKILL.

Những thứ ngoài HTTP cũng cần dừng gọn:

- **Kafka consumer:** dừng poll, commit offset của bản ghi đã xử lý; xử lý idempotent để chịu được chạy lại.
- **`@Scheduled`/`@Async`:** `spring.task.scheduling.shutdown.await-termination=true` và tương tự cho execution, kèm thời gian chờ.
- **Job dài:** chia nhỏ, có checkpoint, vì không thể chờ vô hạn.
- **Kết nối giữ lâu** (WebSocket, SSE): client phải tự reconnect.

Kết hợp rolling update với `maxUnavailable: 0`, readiness probe đúng nghĩa, và app khởi động chỉ báo ready sau khi warm-up xong.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: Java nhận SIGTERM ra sao? JVM chạy shutdown hook, Spring đăng ký hook để đóng context; SIGKILL thì không có gì chạy.
- Ý ghi điểm: process phải là PID 1 hoặc dùng `exec` trong entrypoint script, nếu không SIGTERM không tới JVM.
- Đo thật: chạy load test trong lúc rolling deploy và kiểm tra tỉ lệ lỗi bằng 0.
- **Hiểu lầm thường gặp:** "bật `server.shutdown=graceful` là đủ zero-downtime". Thiếu preStop delay vẫn rớt request vì cập nhật endpoint diễn ra không đồng bộ.
