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

**Actuator** thêm các endpoint vận hành (`health`, `metrics`, `prometheus`, `loggers`, `env`, `heapdump`…); mặc định qua HTTP chỉ mở **`health`**. Production: **mở tối thiểu**, **port riêng**, **có xác thực**.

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

## 1. Endpoint nào hay dùng?

Giống bảng điện trong nhà: thợ cần mở để kiểm tra, nhưng không thể để ngoài đường cho ai cũng bật tắt.

- **`health`**: tình trạng app, dùng cho probe.
- **`info`**: version đang chạy.
- **`prometheus`**: số đo cho Prometheus.
- **`loggers`**: đổi log level lúc đang chạy.

## 2. Vì sao phải cẩn thận?

- **`heapdump`** có thể chứa mật khẩu, token, dữ liệu khách hàng; từ Boot 3.5 bị khoá mặc định (`management.endpoint.heapdump.access`).
- **`env`** lộ tên cấu hình; giá trị bị che từ Boot 3, trừ khi bật `show-values`.
- **`loggers`** cho người khác bật DEBUG, tràn đĩa và ghi ra dữ liệu nhạy cảm.

Mở `include=*` không xác thực trên production là lỗi rò rỉ kinh điển.

## 3. Cấu hình an toàn thế nào?

```yaml
management:
  server.port: 8081                    # port riêng, chỉ mở trong cluster
  endpoints.web.exposure.include: health,info,prometheus
  endpoint.health.show-details: when-authorized
```

## Câu hỏi nối tiếp

- **Dùng `loggers` khi điều tra?** Bật DEBUG tạm cho một package, xong thì tắt.
- **Health có nên kiểm tra mọi thứ?** Không; probe gọi liên tục, tránh kiểm tra tốn kém.
- **Bẫy:** "Đặt sau VPN là đủ." Vẫn cần giới hạn endpoint và xác thực.
