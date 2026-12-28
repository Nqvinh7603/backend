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
    - "Lộ nội bộ app (`env`, `threaddump`, `heapdump`), `loggers` cho người ngoài đổi log level"
    - "App không khởi động vì Boot cấm expose hết endpoint"
  answer: 2
  why: "Heap dump chứa password, token đang nằm trong bộ nhớ, và `loggers` là endpoint ghi được. Boot 3 đã che giá trị của `env` và từ 3.5 khoá `heapdump` mặc định, nhưng bản cũ hoặc cấu hình mở lại thì lộ hết. Vì vậy mặc định chỉ mở `health` qua HTTP."
  wrong:
    - "Endpoint chỉ tính khi có người gọi, nên CPU không đáng kể. Cái mất là dữ liệu nội bộ lộ ra ngoài."
    - "Actuator có endpoint ghi được: POST vào `loggers` đổi log level, và `shutdown` tắt app nếu được bật."
    - "Boot không cấm: `include=*` là cấu hình hợp lệ và app vẫn khởi động bình thường, đó mới là chỗ nguy hiểm."
---

## Trả lời ngắn

Actuator thêm các endpoint để theo dõi và vận hành app. Mặc định chỉ `health` mở qua HTTP. Trên production, mở thêm đúng cái cần dùng.

```mermaid
flowchart TD
  U["Internet"] -->|"port ứng dụng"| P["API nghiệp vụ"]
  N["Mạng nội bộ"] -->|"port quản trị riêng"| H["health, prometheus"]
  N -->|"phải xác thực"| S["loggers, env, heapdump"]
```

**3 ý phải nói:**

1. Mặc định chỉ mở `health`.
2. `heapdump`, `env`, `loggers` rất nhạy cảm.
3. Port riêng, có xác thực.

## 1. Bốn endpoint Actuator hay dùng nhất

Thêm `spring-boot-starter-actuator` rồi gọi `/actuator/health`, bạn nhận được trạng thái `UP`. Kubernetes dùng nó làm probe. Ba endpoint sau phải tự mở:

- `/actuator/info`: version đang chạy, nếu có cấu hình thông tin build.
- `/actuator/prometheus`: số đo cho Prometheus.
- `/actuator/loggers`: xem và đổi log level khi app đang chạy.

## 2. `include=*` làm lộ `heapdump`, `env` và `loggers`

Heap dump là bản chụp bộ nhớ, có thể chứa mật khẩu, token và dữ liệu khách hàng. Từ Boot 3.5 nó bị khoá mặc định qua `management.endpoint.heapdump.access`; bản cũ hơn thì `include=*` là tải được.

`env` lộ tên cấu hình, còn giá trị được che từ Boot 3 trừ khi bật `show-values`. `loggers` nhận cả POST, nên người ngoài bật được DEBUG, làm đầy đĩa và ghi dữ liệu nhạy cảm ra log.

## 3. Cấu hình Actuator cho production

```yaml
management:
  server.port: 8081                    # port riêng, chỉ mở trong cluster
  endpoints.web.exposure.include: health,info,prometheus
  endpoint.health.show-details: when-authorized
```

Đừng đưa port 8081 ra load balancer. Khi mở thêm `loggers`, dùng Spring Security bắt đăng nhập bằng role quản trị.

## Câu hỏi nối tiếp

- **Dùng `loggers` khi điều tra lỗi thế nào?** Bật DEBUG tạm cho một package, xong thì trả về mức cũ.
- **Health có nên kiểm tra mọi thứ?** Không; probe gọi liên tục, tránh kiểm tra tốn kém.
- **Bẫy:** Đặt Actuator sau VPN rồi mở hết endpoint. Một máy trong mạng nội bộ bị chiếm là đọc được tất cả; vẫn cần giới hạn endpoint và xác thực.
