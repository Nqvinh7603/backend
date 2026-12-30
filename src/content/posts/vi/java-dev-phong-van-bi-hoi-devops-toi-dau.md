---
title: "Java dev đi phỏng vấn bị hỏi DevOps tới đâu: Docker, CI/CD, log, monitoring, Kubernetes"
description: "JD backend Java giờ hay ghi thêm Docker, CI/CD, ELK, Grafana, Kubernetes. Mỗi mục: junior thường bị hỏi gì, mid bị hỏi gì, và câu trả lời ngắn đủ qua vòng kỹ thuật. Không cần thành DevOps, chỉ cần nói được app của mình chạy, ra bản và hỏng thế nào."
date: 2026-12-18
area: devops-tooling
level: junior
access: free
kind: practice
series: backend-advanced
coverIcon: "lucide:container"
tags: [interview, devops, docker, ci-cd, kubernetes, logging, monitoring]
---

:::summary
Phần DevOps trong buổi phỏng vấn backend Java thường xoay quanh chính dự án của bạn: nó chạy ở đâu, ra bản thế nào, hỏng thì xem gì. Junior kể được đường đi đó là ổn. Mid bị hỏi thêm những chỗ dễ gãy: tắt app có rớt request không, quay lại bản cũ ra sao, cảnh báo theo số nào.
:::

Tin tuyển ghi: "Java, Spring Boot, PostgreSQL. Biết Docker, CI/CD, Kubernetes là lợi thế." Bạn viết Spring Boot ổn, còn Docker thì mới dùng để bật database trên máy mình. Vẫn nộp được, vì người hỏi biết bạn không phải DevOps, họ chỉ muốn biết bạn có hình dung được app của mình chạy ở đâu. Câu đầu tiên thường là: "Dự án gần nhất của em deploy thế nào?"

## Câu trả lời mẫu về cách deploy dự án

**Kể cách deploy của dự án thật trong vài câu, và chỉ kể thứ mình giải thích được, vì câu hỏi sau sẽ dựa vào đó.**

> "Bọn em build image bằng Dockerfile hai tầng, tầng đầu có Maven, tầng sau chỉ có JRE. Đẩy code lên thì GitHub Actions chạy test, qua hết mới build image và đẩy lên registry. Server kéo image mới về rồi chạy lại bằng Docker Compose. Có lỗi thì em xem log của container trước, rồi tới Grafana."

Dự án của bạn chép file jar lên server bằng tay thì cứ nói vậy, thêm một câu về việc bạn muốn đổi gì. Người hỏi dễ nhận ra câu trả lời học thuộc.

## Câu hỏi phỏng vấn về Docker và Dockerfile

**Docker bị hỏi nhiều nhất. Junior giải thích được từng dòng Dockerfile, người đi làm vài năm giải thích được lúc container tắt.**

| Câu hỏi | Ý cần nói |
| --- | --- |
| [Container khác máy ảo ra sao](https://steelreed.com/interview/devops/container-vs-virtual-machine/) | Image là gói chỉ đọc, container là một lần chạy của nó. Dùng chung nhân hệ điều hành với máy chủ nên nhẹ hơn, cách ly kém hơn |
| [Đọc một Dockerfile Spring Boot](https://steelreed.com/interview/devops/dockerfile-spring-boot-best-practices/) | Tầng đầu cần Maven và JDK để build, tầng sau chỉ cần JRE nên image nhỏ hơn. Nói thêm layer nào đặt trước để build lại nhanh |
| [`docker stop` xong mười giây app mới tắt, request bị rớt](https://steelreed.com/interview/devops/docker-cmd-vs-entrypoint-pid1/) | `CMD`, `ENTRYPOINT` viết dạng shell thì tín hiệu tắt đi tới shell, không tới Java |

Nên đọc thêm [chạy bằng user thường và healthcheck](https://steelreed.com/interview/devops/docker-non-root-healthcheck/). Nếu bạn nói dùng Compose trên server thì đọc trước [danh sách cần soát](https://steelreed.com/interview/devops/docker-compose-production-checklist/).

## Câu hỏi phỏng vấn về CI/CD và rollback

**Kể xong pipeline, bạn thường bị hỏi "bản mới lỗi thì sao", nên hãy chuẩn bị cách quay lại bản cũ.**

- Junior: kể [các bước từ lúc đẩy code](https://steelreed.com/interview/devops/ci-cd-pipeline-stages-spring-boot/). Continuous delivery là luôn có bản sẵn sàng, người bấm nút. Continuous deployment là qua hết test thì tự ra.
- Mid: chạy lại image của bản trước, và nói được mất bao lâu. Migration phải viết sao cho bản cũ vẫn chạy với cấu trúc bảng mới. Xem [blue/green và rollback với Docker Compose](https://steelreed.com/interview/devops/vps-docker-compose-blue-green-rollback/).
- Dùng GitHub Actions: xem [một pipeline đầy đủ](https://steelreed.com/interview/devops/github-actions-spring-boot-pipeline/) và lý do [ghim action theo commit](https://steelreed.com/interview/devops/github-actions-pin-commit-sha/).

## Câu hỏi phỏng vấn về log và monitoring

**Với câu "hai giờ sáng app chậm, em mở gì ra xem", người hỏi muốn nghe thứ tự: biểu đồ trước, log sau.**

1. Mở biểu đồ: chậm từ mấy giờ, ở endpoint nào, lỗi có tăng không.
2. Có khoảng thời gian rồi thì sang log, tìm theo request id.

Junior nên biết thêm Spring Boot đưa số liệu ra qua Actuator, Prometheus tới lấy theo chu kỳ, và vì sao phải [gom log về một chỗ](https://steelreed.com/interview/devops/centralized-logging-elk-architecture/): có ba máy thì không ai SSH vào từng máy tìm một dòng.

Mid hay bị hỏi thêm:

- Báo động theo cái gì: [tỉ lệ lỗi và độ trễ](https://steelreed.com/interview/devops/prometheus-grafana-slo-alerting/). CPU 90% mà khách vẫn dùng bình thường thì không cần đánh thức ai.
- [Gắn user id làm nhãn của metric thì sao](https://steelreed.com/interview/devops/prometheus-pull-model-cardinality/).
- [Log làm đầy ổ đĩa thì xử lý thế nào](https://steelreed.com/interview/devops/log-disk-full-journald-logrotate-docker/).

## Câu hỏi phỏng vấn về Kubernetes

**Kubernetes thường chỉ bị hỏi khi tin tuyển có ghi, và phần lớn câu hỏi ở mức người dùng.**

| Mức | Cần nói được |
| --- | --- |
| Junior | [Pod, Deployment, Service](https://steelreed.com/interview/devops/kubernetes-pod-deployment-service/) liên quan ra sao |
| Junior | Pod không lên thì gõ `kubectl describe pod`, `kubectl logs --previous`. Tập trên [ca Pending, CrashLoopBackOff, ImagePullBackOff](https://steelreed.com/interview/devops/kubernetes-pod-pending-crashloop-imagepull-debug/) |
| Mid | [Liveness và readiness](https://steelreed.com/interview/devops/kubernetes-readiness-liveness-probes/): liveness kiểm cả database thì database chậm một chút là mọi pod bị khởi động lại |
| Mid | [Bộ nhớ cho JVM](https://steelreed.com/interview/devops/kubernetes-requests-limits-jvm-hpa/): heap chưa đầy pod vẫn bị giết, vì phần ngoài heap cũng tính vào giới hạn |

Chưa từng đụng Kubernetes thì nói thẳng, rồi kể thứ gần nhất đã làm với Docker. Bịa rất dễ lộ, vì câu tiếp theo luôn là "em kể cụ thể hơn đi".

## Thứ tự ôn DevOps khi còn một tuần

**Ôn Docker trước vì tin tuyển nào cũng hay ghi và câu hỏi khá cố định. Kubernetes để cuối.**

1. Docker.
2. Viết ra giấy pipeline của dự án mình, ở từng bước tự hỏi "bước này hỏng thì sao".
3. Log và monitoring.
4. Kubernetes, chỉ khi tin tuyển nhắc tới.

Các câu hỏi đã xếp từ dễ tới khó ở [phần phỏng vấn DevOps](https://steelreed.com/interview/devops/).
