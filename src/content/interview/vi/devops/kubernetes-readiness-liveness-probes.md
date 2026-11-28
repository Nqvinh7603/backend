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

**Readiness** fail thì pod bị **gỡ khỏi endpoint** của Service nhưng vẫn chạy; **liveness** fail thì kubelet **restart container**. **Startup probe** chặn hai probe kia cho tới khi ứng dụng khởi động xong, tránh JVM khởi động chậm bị liveness giết. Spring Boot có sẵn `/actuator/health/readiness` và `/actuator/health/liveness`.

## 1. Mỗi probe trả lời câu hỏi gì?

| Probe | Câu hỏi | Fail thì |
|---|---|---|
| Readiness | "Có nên gửi request cho tôi không?" (đang khởi động, warm-up, đang tắt, tạm quá tải) | Gỡ khỏi endpoint |
| Liveness | "Tôi có bị kẹt không tự hồi phục được không?" (deadlock, event loop chết) | Restart container |
| Startup | "Tôi khởi động xong chưa?" | Chưa xong thì chưa chạy hai probe kia |

Liveness **chỉ kiểm trạng thái nội bộ**.

## 2. Cấu hình mẫu

```yaml
startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 5
  failureThreshold: 30        # chờ tối đa 150 giây
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  periodSeconds: 5
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
```

## 3. Lỗi kinh điển là gì?

- **Đưa kiểm tra DB vào liveness**: DB chậm một lúc là **toàn bộ pod restart cùng lúc**, sự cố nhỏ thành sập dây chuyền và thêm tải khi JVM khởi động lại.
- Phụ thuộc bên ngoài, nếu có, chỉ nên ảnh hưởng **readiness**; và cả readiness cũng cần cân nhắc, vì DB chết thì **mọi pod cùng not-ready**.

## 4. Spring Boot hỗ trợ gì?

- Tự bật nhóm probe khi phát hiện chạy trên Kubernetes.
- Khi tắt, readiness chuyển **`REFUSING_TRAFFIC`** trước để pod rời endpoint.

## Tóm tắt

- Readiness: có nhận traffic không; liveness: có cần restart không.
- Startup probe cho JVM khởi động chậm.
- Liveness không kiểm dependency bên ngoài.
- Spring Boot có sẵn hai endpoint và chuyển readiness khi tắt.

## Câu hỏi nối tiếp

- **GC pause dài có làm pod bị restart không?** Có, nếu timeout và `failureThreshold` liveness quá gắt.
- **Probe nên chạy ở port nào?** **Management port riêng**, để không bị thread pool của API đang quá tải chặn.
- **Bẫy:** "Readiness và liveness dùng chung một endpoint kiểm tra mọi thứ." Hai probe có mục đích và hậu quả khác nhau.

::::deep[Tính thời gian chịu đựng của probe]
Thời gian từ lúc kẹt tới lúc restart ≈ `periodSeconds × failureThreshold` (cộng `timeoutSeconds`). Với cấu hình trên: liveness 10 s × 3 = ~30 giây. Nếu GC full có thể dừng 5–10 giây, timeout 1 giây mặc định sẽ fail liên tiếp; đặt `timeoutSeconds` vài giây và đủ `failureThreshold`, rồi sửa gốc là GC pause chứ không chỉ nới probe.
::::
