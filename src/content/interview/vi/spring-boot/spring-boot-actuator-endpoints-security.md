---
title: "Spring Boot Actuator là gì, có những endpoint nào hay dùng và bảo vệ nó trên production thế nào?"
level: junior
access: pro
order: 190
tags: [actuator, monitoring, security]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [kubernetes-liveness-readiness-spring-boot, micrometer-metrics-cardinality-alerting]
---

## Trả lời ngắn

Actuator thêm các endpoint vận hành cho ứng dụng: `health` (tình trạng, dùng cho probe), `info`, `metrics` và `prometheus` (số đo qua Micrometer), `loggers` (đổi log level lúc runtime), `env`, `configprops`, `beans`, `conditions`, `threaddump`, `heapdump`. Mặc định qua HTTP chỉ expose `health`. Trên production chỉ expose đúng cái cần, tách sang port quản trị riêng không mở ra internet, và bắt xác thực cho mọi endpoint nhạy cảm.

## Giải thích sâu

Vì sao phải cẩn thận: `heapdump` có thể chứa mật khẩu, token, dữ liệu khách hàng trong bộ nhớ; `env` lộ cấu hình; `loggers` cho phép đổi log level (bật DEBUG có thể làm tràn đĩa hoặc log dữ liệu nhạy cảm). Đã có nhiều sự cố lộ dữ liệu từ Actuator mở công khai.

```yaml
management:
  server:
    port: 8081                     # port riêng, chỉ mở trong mạng nội bộ/cluster
  endpoints:
    web:
      exposure:
        include: health,info,prometheus
  endpoint:
    health:
      show-details: when-authorized
      probes:
        enabled: true
```

Kết hợp Spring Security:

```java
http.securityMatcher(EndpointRequest.toAnyEndpoint())
    .authorizeHttpRequests(a -> a
        .requestMatchers(EndpointRequest.to("health", "prometheus")).permitAll()
        .anyRequest().hasRole("OPS"));
```

Ở Kubernetes, Prometheus scrape qua port quản trị bên trong cluster; ingress chỉ route port ứng dụng. `show-details: when-authorized` giúp người ngoài chỉ thấy `UP/DOWN`, không thấy tên DB hay host.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: endpoint `info` dùng để làm gì? Hiển thị version, git commit (qua `git.properties`), giúp xác nhận bản đang chạy.
- Ý ghi điểm: dùng `/actuator/loggers` để bật DEBUG tạm cho một package khi điều tra sự cố, rồi tắt lại.
- Đừng để `/actuator/health` gọi kiểm tra tốn kém mỗi lần probe; dùng group riêng.
- **Hiểu lầm thường gặp:** "đặt sau VPN là đủ an toàn". Vẫn cần giới hạn exposure và xác thực, vì nhiều người và hệ thống nội bộ cũng truy cập được.
