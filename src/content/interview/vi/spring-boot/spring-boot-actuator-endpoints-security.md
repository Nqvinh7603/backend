---
title: "Spring Boot Actuator là gì, có những endpoint nào hay dùng và bảo vệ nó trên production thế nào?"
level: junior
access: pro
order: 520
subtopic: jobs-ops
tags: [actuator, monitoring, security]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [kubernetes-readiness-liveness-probes, micrometer-metrics-cardinality-alerting]
quiz:
  question: "Team đặt `management.endpoints.web.exposure.include=*` trên production và không có xác thực. Rủi ro lớn nhất là gì?"
  options:
    - "Chỉ tốn thêm chút CPU vì endpoint tính metric liên tục"
    - "Không có rủi ro: Actuator chỉ trả dữ liệu đọc, không đổi được gì"
    - "`heapdump`/`env` lộ secret, `loggers` cho người ngoài đổi log level"
    - "App không khởi động vì Boot cấm expose hết endpoint"
  answer: 2
  why: "Heap dump chứa password, token đang nằm trong bộ nhớ, và `loggers` là endpoint ghi được. Chính vì vậy mặc định Boot chỉ mở `health` qua HTTP."
---

## Trả lời ngắn

**Actuator** thêm endpoint vận hành (`health`, `metrics`/`prometheus`, `loggers`, `env`, `heapdump`…); mặc định qua HTTP chỉ mở **`health`**. Trên production: **expose tối thiểu**, **port quản trị riêng**, **có xác thực**.

```mermaid
flowchart TD
  U["Internet"] -->|"port ứng dụng"| P["API nghiệp vụ"]
  N["Mạng nội bộ"] -->|"port quản trị riêng"| H["health, prometheus"]
  N -->|"phải xác thực"| S["loggers, env, heapdump"]
```

**3 ý phải nói:**

1. Actuator là endpoint vận hành; mặc định qua HTTP **chỉ có `health`**.
2. **`heapdump`, `env`, `loggers`** là nhạy cảm: lộ secret hoặc cho đổi hành vi app.
3. Expose tối thiểu, port riêng không ra internet, có xác thực; **`show-details: when-authorized`** để không lộ tên DB, host.

## 1. Endpoint nào hay dùng?

- **`health`**: tình trạng app, dùng cho probe.
- **`info`**: version, git commit (qua `git.properties`), xác nhận bản đang chạy.
- **`metrics`, `prometheus`**: số đo qua Micrometer.
- **`loggers`**: đổi log level lúc runtime.
- **`env`, `configprops`, `beans`, `conditions`**: xem cấu hình và bean.
- **`threaddump`, `heapdump`**: chẩn đoán JVM.

## 2. Vì sao phải cẩn thận?

- **`heapdump`** có thể chứa mật khẩu, token, dữ liệu khách hàng trong bộ nhớ.
- **`env`** lộ cấu hình.
- **`loggers`** cho người khác bật DEBUG: tràn đĩa, log ra dữ liệu nhạy cảm.

Đã có nhiều vụ lộ dữ liệu chỉ vì Actuator mở công khai.

## 3. Cấu hình an toàn thế nào?

```yaml
management:
  server.port: 8081                    # port riêng, chỉ mở trong cluster
  endpoints.web.exposure.include: health,info,prometheus
  endpoint.health:
    show-details: when-authorized      # người ngoài chỉ thấy UP/DOWN
    probes.enabled: true
```

```java
http.securityMatcher(EndpointRequest.toAnyEndpoint())
    .authorizeHttpRequests(a -> a
        .requestMatchers(EndpointRequest.to("health", "prometheus")).permitAll()
        .anyRequest().hasRole("OPS"));
```

Trên Kubernetes, Prometheus scrape qua port quản trị bên trong cluster; ingress chỉ route port ứng dụng.

## Câu hỏi nối tiếp

- **Dùng `loggers` khi điều tra sự cố?** Bật DEBUG tạm cho một package, xong thì tắt lại.
- **Health có nên kiểm tra mọi thứ?** Không. Probe gọi liên tục, tránh kiểm tra tốn kém; dùng group riêng.
- **Bật tắt từng endpoint?** Từ Boot 3.4 dùng `management.endpoint.<id>.access` (`none`, `read-only`, `unrestricted`) thay cho `enabled`.
- **Bẫy:** "Đặt sau VPN là đủ." Vẫn cần giới hạn exposure và xác thực, vì nhiều người và hệ thống nội bộ cũng vào được.
