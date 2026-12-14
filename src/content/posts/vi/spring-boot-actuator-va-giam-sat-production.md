---
title: "Spring Boot Actuator: health, metrics và giám sát production"
description: "Actuator chạy thử trên Spring Boot 4.0.5: endpoint nào mở mặc định, expose và bảo vệ thế nào, health indicator tự viết và nhóm liveness/readiness cho Kubernetes, metric của Micrometer (timer, percentile, cardinality), đổi log level lúc chạy, và nên cảnh báo theo số nào."
date: 2026-11-19
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, actuator, micrometer, health-check, prometheus]
---

Actuator cho bạn nhìn vào app Spring Boot đang chạy mà không cần SSH: còn sống không, nhận traffic được không, chậm ở đâu. Bài này cấu hình Actuator an toàn, viết health indicator và metric riêng, rồi nối vào probe của Kubernetes. Tracing nằm ở bài [distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry).

:::summary
```mermaid
flowchart LR
  APP["Spring Boot app"] --> ACT["Actuator, cổng 8081 nội bộ"]
  ACT --> LIV["liveness: restart?"]
  ACT --> RDY["readiness: nhận traffic?"]
  ACT --> M["Micrometer"]
  M --> PR["Prometheus: p99, tỷ lệ lỗi"]
```

- **Actuator** là endpoint vận hành (`health`, `metrics`, `loggers`, `env`); Boot mặc định qua HTTP **chỉ mở `health`**.
- Expose tối thiểu, **management port riêng**; `env`, `heapdump`, `threaddump` phải có xác thực.
- **Liveness**: "cần restart không"; **readiness**: "nhận traffic được không". DB **không** vào liveness.
- **Micrometer** ghi `Counter`, `Gauge`, `Timer`; mỗi tổ hợp tag là một time series.
- Cảnh báo theo **p99 và tỷ lệ lỗi**, không theo trung bình.

**Đọc tiếp nếu:** bạn sắp viết probe Kubernetes hoặc thêm metric cho một service.
:::

::::sheet
### Actuator là gì
**Actuator** thêm các endpoint vận hành cho app Spring Boot: health, metric, log level, cấu hình. Boot 4.0.5 qua HTTP mặc định **chỉ mở `health`**.

| Endpoint | Làm gì | Nhạy cảm |
| --- | --- | --- |
| `health`, `info` | Trạng thái, phiên bản | Thấp |
| `metrics`, `prometheus` | Số đo | Trung bình |
| `loggers`, `env` | Đổi log level, xem property | Cao |
| `heapdump`, `threaddump` | Dump heap, thread | Rất cao |

### Expose và bảo vệ
Liệt kê **từng** endpoint cần dùng, đưa Actuator sang **cổng riêng** chỉ mạng nội bộ thấy, và bắt xác thực cho mọi thứ ngoài `health`, `info`.

```properties
management.endpoints.web.exposure.include=\
  health,info,metrics,prometheus,loggers
management.server.port=8081
management.endpoint.health.show-details=\
  when-authorized
```

### Liveness và readiness
Hai câu hỏi khác nhau: **liveness** "có cần restart không", **readiness** "có nên nhận traffic không". DB và cổng thanh toán chỉ vào readiness.

```mermaid
flowchart TD
  A["Cổng thanh toán DOWN"] --> B["/health/liveness: 200"]
  A --> C["/health/readiness: 503"]
  B --> D["Pod không bị restart"]
  C --> E["Gỡ khỏi load balancer"]
  E --> F["Gateway hồi phục, traffic quay lại"]
```

### Metric với Micrometer
**Micrometer** giống SLF4J cho metric: code ghi vào `MeterRegistry`, registry xuất sang Prometheus. Mỗi tổ hợp tag là **một time series** riêng.

- `Counter`: chỉ tăng, ví dụ đơn đã đặt.
- `Gauge`: lên xuống, ví dụ độ dài hàng đợi.
- `Timer`: số lần, tổng thời gian, phân bố latency.
- Tag `userId`: 10.000 request thành 10.000 series.

### Cảnh báo theo số nào
Cảnh báo theo triệu chứng người dùng thấy: **tỷ lệ lỗi** và **p99**. Trung bình che mất nhóm request chậm: 2% request chậm 900 ms cho p99 905 ms, trung bình 38 ms.

| Tín hiệu | Ngưỡng ví dụ |
| --- | --- |
| Tỷ lệ 5xx | > 1% trong 5 phút |
| p99 endpoint quan trọng | > 800 ms trong 10 phút |
| `hikaricp.connections.pending` | > 0 liên tục 5 phút |

### Ghi nhớ
- Expose khác enable: phải vừa bật vừa expose.
- Health check phải rẻ và có timeout.
- RED cho service, USE cho tài nguyên.
- Đổi log level chỉ trên một instance, mất khi restart.
### Điểm phỏng vấn
- Liveness khác readiness? → Liveness fail thì restart; readiness fail thì gỡ khỏi Service.
- Bảo vệ Actuator thế nào? → Expose tối thiểu, cổng riêng, `EndpointRequest` yêu cầu role.
- Vì sao không tag `userId`? → Mỗi giá trị một series, làm phình bộ nhớ Prometheus.
### Lỗi thường gặp
- `exposure.include=*` trên production: `heapdump` lộ mật khẩu và token.
- Đưa DB vào liveness: DB chậm, cả cụm pod restart dây chuyền.
- Cảnh báo theo latency trung bình, không bao giờ kêu khi p99 tăng.
::::

## 1. Vấn đề

DB chậm 30 giây. Liveness probe của 20 pod có kiểm DB, cùng fail, Kubernetes **restart cả 20**. Khởi động lại, 20 pod cùng mở pool, đè thêm lên DB, lại fail, lại restart.

## 2. Ý chính

Actuator là bảng đồng hồ của app. Nó nằm trong khoang lái: cổng nội bộ, chỉ Prometheus và kubelet chạm được.

| | Liveness | Readiness |
| --- | --- | --- |
| Câu hỏi | Có cần restart container? | Có gửi request tới pod này? |
| Fail thì Kubernetes | restart container (vẫn pod đó) | gỡ pod khỏi Service, không restart |
| Chứa | `livenessState` | `readinessState` + phụ thuộc bắt buộc (DB) |
| Không chứa | DB, Redis, API ngoài | phụ thuộc không bắt buộc |

### 2.1 Mở endpoint nào?

| Endpoint | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `health`, `info` | luôn: probe, biết bản nào đang chạy | |
| `prometheus`, `metrics` | có hệ thống kéo metric | trên cổng công khai |
| `loggers` | đổi log level một instance khi debug | không có xác thực |
| `env`, `heapdump`, `threaddump` | debug sự cố, có role riêng | `exposure.include=*`: heap chứa mật khẩu, token |

### 2.2 Metric nào, tag nào?

- `Counter`: số lần, chỉ tăng. `Gauge`: giá trị hiện tại (độ dài hàng đợi). `Timer`: số lần và phân bố thời gian. `DistributionSummary`: phân bố giá trị khác (kích thước payload).
- **Tag không giới hạn** (`userId`, URL thô, message lỗi) làm bùng số series: 10.000 request thành **10.000** series. Tag `channel` (3 giá trị) × `outcome` (2) chỉ tạo **6**.
- 2% request chậm 900 ms đẩy **p99 lên 905 ms**, trung bình chỉ 38 ms. Cảnh báo theo trung bình sẽ không bao giờ kêu.
- Nhiều pod: bật `percentiles-histogram`, để Prometheus tính `histogram_quantile` trên bucket đã cộng.

### 2.3 Chỗ nào hay vấp?

- **Probe xanh mà người dùng vẫn lỗi**: có `management.server.port=8081` thì probe gọi vào server quản trị, vốn có thread riêng. Port chính có thể đã nghẽn mà readiness vẫn trả 200. Đặt `management.endpoint.health.probes.add-additional-paths=true` rồi probe `/readyz` trên port chính.
- **`/actuator/prometheus` càng chạy càng chậm**: một tag không giới hạn cứ sinh thêm series, mỗi lần scrape phải in ra hết. Chặn bằng `MeterFilter` (`maximumAllowableTags`).
- Đánh đổi: đưa `db` vào readiness thì pod không tới được DB sẽ bị gỡ, nhưng DB chập một lúc là Service trống trơn. Đặt `failureThreshold` của probe dài hơn khoảng chập bạn muốn chịu được.

## 3. Trong Java

```java
@Service
class OrderMetrics {
    private final MeterRegistry registry;
    OrderMetrics(MeterRegistry registry) { this.registry = registry; }

    void placed(String channel, boolean rejected) {
        Counter.builder("orders.placed")
               .tag("channel", channel)                        // web, app, pos
               .tag("outcome", rejected ? "rejected" : "ok")
               .register(registry).increment();
    }
}
// application.properties
// management.server.port=8081
// management.endpoints.web.exposure.include=health,info,prometheus
// management.endpoint.health.group.readiness.include=readinessState,db
// -> /actuator/health/liveness 200, /actuator/health/readiness 503 khi DB down
```

Ngôn ngữ khác: Go và Node.js dùng client Prometheus hoặc OpenTelemetry, cùng quy tắc về tag.

## 4. Làm việc với AI

**Giao cho AI:** cấu hình Actuator, probe, `SecurityFilterChain` cho `EndpointRequest`, dashboard RED (Rate, Errors, Duration).

**Tự kiểm trong code AI viết:**

- [ ] Không có `exposure.include=*`; có test `GET /actuator/heapdump` trên cổng công khai trả 404.
- [ ] Nhóm liveness chỉ có `livenessState`.
- [ ] Không tag nào lấy từ `userId`, id, URL thô hay `ex.getMessage()`.
- [ ] Meter đúng loại: không dùng `gauge` cho "số tiền mỗi lần".
- [ ] Cảnh báo theo tỷ lệ 5xx và p99, không theo trung bình.

## 5. Bài tập

### Bài 1: Probe cho service đặt hàng

6 pod, phụ thuộc MySQL (bắt buộc), Redis cache (lỗi thì đọc thẳng DB), cổng thanh toán (chỉ cần cho `/checkout`). Nhóm liveness và readiness gồm gì? Vì sao?

::::deep[Lời giải Bài 1]
```properties
management.endpoint.health.group.liveness.include=livenessState
management.endpoint.health.group.readiness.include=readinessState,db
management.health.redis.enabled=false
```

- **Liveness** chỉ `livenessState`: restart không chữa được MySQL.
- **Readiness** có `db`: thiếu MySQL thì pod không phục vụ được gì.
- **Redis** bỏ khỏi health: không bắt buộc, để vào sẽ báo DOWN dù app vẫn chạy.
- **Cổng thanh toán** không vào readiness: nếu vào, cổng lỗi là cả 6 pod bị gỡ, mất luôn chức năng xem đơn. Dùng circuit breaker cho `/checkout`.
- Thêm `startupProbe` để liveness không kill pod khởi động chậm.
::::

### Bài 2: Review metric

```java
registry.counter("payment", "user", userId, "url", request.getRequestURI(),
                 "error", ex == null ? "" : ex.getMessage()).increment();
registry.gauge("payment.amount", amount);
```

AI nói đoạn này "đủ để theo dõi thanh toán". Chỉ ra vấn đề.

::::deep[Lời giải Bài 2]
1. `user`, `url` thô, `ex.getMessage()` là tag không giới hạn: mỗi user, mỗi id là một series mới.
2. Tên `payment` mơ hồ, không biết đo gì.
3. `gauge` giữ **giá trị hiện tại** của một object, không phải "số tiền mỗi lần"; dùng `DistributionSummary`.

Sửa: `Timer` tên `payment.requests` với tag `method` (charge, refund), `outcome`, `error` = tên class exception (tập hữu hạn). `userId` và message đầy đủ đi vào log có `traceId`.
::::

## Tóm tắt

- Boot chỉ expose `health`; không bao giờ `include=*` trên production.
- Actuator ở cổng nội bộ, xác thực mọi thứ ngoài `health` và `info`.
- Liveness chỉ trạng thái nội bộ; DB vào readiness.
- Tag phải có tập giá trị nhỏ; `userId` thuộc về log.
- Cảnh báo theo p99 và tỷ lệ lỗi.

Đọc thêm: [Observability cho LLM call](/posts/observability-cho-llm-call).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| liveness probe | /ˈlaɪv.nəs proʊb/ | kiểm tra còn sống | "The liveness probe only checks internal state, never the database." |
| readiness probe | /ˈred.i.nəs proʊb/ | kiểm tra sẵn sàng nhận traffic | "When the database is down, readiness fails and the pod leaves the load balancer." |
| expose | /ɪkˈspoʊz/ | mở ra ngoài | "We expose only health, info and prometheus over HTTP." |
| management port | /ˈmæn.ɪdʒ.mənt pɔːrt/ | cổng quản trị riêng | "Actuator runs on a separate management port that only the cluster can reach." |
| cardinality | /ˌkɑːr.dɪˈnæl.ə.t̬i/ | số giá trị khác nhau của tag | "A userId tag has unbounded cardinality, so it belongs in logs, not metrics." |
| time series | /taɪm ˈsɪr.iːz/ | chuỗi số đo theo thời gian | "Every tag combination becomes its own time series." |
| percentile | /pɚˈsen.taɪl/ | phân vị | "We alert on the 99th percentile, because the mean hides the slow tail." |
| scrape | /skreɪp/ | kéo metric về | "Prometheus scrapes the endpoint every fifteen seconds." |
| heap dump | /hiːp dʌmp/ | ảnh chụp bộ nhớ heap | "A heap dump can contain decrypted secrets, so the endpoint is locked down." |
| error budget | /ˈer.ɚ ˈbʌdʒ.ɪt/ | lượng lỗi cho phép theo SLO | "We page when we burn the error budget too fast, not on every spike." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
