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

Mười giờ sáng bạn deploy `order-api`. Kubernetes thay lần lượt từng pod, bản mới không có lỗi gì, vậy mà dashboard vẫn nhảy lên vài cái 502 rồi thôi. Lần deploy trước cũng thế. Lỗi ít và tự hết nên chẳng ai mở ticket, nhưng một trong số đó có thể là người vừa bấm thanh toán.

Bản mới không liên quan. Những request đó rơi ở pod cũ, trong khoảng nửa phút từ lúc nó được lệnh tắt tới lúc thoát hẳn. Muốn không mất request nào thì pod cũ phải tắt theo đúng thứ tự sau:

```mermaid
flowchart LR
  A["Gỡ khỏi load balancer"] --> B["Chờ vài giây<br/>preStop"]
  B --> C["SIGTERM: ngừng nhận,<br/>làm nốt request"]
  C --> D["Tắt việc nền,<br/>đóng pool"]
  D --> E["Thoát trước<br/>grace period"]
```

## preStop giữ pod chạy tới khi load balancer gỡ xong

Lúc xoá pod, Kubernetes làm hai việc cùng một lúc: báo cho container biết phải tắt, và gỡ pod khỏi Service. Việc gỡ thì phải lan ra từng node, từng load balancer, mất vài giây. Trong vài giây ấy request mới vẫn được gửi tới. Nếu app đã đóng cổng thì kết nối bị từ chối, và khách nhận 502.

Cách sửa là cho pod chờ thêm một lúc rồi mới tắt. `preStop` chạy trước khi JVM nhận SIGTERM, nên trong 10 giây đó app vẫn phục vụ như thường, đủ để các node và load balancer gỡ địa chỉ của pod.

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

Rollout thì đặt `maxUnavailable: 0` và `maxSurge: 1`, để pod mới sẵn sàng rồi mới tới lượt pod cũ. `preStop.sleep` cần Kubernetes 1.30 trở lên. Cluster cũ hơn phải dùng `exec` gọi lệnh `sleep 10`, và image của bạn phải có sẵn lệnh đó.

## server.shutdown=graceful chờ request đang chạy xong

Hết 10 giây, JVM nhận SIGTERM. Spring Boot đổi trạng thái readiness sang `REFUSING_TRAFFIC`, web server ngừng nhận request mới rồi chờ những request đang chạy.

```properties
# mặc định từ Spring Boot 3.4
server.shutdown=graceful
# chờ request cũ tối đa 25 giây
spring.lifecycle.timeout-per-shutdown-phase=25s
```

Dòng đầu chỉ cần khi bạn còn ở bản cũ hơn 3.4. Dòng thứ hai thì nên tự đặt, vì mặc định là 30 giây và con số này phải khớp với phần sau. Quá 25 giây mà request chưa xong thì nó bị cắt. Có endpoint chạy lâu hơn thế, như xuất báo cáo hai phút, thì chuyển nó thành job nền cho khách hỏi kết quả sau. Kéo timeout lên hai phút chỉ làm lần deploy nào cũng chậm theo.

## await-termination chờ task @Async còn trong hàng đợi

Người dùng đặt hàng xong, app trả 200, còn email xác nhận được đẩy sang `@Async`. Lúc tắt, `@Async` và `@Scheduled` có cách xử lý riêng. Từ Spring 6.1 (Boot 3.2), task đang chạy được chờ tới hết timeout ở trên. Task còn xếp hàng thì bị bỏ, không có exception nào báo cho bạn. Muốn chạy nốt cả hàng đợi thì bật `spring.task.execution.shutdown.await-termination=true` và cho nó một khoảng `await-termination-period`, chẳng hạn 20 giây. Khoảng chờ này cũng phải cộng vào tổng.

Dù vậy hàng đợi trong bộ nhớ vẫn mất khi máy sập, nên việc nào không được phép mất thì ghi xuống bảng hoặc gửi qua broker. Kafka listener làm xong batch đang cầm rồi mới dừng, nhưng bạn vẫn nên viết sao cho đọc lại một message hai lần cũng không sao. Job chạy cả tiếng thì không thể đặt timeout đủ dài để chờ, hãy chia nhỏ nó và lưu lại đã làm tới đâu. Thứ tự tắt đầy đủ nằm ở [câu hỏi này](https://steelreed.com/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/).

## Docker Compose cần stop_grace_period và ENTRYPOINT dạng mảng

Trên một VPS không có `preStop`, bạn tự làm bước đó: cho Nginx trỏ sang bản mới trước, rồi mới dừng container cũ. `docker stop` chỉ chờ 10 giây rồi giết, nên thêm `stop_grace_period: 40s` vào file compose.

Có một lỗi hay gặp làm mọi cấu hình ở trên thành vô ích. Viết `ENTRYPOINT java -jar app.jar` thì Docker chạy nó qua `sh`. Với nhiều image, `sh` nhận SIGTERM mà không chuyển tiếp, nên JVM không biết mình sắp bị tắt. Viết dạng mảng, `ENTRYPOINT ["java", "-jar", "app.jar"]`, thì tín hiệu tới thẳng JVM. Thấy container lần nào dừng cũng mất đúng 10 giây thì kiểm tra dòng này trước tiên.

## k6 đo số request lỗi trong lúc rollout

Cấu hình xong vẫn phải đo mới biết có hiệu quả không. Dùng k6 gửi request đều vào service rồi rollout ngay trong lúc đó:

```bash
k6 run --vus 50 --duration 3m smoke.js &
kubectl rollout restart deployment/order-api
```

Kết quả cần thấy là 0 request lỗi. Vẫn còn lỗi thì so giờ của chúng với giờ các pod. Lỗi dồn vào lúc pod mới vừa lên nghĩa là readiness báo sẵn sàng quá sớm. Lỗi rơi vào lúc pod cũ tắt thì quay lại `preStop` và grace period.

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
