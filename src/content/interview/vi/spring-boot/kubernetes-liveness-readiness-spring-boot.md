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

**Liveness** hỏi "process còn sống không"; fail thì Kubernetes **restart** container. **Readiness** hỏi "có nhận traffic được không"; fail thì pod bị **gỡ khỏi Service** nhưng không restart. Nếu liveness kiểm tra cả DB, DB chậm 30 giây là mọi pod cùng bị restart, và restart lại dồn kết nối vào DB đang yếu.

## 1. Hai probe khác nhau thế nào?

| Tiêu chí | Liveness | Readiness |
|---|---|---|
| Câu hỏi | Có cần restart không? | Có gửi request vào không? |
| Khi fail | Kill và restart container | Gỡ khỏi endpoint của Service |
| Nên kiểm tra | Trạng thái nội bộ app | Nội bộ app, cân nhắc dependency |

## 2. Cấu hình trong Spring Boot thế nào?

Spring Boot có sẵn `/actuator/health/liveness` và `/actuator/health/readiness`, tự bật khi chạy trên Kubernetes.

```yaml
management.endpoint.health.group:
  liveness.include: livenessState            # không có db
  readiness.include: readinessState,db       # cân nhắc kỹ trước khi thêm dependency
```

## 3. Vì sao DB chậm làm cả cụm restart liên tục?

1. Health indicator `db` chạy lâu hơn `timeoutSeconds` của probe nên probe timeout.
2. Liveness có `db`, sau `failureThreshold` lần thì kubelet kill pod.
3. Pod mới khởi động, mở pool kết nối, DB càng quá tải. Vòng lặp lặp lại.

**Sửa**: bỏ dependency khỏi liveness. Readiness có `db` thì DB chung chết sẽ làm mọi pod not-ready, ingress trả 503; đôi khi tốt hơn là để app tự trả lỗi có kiểm soát qua circuit breaker.

## 4. App khởi động chậm thì sao?

Dùng **`startupProbe`**: liveness chỉ bắt đầu sau khi startup probe thành công. Đừng nới `initialDelaySeconds` của liveness.

## Tóm tắt

- Liveness fail thì restart; readiness fail thì ngừng nhận traffic.
- Liveness chỉ phản ánh trạng thái nội bộ, không kiểm tra DB.
- Probe phải rẻ, nhanh (vài ms), không có side effect.
- App khởi động chậm: `startupProbe`.

## Câu hỏi nối tiếp

- **Lúc shutdown thì sao?** App chuyển readiness sang `REFUSING_TRAFFIC` để load balancer ngừng gửi request.
- **Tự đổi trạng thái được không?** `AvailabilityChangeEvent.publish(ctx, ReadinessState.REFUSING_TRAFFIC)`, ví dụ khi consumer lag quá lớn.
- **Health check cho cổng thanh toán bên ngoài?** Không gọi API thật mỗi lần probe; dùng tỉ lệ lỗi gần đây hoặc kết quả cache, và không đưa vào liveness/readiness.
- **Bẫy:** "Health check kiểm tra càng nhiều càng an toàn." Dependency trong liveness là nguyên nhân phổ biến của cascading failure (lỗi lan dây chuyền).

::::deep[Health indicator cho dependency bên ngoài]
Gọi API thật của bên thứ ba mỗi lần probe tốn tiền và dễ bị rate limit. Cách hợp lý: một indicator đọc kết quả đã cache hoặc tỉ lệ lỗi của các lời gọi thật gần đây, timeout ngắn, chỉ dùng để quan sát và cảnh báo. Kubernetes không nên restart hay rút pod của bạn chỉ vì đối tác đang chậm.
::::
