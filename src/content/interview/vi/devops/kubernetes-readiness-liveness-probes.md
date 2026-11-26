---
title: "Readiness, liveness và startup probe khác nhau thế nào? Cấu hình cho Spring Boot ra sao?"
level: junior
access: pro
order: 80
tags: [kubernetes, probes, actuator]
posts: [chien-luoc-deploy-rolling-blue-green-canary, kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, zero-downtime-rolling-update-graceful-shutdown, jvm-container-crashloop-oomkilled-debug]
---

## Trả lời ngắn

Readiness fail thì pod bị gỡ khỏi endpoint của Service nhưng vẫn chạy; liveness fail thì kubelet restart container. Startup probe chặn hai probe kia cho tới khi ứng dụng khởi động xong, tránh việc JVM khởi động chậm bị liveness giết. Spring Boot cung cấp sẵn `/actuator/health/readiness` và `/actuator/health/liveness`.

## Giải thích sâu

### Mỗi probe trả lời câu hỏi gì

- **Readiness:** "có nên gửi request cho tôi không?" — false khi đang khởi động, warm-up, đang tắt, hoặc tạm quá tải.
- **Liveness:** "tôi có bị kẹt không thể tự hồi phục không?" — deadlock, event loop chết. Chỉ kiểm tra trạng thái nội bộ.
- **Startup:** "tôi đã khởi động xong chưa?" — cho phép đợi lâu (ví dụ 30 lần × 5 giây) mà không phải nới lỏng liveness.

```yaml
startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 5
  failureThreshold: 30
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  periodSeconds: 5
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
```

### Lỗi kinh điển

Đưa kiểm tra DB vào liveness: DB chậm một lúc là toàn bộ pod bị restart cùng lúc, biến sự cố nhỏ thành sập dây chuyền và thêm tải khi JVM khởi động lại. Phụ thuộc bên ngoài, nếu có, chỉ nên ảnh hưởng readiness, và cả readiness cũng cần cân nhắc vì DB chết thì mọi pod cùng not-ready.

## Mẹo trả lời / Câu hỏi nối tiếp

- Spring Boot tự bật nhóm probe khi phát hiện chạy trên Kubernetes; khi tắt, readiness chuyển `REFUSING_TRAFFIC` trước.
- Hỏi tiếp: "GC pause dài có làm pod bị restart không?" — có, nếu timeout và `failureThreshold` liveness quá gắt.
- Đặt probe ở management port riêng để không bị chặn bởi thread pool của API đang quá tải.
- **Hiểu lầm thường gặp:** readiness và liveness dùng chung một endpoint kiểm tra mọi thứ; hai probe có mục đích và hậu quả khác nhau.
