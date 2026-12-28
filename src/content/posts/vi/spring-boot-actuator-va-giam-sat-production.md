---
title: "Spring Boot Actuator: health, metrics và giám sát production"
description: "Database chậm nửa phút, và Kubernetes restart cả 20 pod vì liveness probe có kiểm database. Cách chia health check cho đúng, chỉ mở những endpoint cần dùng, và chọn con số để đặt cảnh báo."
date: 2026-11-19
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, actuator, micrometer, health-check, prometheus]
---

:::summary
Liveness chỉ trả lời câu "có cần restart app này không", nên đừng cho database vào đó. Readiness trả lời "có nên gửi request tới đây không", và phụ thuộc bắt buộc nằm ở đây. Mở ít endpoint nhất có thể, đặt chúng ở cổng nội bộ, và cảnh báo theo tỷ lệ lỗi cùng p99 thay cho số trung bình.
:::

::::sheet
### Actuator là gì
**Actuator** thêm các endpoint vận hành cho app Spring Boot: health, metric, log level, cấu hình. Boot 4 qua HTTP mặc định **chỉ mở `health`**.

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
Hai câu hỏi khác nhau: **liveness** "có cần restart không", **readiness** "có nên nhận traffic không". Phụ thuộc bắt buộc (DB, hay cổng thanh toán với service chỉ làm việc thu tiền) thì vào readiness.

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
- `exposure.include=*` trên production: mở luôn `loggers`, `env`, `threaddump`; ai bật thêm `heapdump` (Boot tắt sẵn) là lộ mật khẩu và token.
- Đưa DB vào liveness: DB chậm, cả cụm pod restart dây chuyền.
- Cảnh báo theo latency trung bình, không bao giờ kêu khi p99 tăng.
::::

Database chậm đi trong 30 giây. Cả 20 pod đều có liveness probe gọi `/actuator/health`, mà trong đó có kiểm database. Cả 20 cùng báo hỏng, Kubernetes restart hết. Lúc lên lại, 20 app cùng mở connection pool một lúc vào cái database vừa gượng dậy. Nó chậm tiếp, probe lại hỏng, thêm một vòng restart.

Database chỉ mệt nửa phút. Phần sập còn lại là do cách kiểm tra sức khoẻ.

## Liveness chỉ dành cho bệnh mà restart chữa được

Kubernetes hỏi app hai câu riêng. Liveness hỏi có cần restart container này không. Readiness hỏi có nên gửi request tới pod này không. Trả lời sai câu đầu thì container bị khởi động lại, trả lời sai câu sau thì pod chỉ bị gỡ khỏi Service và vẫn sống, khoẻ lại là được nhận request tiếp.

```mermaid
flowchart LR
  APP["Spring Boot app"] --> ACT["Actuator, cổng 8081 nội bộ"]
  ACT --> LIV["liveness: restart?"]
  ACT --> RDY["readiness: nhận traffic?"]
  ACT --> M["Micrometer"]
  M --> PR["Prometheus: p99, tỷ lệ lỗi"]
```

Trước khi cho thứ gì vào liveness, thử nghĩ xem restart app có sửa được nó không. App kẹt cứng thì có. Database chậm, Redis chết, đối tác không trả lời thì không. Vì vậy liveness để nguyên mỗi `livenessState` của Spring. Từ Boot 4, hai đường `/actuator/health/liveness` và `/actuator/health/readiness` có sẵn, probe chỉ cần trỏ đúng chỗ, đừng trỏ vào `/actuator/health` chung.

Database thì cho vào readiness, vì mất nó pod chẳng phục vụ được gì:

```properties
management.server.port=8081
management.endpoints.web.exposure.include=health,info,prometheus
management.endpoint.health.group.readiness.include=readinessState,db
# -> /actuator/health/liveness 200, /actuator/health/readiness 503 khi DB down
```

Cách này cũng có giá. Database chập một nhịp là mọi pod cùng bị gỡ, Service trống trơn và khách nhận 503. Đặt `failureThreshold` của readiness probe dài hơn quãng chập mà bạn chịu được.

## Mở đúng mấy cửa cần dùng

Mặc định Boot chỉ cho gọi `health` qua HTTP. Nhiều hướng dẫn bảo thêm `exposure.include=*` cho tiện, và thế là cả `env`, `threaddump`, `loggers` cùng ra ngoài. Ai gọi được `loggers` thì đổi được mức log của app đang chạy. `heapdump` từ Boot 3.5 đã tắt sẵn, vì file dump chứa nguyên mật khẩu và token đang nằm trong bộ nhớ. Nhưng nếu có người bật nó lên để gỡ một sự cố mà bạn đang để `*`, nó lộ ra ngay lúc đó.

Nên liệt kê từng cái: `health` cho probe, `info` để biết đang chạy bản nào, `prometheus` cho hệ thống lấy số đo. Cho cả nhóm sang một cổng riêng như 8081 mà ngoài internet không tới được. Những endpoint còn lại, khi cần thật thì mở kèm đăng nhập, dùng `EndpointRequest` trong `SecurityFilterChain`. Rồi viết một test gọi `/actuator/heapdump` trên cổng công khai và mong 404.

Cổng riêng có một điểm hay bị bỏ sót. Nó là một server khác, có thread riêng. Cổng 8080 có thể đã kẹt hết thread, khách chờ mãi, trong khi probe ở 8081 vẫn trả 200 đều đặn. Bật `management.endpoint.health.probes.add-additional-paths=true` rồi cho readiness probe gọi `/readyz` trên chính cổng 8080, để nó đi cùng con đường với khách.

## Trung bình 38 ms mà khách vẫn kêu chậm

Lấy một endpoint có 2% request mất 900 ms, còn lại rất nhanh. Trung bình ra 38 ms, nhìn biểu đồ thấy đẹp. p99 của nó là 905 ms: cứ một trăm lượt thì có một lượt chờ gần một giây hoặc lâu hơn. Đặt cảnh báo theo trung bình thì nó sẽ không bao giờ kêu.

Mình bắt đầu với hai cảnh báo cho mỗi service: tỷ lệ 5xx quá 1% trong 5 phút, và p99 của endpoint quan trọng vượt ngưỡng bạn chịu được trong 10 phút. Có nhiều pod thì bật `percentiles-histogram` để Prometheus gộp số của các pod rồi mới tính p99, vì lấy trung bình các p99 của từng pod ra một con số vô nghĩa.

Số đo nghiệp vụ thì tự thêm bằng Micrometer:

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
```

Mỗi tổ hợp tag là một chuỗi số liệu riêng mà Prometheus phải giữ. Ở đây ba kênh nhân hai kết quả, được sáu chuỗi. Thêm tag `userId` thì 10.000 người dùng thành 10.000 chuỗi, `/actuator/prometheus` mỗi ngày một dài và lấy một lần một lâu. Cái gì có vô số giá trị, như mã người dùng, URL kèm id hay nội dung lỗi, thì ghi vào log.

## Bài tập

### Bài 1: Probe cho service đặt hàng

Service đặt hàng có 6 pod. Nó cần MySQL cho mọi việc, dùng Redis làm cache (Redis lỗi thì đọc thẳng MySQL), và gọi cổng thanh toán chỉ ở `/checkout`. Bạn đặt gì vào liveness, gì vào readiness?

::::deep[Lời giải Bài 1]
```properties
management.endpoint.health.group.liveness.include=livenessState
management.endpoint.health.group.readiness.include=readinessState,db
management.health.redis.enabled=false
```

MySQL vào readiness, vì thiếu nó pod không làm được gì. Đừng cho vào liveness, restart app không chữa được MySQL.

Redis tắt khỏi health: app vẫn chạy khi không có nó. Theo dõi nó bằng một cảnh báo riêng.

Cổng thanh toán không vào readiness. Nếu vào, cổng lỗi là cả 6 pod bị gỡ và khách không xem được cả đơn cũ. Bọc riêng lời gọi ở `/checkout` bằng circuit breaker.

App khởi động lâu thì thêm `startupProbe`, để liveness không giết pod khi nó còn đang lên.
::::

### Bài 2: Review đoạn đo thanh toán

```java
registry.counter("payment", "user", userId, "url", request.getRequestURI(),
                 "error", ex == null ? "" : ex.getMessage()).increment();
registry.gauge("payment.amount", amount);
```

AI nói đoạn này "đủ để theo dõi thanh toán". Bạn sẽ ghi gì vào review?

::::deep[Lời giải Bài 2]
`user`, `url` và `error` đều có số giá trị không giới hạn. Chạy vài tuần là Prometheus phình bộ nhớ.

`gauge` ghi giá trị hiện tại của một thứ, như độ dài hàng đợi. Số tiền của từng lần thanh toán là một phân bố, dùng `DistributionSummary`.

Tên `payment` không nói đang đếm cái gì, ba tháng sau đọc dashboard sẽ phải mở code.

Viết lại: một `Timer` tên `payment.requests` với tag `method` (charge, refund), `outcome` và `error` là tên class của exception. Timer cho cả số lần lẫn thời gian. `userId` và nội dung lỗi đầy đủ ghi vào log kèm `traceId`.
::::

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
