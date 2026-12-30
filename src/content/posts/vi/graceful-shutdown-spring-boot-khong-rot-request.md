---
title: "Graceful shutdown Spring Boot: deploy không rớt request"
description: "Mỗi lần deploy lại có vài request nhận 502, dù bản mới chạy ngon. Đi theo một pod từ lúc bị gọi tắt tới lúc thoát hẳn để thấy request rơi ở đâu, đặt mấy con số nào, và đo lại cho tới khi không còn lỗi."
date: 2026-12-15
area: spring
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [spring-boot, graceful-shutdown, kubernetes, docker, zero-downtime, deploy]
---

:::summary
Request rớt lúc deploy thường vì load balancer còn gửi khách tới một pod đang tắt, hoặc vì app thoát khi chưa làm xong. Chỗ đầu cần `preStop` chờ vài giây, chỗ sau Spring Boot lo được và từ bản 3.4 đã bật sẵn. Nhớ cộng hai khoảng chờ lại cho nhỏ hơn grace period, nếu không pod vẫn bị giết giữa chừng.
:::

Mười giờ sáng bạn deploy `order-api`. Bản mới không có lỗi gì, vậy mà dashboard vẫn nhảy lên vài cái 502 rồi thôi. Những request đó rơi ở pod cũ, trong khoảng nửa phút từ lúc nó được lệnh tắt tới lúc thoát hẳn. Pod cũ phải tắt theo thứ tự sau:

```mermaid
flowchart LR
  A["Gỡ khỏi load balancer"] --> B["Chờ vài giây<br/>preStop"]
  B --> C["SIGTERM: ngừng nhận,<br/>làm nốt request"]
  C --> D["Tắt việc nền,<br/>đóng pool"]
  D --> E["Thoát trước<br/>grace period"]
```

## preStop giữ pod chạy tới khi load balancer gỡ xong

**Cho pod chờ vài giây trước khi tắt, vì load balancer cần thời gian mới ngừng gửi request tới nó.**

Kubernetes báo container tắt và gỡ pod khỏi Service cùng một lúc. Việc gỡ mất vài giây mới lan ra hết các node và load balancer. Nếu app đã đóng cổng thì khách nhận 502.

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

- `preStop` chạy trước khi JVM nhận SIGTERM, nên trong 10 giây đó app vẫn phục vụ như thường.
- Đặt `maxUnavailable: 0` và `maxSurge: 1` để pod mới sẵn sàng rồi mới tới lượt pod cũ.
- `preStop.sleep` cần Kubernetes 1.30 trở lên. Cluster cũ hơn dùng `exec` gọi `sleep 10`, và image phải có sẵn lệnh đó.

## server.shutdown=graceful chờ request đang chạy xong

**Nhận SIGTERM, Spring Boot ngừng nhận request mới và chờ request đang chạy, nhưng chỉ chờ tới hết timeout bạn đặt.**

```properties
# mặc định từ Spring Boot 3.4
server.shutdown=graceful
# chờ request cũ tối đa 25 giây
spring.lifecycle.timeout-per-shutdown-phase=25s
```

- Dòng đầu chỉ cần khi bạn ở bản cũ hơn 3.4.
- Dòng thứ hai nên tự đặt. Mặc định là 30 giây, và tổng với `preStop` phải nhỏ hơn grace period.
- Readiness chuyển sang `REFUSING_TRAFFIC`. Quá 25 giây mà request chưa xong thì bị cắt.

Endpoint chạy lâu hơn thế, như xuất báo cáo hai phút, thì chuyển thành job nền cho khách hỏi kết quả sau. Kéo timeout lên hai phút làm lần deploy nào cũng chậm theo.

## await-termination chờ task @Async còn trong hàng đợi

**Mặc định, task `@Async` còn xếp hàng lúc tắt sẽ bị bỏ mà không có exception nào. Muốn chạy nốt thì bật `await-termination`.**

| Loại việc | Khi tắt |
| --- | --- |
| Task `@Async`, `@Scheduled` đang chạy | Từ Spring 6.1 (Boot 3.2), được chờ tới hết timeout ở trên |
| Task còn xếp hàng | Bị bỏ, trừ khi bật `spring.task.execution.shutdown.await-termination=true` và đặt `await-termination-period`, chẳng hạn 20 giây |
| Kafka listener | Làm xong batch đang cầm rồi dừng, nhưng vẫn nên chịu được việc đọc lại một message hai lần |
| Job chạy cả tiếng | Chia nhỏ và lưu lại đã làm tới đâu |

Khoảng chờ này cũng phải cộng vào tổng. Hàng đợi trong bộ nhớ vẫn mất khi máy sập, nên việc không được phép mất thì ghi xuống bảng hoặc gửi qua broker. Thứ tự tắt đầy đủ nằm ở [câu hỏi này](https://steelreed.com/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/).

## Docker Compose cần stop_grace_period và ENTRYPOINT dạng mảng

**Trên VPS, hãy chuyển Nginx sang bản mới trước, tăng thời gian chờ của Docker và để JVM nhận SIGTERM trực tiếp.**

1. Cho Nginx trỏ sang bản mới, rồi mới dừng container cũ. Bước này thay cho `preStop`.
2. Thêm `stop_grace_period: 40s` vào file compose, vì `docker stop` chỉ chờ 10 giây rồi giết.
3. Viết `ENTRYPOINT ["java", "-jar", "app.jar"]`.

Viết `ENTRYPOINT java -jar app.jar` thì Docker chạy qua `sh`. Với nhiều image, `sh` không chuyển tiếp SIGTERM nên mọi cấu hình ở trên thành vô ích. Container lần nào dừng cũng mất đúng 10 giây thì kiểm tra dòng này trước.

## k6 đo số request lỗi trong lúc rollout

**Gửi request đều bằng k6 trong lúc rollout. Kết quả cần thấy là 0 request lỗi.**

```bash
k6 run --vus 50 --duration 3m smoke.js &
kubectl rollout restart deployment/order-api
```

| Lỗi dồn vào lúc | Kiểm tra |
| --- | --- |
| Pod mới vừa lên | Readiness báo sẵn sàng quá sớm |
| Pod cũ tắt | `preStop` và grace period |

## Bài tập

### Bài 1: Pod cũ thỉnh thoảng thoát với exit code 137

Bạn đặt timeout của graceful shutdown là 30 giây và `preStop` 10 giây, còn lại để mặc định. Phần lớn lần deploy không có lỗi, nhưng thỉnh thoảng một pod cũ kết thúc với exit 137. Vì sao chỉ thỉnh thoảng, và bạn sửa con số nào?

::::deep[Lời giải Bài 1]
`terminationGracePeriodSeconds` mặc định là 30 giây, và đồng hồ chạy từ lúc `preStop` bắt đầu. Sau 10 giây `preStop`, app chỉ còn 20 giây chứ không được đủ 30. Bình thường request xong trong vài giây nên không ai để ý. Hôm nào có request kéo dài hơn 20 giây thì hết giờ, Kubernetes gửi SIGKILL và bạn thấy 137.

Tăng grace period lên khoảng 45 giây, hoặc giảm `timeout-per-shutdown-phase` cho tổng nằm dưới 30. Phía Kubernetes còn vài chỗ nữa để kiểm tra, xem [deploy không rơi request](https://steelreed.com/interview/devops/zero-downtime-rolling-update-graceful-shutdown/).
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| graceful shutdown | /ˈɡreɪsfl ˈʃʌtdaʊn/ | tắt app sau khi làm xong request đang chạy | "Graceful shutdown lets in-flight requests finish." |
| in-flight request | /ˌɪn ˈflaɪt rɪˈkwest/ | request đang được xử lý | "We drain in-flight requests before the JVM exits." |
| grace period | /ɡreɪs ˈpɪəriəd/ | thời gian chờ trước khi bị giết hẳn | "The grace period must cover preStop plus the shutdown phase." |
| drain | /dreɪn/ | ngừng nhận việc mới, làm nốt việc cũ | "The load balancer drains the old pod first." |
| rolling deploy | /ˈrəʊlɪŋ dɪˈplɔɪ/ | thay dần từng instance | "A rolling deploy should show zero errors under load." |
