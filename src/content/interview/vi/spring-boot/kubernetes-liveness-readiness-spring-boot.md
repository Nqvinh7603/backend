---
title: "Liveness và readiness probe khác nhau thế nào? Vì sao DB chậm có thể làm cả cụm pod restart liên tục?"
level: mid
access: pro
order: 200
tags: [actuator, kubernetes, health-check]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [spring-boot-actuator-endpoints-security, spring-boot-graceful-shutdown-zero-downtime, micrometer-metrics-cardinality-alerting]
---

## Trả lời ngắn

Liveness trả lời "process còn sống không, có cần restart không"; fail thì Kubernetes kill và restart container. Readiness trả lời "có nhận traffic được không"; fail thì pod bị gỡ khỏi Service nhưng không bị restart. Nếu liveness kiểm tra cả DB, khi DB chậm 30 giây mọi pod cùng fail liveness và bị restart đồng loạt, restart lại dồn kết nối vào DB đang yếu: một sự cố hạ tầng biến thành sập toàn bộ. Liveness chỉ nên phản ánh trạng thái nội bộ của app.

## Giải thích sâu

Spring Boot có sẵn hai group `/actuator/health/liveness` và `/actuator/health/readiness` (tự bật trên Kubernetes). Cấu hình đúng:

```yaml
management.endpoint.health.group:
  liveness.include: livenessState            # không có db
  readiness.include: readinessState,db       # cân nhắc kỹ trước khi thêm dependency
```

Phân tích sự cố "DB chậm, pod restart liên tục":

1. Health indicator `db` chạy query với timeout dài hơn `timeoutSeconds` của probe → probe timeout.
2. Liveness có `db` → sau `failureThreshold` lần, kubelet kill pod.
3. Pod mới khởi động, warm-up, mở pool kết nối → DB càng quá tải.

Sửa: bỏ dependency khỏi liveness; với readiness, cân nhắc vì nếu DB chung chết thì mọi pod cùng not-ready và trả 503 ở tầng ingress (đôi khi tốt hơn là để app tự trả lỗi có kiểm soát qua circuit breaker). Dùng `startupProbe` cho app khởi động chậm, thay vì nới `initialDelaySeconds` của liveness.

Khi viết health indicator cho cổng thanh toán bên ngoài: không gọi API thật mỗi lần probe (tốn tiền, bị rate limit); dùng kết quả cache hoặc tỉ lệ lỗi gần đây, timeout ngắn, và không đưa vào liveness/readiness, chỉ để quan sát và cảnh báo.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: khi deploy, app chuyển readiness sang `REFUSING_TRAFFIC` lúc shutdown để LB ngừng gửi request.
- Ý ghi điểm: probe phải rẻ, nhanh (vài ms) và không có side effect.
- Có thể đổi trạng thái bằng `AvailabilityChangeEvent.publish(ctx, ReadinessState.REFUSING_TRAFFIC)`, ví dụ khi consumer lag quá lớn.
- **Hiểu lầm thường gặp:** "health check càng kiểm tra nhiều càng an toàn". Kiểm tra dependency trong liveness là nguyên nhân phổ biến của cascading failure.
