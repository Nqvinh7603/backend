---
title: "Service discovery, cấu hình tập trung và gateway: nền tảng lo hay thư viện lo (Spring Cloud)"
description: "Địa chỉ service viết cứng thì thêm máy không ai gọi tới, máy chết vẫn bị gọi. Danh bạ service hoạt động ra sao, vì sao có nó rồi nửa số request vẫn lỗi suốt 200 giây, và khi nào để Kubernetes lo thay cho Spring Cloud."
date: 2026-11-19
area: spring
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [spring-cloud, eureka, api-gateway, config-server, service-discovery]
---

:::summary
Khi service gọi nhau, cần một nơi giữ danh sách máy đang sống, và danh sách đó lúc nào cũng trễ. Vì vậy bên gọi vẫn phải có timeout ngắn và retry cho những request gọi lại được. Đã chạy trên Kubernetes thì để nó lo việc tìm máy và cấp cấu hình, Spring Cloud chỉ giữ lại phần gateway nếu bạn cần.
:::

::::sheet
### Các thành phần của Spring Cloud
Các dự án Spring Cloud phát hành cùng nhau theo **release train**. Bản 2025.1 đi với Boot 4.0/4.1, bản 2026.0 đi với Boot 4.2.

| Bài toán | Spring Cloud | Trên Kubernetes |
| --- | --- | --- |
| Cấu hình tập trung | Config Server | ConfigMap, Secret |
| Tìm instance đang chạy | Eureka | Service + DNS |
| Điểm vào chung | Gateway | Ingress hoặc vẫn Gateway |

### Config Server cấp cấu hình từ Git
Service lấy cấu hình lúc khởi động qua `spring.config.import`, muốn đổi lúc đang chạy thì phải gọi refresh.

- `@RefreshScope` tạo lại bean khi gọi `POST /actuator/refresh`.
- DataSource, port và thread pool thường phải restart mới đổi.
- Mật khẩu nên mã hoá bằng `{cipher}`, tốt hơn là để trong Vault.
- Config Server sập thì instance mới không lên, trừ khi import có `optional:`.

### Eureka lưu địa chỉ các instance
Eureka chỉ giữ danh sách địa chỉ, không chuyển request. Mỗi instance gửi heartbeat 30 giây một lần. Eureka ưu tiên sẵn sàng (**AP**) nên danh sách có thể cũ hàng chục giây.

```mermaid
flowchart TD
  O["order-service"] -->|"heartbeat 30 s"| E["Eureka registry"]
  E -->|"tải mỗi 30 s"| L["LoadBalancer cache 35 s"]
  G["Gateway lb://order-service"] --> L
  L -->|"round robin"| O
```

### Self-preservation giữ lại instance đã chết
Khi `kill -9` một trong hai instance, 98 trên 194 request bị lỗi. Heartbeat tụt dưới 85% nên Eureka bật **self-preservation** và không xoá instance chết.

```text
không retry: ok=96  fail=98
Retry=2:     ok=40  fail=0
```

### Route, predicate và filter trong Spring Cloud Gateway
Predicate chọn route, rồi các filter đổi đường dẫn, xác thực, rate limit hoặc retry. Gateway chỉ làm việc chung, không chứa nghiệp vụ.

```text
uri=lb://order-service
predicates[0]=Path=/api/orders/**
filters[0]=StripPrefix=1
filters[1]=Retry=2
```

### Chọn Spring Cloud hay Kubernetes
Spring Cloud chạy trong app Java, Kubernetes chạy ngoài app. Trên Kubernetes thường bỏ Eureka và Config Server, giữ Gateway nếu cần.

- Thư viện trong app tự chọn instance và retry.
- Kubernetes dùng được cho mọi ngôn ngữ và bỏ qua pod có readiness lỗi.
- Đừng chạy hai hệ service discovery song song.

### Ghi nhớ
- Service discovery luôn cần timeout và retry đi kèm.
- Thiếu `@LoadBalanced` thì gọi theo tên service báo `UnknownHostException`.
- Ribbon, Hystrix và Zuul 1 đã ngừng, chỉ Eureka còn được duy trì.
- Spring Cloud lệch phiên bản với Boot thường gây `ClassNotFoundException`.
### Điểm phỏng vấn
- Eureka có chuyển request không? → Không, nó chỉ giữ danh sách địa chỉ, bên gọi tự chọn máy.
- Một instance chết mà nửa số request vẫn lỗi? → Self-preservation giữ nó trong danh sách, bên gọi cần retry.
- Gateway thỉnh thoảng treo vài giây? → Có filter chạy code chặn trên event loop.
### Lỗi thường gặp
- Gọi JDBC hay `Thread.sleep` trong filter của gateway WebFlux.
- Bật retry ở gateway cho request không idempotent như POST.
- Tin rằng Eureka biết một instance trả lỗi 500 là đã hỏng.
::::

`payment-service` gọi `order-service` qua một danh sách sáu địa chỉ `host:port` ghi trong file cấu hình. Tối thứ Sáu tải lên cao, hệ thống tự thêm hai máy nữa. Hai máy đó cả buổi không nhận được request nào, vì địa chỉ của chúng không có trong file. Cùng tối ấy một máy cũ chết, và cứ sáu lượt gọi lại có một lượt đi vào máy đã chết.

Sửa file rồi deploy lại thì chỉ đúng được một hôm. Máy được thêm và bớt liên tục, nên mỗi máy phải tự đăng ký địa chỉ của mình vào danh sách.

## Service discovery với Kubernetes và Eureka

Ý tưởng là gọi nhau bằng tên. `order-service` lên máy nào thì báo máy đó với một nơi chung, bên gọi hỏi nơi đó để lấy địa chỉ. Tìm địa chỉ kiểu này gọi là service discovery. Việc này có thể do nền tảng lo, hoặc do một thư viện trong app lo.

```mermaid
flowchart LR
  A["Gọi service theo tên"] --> P["Nền tảng lo: K8s DNS, ConfigMap, mesh"]
  A --> L["Thư viện lo: Eureka, Config Server, Resilience4j"]
  P --> R["Bên gọi vẫn cần timeout + retry"]
  L --> R
```

Cách thứ nhất là để nền tảng lo. Trong Kubernetes, bạn gọi `http://order-service`, DNS và Service của cụm đưa request tới một pod đang sẵn sàng, app viết bằng ngôn ngữ gì cũng được. Cách thứ hai là dùng một thư viện nằm trong app, và với Java thì quen nhất là Eureka của Spring Cloud. Mỗi máy tự đăng ký rồi 30 giây báo một lần rằng mình còn sống. Eureka chỉ là danh bạ service (service registry), tức là nơi giữ danh sách địa chỉ, và không chuyển request. Bên gọi tải danh sách về rồi tự chọn máy.

Dùng Eureka mà gọi từ code thì `RestClient.Builder` phải có `@LoadBalanced`. Quên nó, `http://order-service` bị đem đi tra DNS và bạn nhận `UnknownHostException`.

## Eureka vẫn trả về instance đã chết sau kill -9

Dựng hai máy `order-service` sau một gateway, dùng Eureka, rồi `kill -9` một máy và gọi đều trong 200 giây. Kết quả là 96 lượt thành công, 98 lượt lỗi. Gần nửa số request vẫn đi vào máy đã chết suốt hơn ba phút.

Máy chết đột ngột thì không kịp báo. Eureka chỉ nhận ra khi thiếu tín hiệu quá 90 giây, và 60 giây mới đi quét một lượt. Gateway giữ bản sao danh sách, 30 giây mới tải lại. Bộ chọn máy (LoadBalancer) lại có cache riêng 35 giây nữa.

Ở đây còn thêm một lý do. Mất một trong hai máy là lượng tín hiệu tụt còn một nửa, dưới ngưỡng 85%. Eureka cho rằng có lẽ mạng của chính nó đang hỏng, nên ngừng xoá để khỏi xoá nhầm máy còn sống. Chế độ này gọi là self-preservation. Hợp lý khi có vài trăm máy, còn với hai máy thì máy chết nằm lại trong danh bạ mãi.

Bạn có thể chỉnh cho các con số trên ngắn lại, nhưng không về không được. Danh bạ nào cũng trễ, của Kubernetes cũng vậy, chỉ ngắn hơn. Phần còn lại bên gọi phải tự lo.

## Retry sang instance khác trong Spring Cloud Gateway

```properties
# order-service: lấy cấu hình lúc khởi động, đăng ký vào Eureka
spring.application.name=order-service
spring.config.import=optional:configserver:http://config:8888
eureka.client.service-url.defaultZone=http://localhost:18761/eureka

# gateway: route theo tên service, retry khi instance chết
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=Retry=2
spring.cloud.gateway.server.webflux.httpclient.connect-timeout=500
spring.cloud.gateway.server.webflux.httpclient.response-timeout=2s
# kill -9 một instance: ok=40 fail=0
```

Thêm `Retry=2` rồi làm lại thí nghiệm, 40 lượt gọi đều thành công dù máy chết vẫn nằm trong danh bạ. Mỗi lần thử đi qua bộ chọn máy lần nữa, nên lần sau rơi vào máy còn sống. Timeout kết nối 500 ms giữ cho lượt gọi hỏng không làm khách chờ lâu.

Mặc định filter này chỉ thử lại request GET, và bạn nên để yên như vậy. `POST /payments` có thể đã trừ tiền xong rồi mới đứt mạng. Cũng chỉ retry ở một tầng thôi: gateway thử 3 lần, service bên trong lại thử 3 lần, thì một cú bấm của khách thành 9 lượt gọi vào một hệ thống đang yếu. Cách chọn timeout và lúc nào nên ngắt hẳn có ở [bài về timeout, retry và circuit breaker](https://steelreed.com/posts/timeout-retry-va-circuit-breaker/).

Gateway chạy trên WebFlux dùng rất ít thread cho rất nhiều request. Một filter gọi JDBC trong đó là đủ làm mọi route đứng lại chờ. Đội bạn quen viết code chặn thì chọn bản gateway MVC.

## Bỏ Eureka và Config Server khi chạy trên Kubernetes

Khi cụm đã lo việc tìm máy, mình bỏ Eureka, và thường bỏ luôn Config Server vì ConfigMap với Secret đã đủ. Chạy hai hệ service discovery song song thì hai danh sách có thể lệch nhau. Gateway thì tuỳ: chỉ cần TLS và chia đường theo path thì Ingress hoặc Gateway API làm được, cần logic bằng Java thì giữ Spring Cloud Gateway.

Còn chạy trên máy ảo, toàn service Java, không ai vận hành Kubernetes thì Eureka và Config Server vẫn đáng dùng. Config Server đọc cấu hình từ Git nên có lịch sử thay đổi.

Trước khi chép cấu hình từ mạng, xem số phiên bản. Spring Cloud 2026.0 đi với Boot 4.2, bản 2025.1 đi với Boot 4.0 và 4.1. Lệch nhau thì app thường chết lúc khởi động với `ClassNotFoundException`.

## Bài tập

### Bài 1: Duyệt cấu hình Spring Cloud Gateway

AI viết đoạn này, ghi chú "chịu lỗi tốt: retry mọi request 3 lần, kiểm quota trong filter":

```properties
spring.cloud.gateway.routes[0].uri=lb://payment-service
spring.cloud.gateway.routes[0].predicates[0]=Path=/api/payments/**
spring.cloud.gateway.routes[0].filters[0].name=Retry
spring.cloud.gateway.routes[0].filters[0].args.retries=3
spring.cloud.gateway.routes[0].filters[0].args.methods=GET,POST
# QuotaFilter: đọc quota bằng JdbcTemplate
spring.cloud.gateway.routes[0].filters[1]=QuotaFilter
```

Có ba lỗi. Lỗi nào nguy hiểm nhất?

::::deep[Lời giải Bài 1]
Nguy hiểm nhất là retry `POST /api/payments`. Request có thể đã trừ tiền rồi mới mất kết nối, gửi lại là trừ lần hai. Chỉ retry GET, hoặc bắt buộc có idempotency key.

`QuotaFilter` gọi JDBC trên event loop. Vài request chậm là chiếm hết các thread `reactor-http-nio-*`, mọi route cùng đứng. Dùng `RequestRateLimiter` với Redis reactive, hoặc chuyển sang gateway MVC.

Prefix đã cũ. Bản hiện nay đọc `spring.cloud.gateway.server.webflux.routes`, nên các route này không được nạp và mọi request nhận 404. Trớ trêu là nhờ vậy hai lỗi trên chưa kịp gây hại.
::::

### Bài 2: Tắt self-preservation và giảm thời hạn của Eureka

Sau sự cố 98 trên 194, một đồng nghiệp đề nghị tắt self-preservation và hạ thời hạn từ 90 giây xuống 10 giây, "khỏi cần retry". Bạn trả lời sao?

::::deep[Lời giải Bài 2]
Làm vậy máy chết biến mất nhanh hơn, nhưng vẫn còn hơn chục giây lỗi, cộng thêm hai lớp cache ở gateway và LoadBalancer. Cách gọi lại ở máy khác thì sửa được ngay từ request đầu tiên.

Nó còn có rủi ro riêng: mạng gián đoạn 10 giây là Eureka xoá cả những máy đang khoẻ, sự cố nhỏ thành sự cố lớn.

Đề nghị ngược lại: `Retry=2` cho GET và timeout kết nối 500 ms, rồi chạy lại đúng thí nghiệm `kill -9` để cả hai cùng nhìn số. Với vài máy, tắt self-preservation có thể chấp nhận được, nhưng làm sau.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| service registry | /ˈsɝː.vɪs ˈredʒ.ɪ.stri/ | danh bạ service | "Eureka is just a registry; it never forwards requests." |
| heartbeat | /ˈhɑːrt.biːt/ | tín hiệu còn sống định kỳ | "Each instance sends a heartbeat every thirty seconds." |
| lease | /liːs/ | hợp đồng thuê, thời hạn đăng ký | "The lease expires after ninety seconds without a heartbeat." |
| self-preservation | /ˌself prez.ɚˈveɪ.ʃən/ | chế độ tự bảo vệ | "Self-preservation kept the dead instance in the registry." |
| stale | /steɪl/ | cũ, lỗi thời | "The gateway was routing to a stale instance from its cache." |
| client-side load balancing | /ˈklaɪ.ənt saɪd loʊd ˈbæl.ən.sɪŋ/ | chia tải phía client | "With client-side load balancing the caller picks the instance." |
| predicate | /ˈpred.ɪ.kət/ | điều kiện khớp | "The route's path predicate matches /api/orders/**." |
| release train | /rɪˈliːs treɪn/ | bộ phiên bản phát hành cùng nhau | "Our release train has to match the Spring Boot line." |
| fail fast | /feɪl fæst/ | lỗi sớm | "The client fails fast if it can't reach the config server." |
| event loop | /ɪˈvent luːp/ | vòng lặp sự kiện | "Blocking calls on the event loop froze every route." |
| config drift | /ˈkɒn.fɪɡ drɪft/ | cấu hình lệch giữa các instance | "Hard-coded settings on six hosts caused config drift." |
