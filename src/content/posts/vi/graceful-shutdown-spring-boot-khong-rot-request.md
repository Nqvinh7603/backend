---
title: "Graceful shutdown Spring Boot: deploy không rớt request"
description: "Mỗi lần deploy lại thấy vài lỗi 502? Thường là do app tắt khi request còn đang chạy, hoặc load balancer vẫn gửi request tới pod đang tắt. Cấu hình graceful shutdown trong Spring Boot, preStop và grace period trên Kubernetes, Docker Compose, việc nền, và cách kiểm chứng số lỗi bằng 0."
date: 2026-12-15
area: spring
level: mid
access: free
kind: practice
series: backend-advanced
tags: [spring-boot, graceful-shutdown, kubernetes, docker, zero-downtime, deploy]
---

:::summary
```mermaid
flowchart LR
  A["Gỡ khỏi load balancer"] --> B["Chờ vài giây<br/>preStop"]
  B --> C["SIGTERM: ngừng nhận,<br/>làm nốt request"]
  C --> D["Tắt việc nền,<br/>đóng pool"]
  D --> E["Thoát trước<br/>grace period"]
```

- App phải **làm nốt request đang chạy** trước khi thoát: `server.shutdown=graceful`.
- Load balancer cần **vài giây** để ngừng gửi request mới: `preStop` sleep.
- Tổng thời gian phải **nhỏ hơn grace period**, nếu không app bị SIGKILL.
- `@Async`, `@Scheduled`: task đang chạy được chờ cùng timeout đó, nhưng **task còn trong hàng đợi bị bỏ** nếu không cấu hình riêng.

**Đọc tiếp nếu:** mỗi lần deploy bạn thấy vài lỗi 502 hoặc 503 trên dashboard.
:::

## 1. Vấn đề

Rolling deploy thay pod cũ bằng pod mới. Pod cũ nhận SIGTERM và có hai cách làm rớt request:

- **Tắt quá nhanh**: JVM thoát khi request còn đang chạy, client nhận lỗi.
- **Tắt quá sớm**: load balancer chưa kịp gỡ pod, vẫn gửi request mới tới cổng đã đóng, ra **502**.

Graceful shutdown sửa cái thứ nhất. `preStop` sửa cái thứ hai.

## 2. Bật trong Spring Boot

Hai dòng cấu hình lo phần trong app.

```properties
# mặc định từ Spring Boot 3.4
server.shutdown=graceful
# chờ request cũ tối đa 25 giây
spring.lifecycle.timeout-per-shutdown-phase=25s
```

Khi nhận SIGTERM, Spring chuyển readiness sang `REFUSING_TRAFFIC`, web server **ngừng nhận request mới** và chờ request đang chạy. Quá 25 giây thì request còn lại bị cắt, context tắt tiếp.

Đọc thêm: [graceful chờ những gì, cái gì vẫn bị cắt](https://steelreed.com/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/).

## 3. Trên Kubernetes: preStop và grace period

Kubernetes gửi SIGTERM và gỡ pod khỏi Service **cùng lúc**, nhưng load balancer cập nhật chậm vài giây. `preStop` giữ JVM chạy bình thường trong lúc đó.

```yaml
spec:
  terminationGracePeriodSeconds: 45     # > 10 + 25
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }
      readinessProbe:
        httpGet: { path: /actuator/health/readiness, port: 8080 }
```

Rollout đặt `maxUnavailable: 0`, `maxSurge: 1` để pod mới **ready** rồi mới tắt pod cũ.

## 4. Trên Docker Compose hoặc VPS

Không có Kubernetes thì vẫn các ý đó, chỉ khác chỗ cấu hình.

- `docker stop` chỉ chờ **10 giây** rồi SIGKILL. Đặt `stop_grace_period: 40s` trong compose.
- `ENTRYPOINT ["java", "-jar", "app.jar"]` dạng mảng, để JVM là PID 1 và **nhận được SIGTERM**. Dạng chuỗi chạy qua `sh`, tín hiệu không tới JVM.
- Có Nginx phía trước: gỡ upstream (hoặc chuyển sang bản mới) **trước** khi dừng container cũ.

## 5. Việc nền

`server.shutdown` chỉ lo HTTP. Từ Spring 6.1 (Boot 3.2) executor cũng dừng theo một phase của lifecycle: task đang chạy được chờ hết timeout của phase, phần còn lại bị ngắt và hàng đợi bị xoá. Bản cũ hơn thì ngắt ngay.

| Việc | Mặc định khi tắt | Cấu hình |
| --- | --- | --- |
| `@Async` | task đang chạy được chờ hết timeout của phase; task trong hàng đợi bị bỏ | muốn chạy nốt hàng đợi: `spring.task.execution.shutdown.await-termination=true`, `await-termination-period=20s` |
| `@Scheduled` | như `@Async` | `spring.task.scheduling.shutdown.await-termination=true` |
| Kafka listener | dừng sau batch đang xử lý, commit offset | xử lý idempotent để lần chạy lại không gây hại |
| Job dài vài phút | bị cắt | chia nhỏ, lưu tiến độ, chạy lại được |

## 6. Kiểm chứng

Không đo thì không biết có rớt hay không. Bắn tải liên tục trong lúc rollout:

```bash
k6 run --vus 50 --duration 3m smoke.js &
kubectl rollout restart deployment/order-api
```

Kết quả phải là **0 request lỗi**. Còn lỗi thì xem lỗi xuất hiện lúc pod mới lên (readiness sai) hay lúc pod cũ tắt (thiếu `preStop`, grace period ngắn).

## 7. Bài tập

### Bài 1: Vẫn có exit 137

Bạn đã bật graceful với timeout 30 giây và `preStop` 10 giây, nhưng thỉnh thoảng pod cũ kết thúc với exit 137. Vì sao?

::::deep[Lời giải Bài 1]
`terminationGracePeriodSeconds` mặc định là 30 giây và được tính **từ lúc bắt đầu `preStop`**. 10 giây preStop + tối đa 30 giây graceful = 40 giây, vượt 30 nên Kubernetes gửi SIGKILL (137). Tăng grace period lên khoảng 45 giây, hoặc giảm `timeout-per-shutdown-phase`. Chi tiết: [deploy không rơi request trên Kubernetes](https://steelreed.com/interview/devops/zero-downtime-rolling-update-graceful-shutdown/).
::::

## Tóm tắt

- Rớt request khi deploy có hai nguồn: app tắt khi đang chạy, và load balancer gửi tới pod đang tắt.
- `server.shutdown=graceful` làm nốt request; `preStop` sleep chờ load balancer gỡ pod.
- Tổng preStop + graceful phải nhỏ hơn grace period của Kubernetes hoặc `stop_grace_period` của Docker.
- Việc nền cần cấu hình chờ riêng; kiểm chứng bằng tải liên tục trong lúc rollout.

Câu phỏng vấn liên quan: [graceful shutdown chờ những gì](https://steelreed.com/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/) · [deploy Kubernetes không rơi request](https://steelreed.com/interview/devops/zero-downtime-rolling-update-graceful-shutdown/) · [pod restart lúc tải cao vì probe](https://steelreed.com/interview/devops/kubernetes-probes-restart-under-load/) · [readiness, liveness, startup probe](https://steelreed.com/interview/devops/kubernetes-readiness-liveness-probes/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| graceful shutdown | /ˈɡreɪsfl ˈʃʌtdaʊn/ | tắt app sau khi làm xong request đang chạy | "Graceful shutdown lets in-flight requests finish." |
| in-flight request | /ˌɪn ˈflaɪt rɪˈkwest/ | request đang được xử lý | "We drain in-flight requests before the JVM exits." |
| grace period | /ɡreɪs ˈpɪəriəd/ | thời gian chờ trước khi bị giết hẳn | "The grace period must cover preStop plus the shutdown phase." |
| drain | /dreɪn/ | ngừng nhận việc mới, làm nốt việc cũ | "The load balancer drains the old pod first." |
| rolling deploy | /ˈrəʊlɪŋ dɪˈplɔɪ/ | thay dần từng instance | "A rolling deploy should show zero errors under load." |
