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

Tin tuyển ghi: "Java, Spring Boot, PostgreSQL. Biết Docker, CI/CD, Kubernetes là lợi thế." Bạn viết Spring Boot ổn, còn Docker thì mới dùng để bật database trên máy mình. Nộp hay thôi?

Nộp được. Với vị trí backend, người hỏi biết bạn không phải DevOps. Nhưng app bạn viết ra phải chạy ở đâu đó, và họ muốn biết bạn có hình dung được chỗ đó không. Câu đầu tiên thường rất nhẹ: "Dự án gần nhất của em deploy thế nào?"

## Câu trả lời mẫu về cách deploy dự án

Đây là câu trả lời của một người mới đi làm:

> "Bọn em build image bằng Dockerfile hai tầng, tầng đầu có Maven, tầng sau chỉ có JRE. Đẩy code lên thì GitHub Actions chạy test, qua hết mới build image và đẩy lên registry. Server kéo image mới về rồi chạy lại bằng Docker Compose. Có lỗi thì em xem log của container trước, rồi tới Grafana."

Bốn câu này đi qua gần hết những gì tin tuyển ghi, và câu nào cũng là chuyện của dự án thật. Các câu hỏi sau sẽ dựa vào những gì bạn vừa kể, nên chỉ kể thứ mình giải thích được. Dự án của bạn chép file jar lên server bằng tay thì cứ nói vậy, thêm một câu về việc bạn muốn đổi gì. Người hỏi dễ nhận ra câu trả lời học thuộc.

## Câu hỏi phỏng vấn về Docker và Dockerfile

Docker bị hỏi nhiều nhất, và mở đầu hay là chuyện [container khác máy ảo ra sao](https://steelreed.com/interview/devops/container-vs-virtual-machine/). Trả lời gọn: image là gói chỉ đọc, container là một lần chạy của gói đó, và nó dùng chung nhân hệ điều hành với máy chủ nên nhẹ hơn máy ảo, đổi lại cách ly kém hơn.

Người mới thường được đưa cho [một Dockerfile Spring Boot](https://steelreed.com/interview/devops/dockerfile-spring-boot-best-practices/) và nhờ đọc từng dòng. Nếu bạn vừa kể Dockerfile hai tầng (multi-stage), họ dễ hỏi hai tầng để làm gì: tầng đầu cần Maven và JDK để build, tầng sau chỉ cần JRE để chạy, nên image nhỏ hơn. Giải thích được thêm layer nào hay đổi, layer nào nên đặt trước để build lại cho nhanh, là đã hơn mức thuộc lệnh.

Đi làm vài năm rồi thì hay gặp câu này: `docker stop` xong, mười giây sau app mới tắt và mấy request đang chạy bị rớt, vì sao? Đáp án nằm ở [cách viết CMD và ENTRYPOINT](https://steelreed.com/interview/devops/docker-cmd-vs-entrypoint-pid1/): viết dạng shell thì tín hiệu tắt đi tới shell, không tới Java. Cùng nhóm đó có chuyện [chạy bằng user thường và healthcheck](https://steelreed.com/interview/devops/docker-non-root-healthcheck/), và nếu bạn nói dùng Compose trên server thì đọc trước [danh sách cần soát](https://steelreed.com/interview/devops/docker-compose-production-checklist/).

## Câu hỏi phỏng vấn về CI/CD và rollback

Kể xong pipeline, bạn thường bị hỏi tiếp: "Bản mới lỗi thì sao?" Junior thường chỉ cần kể [các bước từ lúc đẩy code](https://steelreed.com/interview/devops/ci-cd-pipeline-stages-spring-boot/) và phân biệt được hai chữ hay lẫn: continuous delivery là lúc nào cũng có bản sẵn sàng, người bấm nút; continuous deployment là qua hết test thì tự ra luôn.

Với mid, họ muốn nghe bạn quay lại bản cũ bằng cách nào và mất bao lâu. Trả lời "em chạy lại image của bản trước" là đúng hướng. Rồi sẽ có câu nối: bản mới đã đổi cấu trúc bảng thì bản cũ còn chạy được không? Vì vậy migration nên viết sao cho bản cũ vẫn chạy được với cấu trúc bảng mới. Cách làm trên một server nhỏ có ở [blue/green và rollback với Docker Compose](https://steelreed.com/interview/devops/vps-docker-compose-blue-green-rollback/). Nếu dự án dùng GitHub Actions, xem thêm [một pipeline đầy đủ](https://steelreed.com/interview/devops/github-actions-spring-boot-pipeline/) và lý do [ghim action theo commit](https://steelreed.com/interview/devops/github-actions-pin-commit-sha/).

## Câu hỏi phỏng vấn về log và monitoring

Một câu hay gặp là: "Hai giờ sáng app chậm, em mở gì ra xem?" Câu này hỏi cả log lẫn monitoring, và người hỏi muốn nghe thứ tự bạn làm. Mở biểu đồ trước để biết chậm từ mấy giờ, chậm ở endpoint nào, lỗi có tăng không. Biết khoảng thời gian rồi mới sang log, tìm theo request id để xem chuyện gì xảy ra với một request cụ thể.

Junior nói được vậy, thêm chuyện Spring Boot đưa số liệu ra qua Actuator và Prometheus tới lấy theo chu kỳ, là đủ. Bạn cũng nên biết vì sao phải [gom log về một chỗ](https://steelreed.com/interview/devops/centralized-logging-elk-architecture/): có ba máy chạy cùng app thì không ai SSH vào từng máy để tìm một dòng.

Mid thì bị hỏi báo động theo cái gì. CPU 90% mà khách vẫn dùng bình thường thì không cần đánh thức ai, nên các team thường [báo theo tỉ lệ lỗi và độ trễ](https://steelreed.com/interview/devops/prometheus-grafana-slo-alerting/). Hai câu khác cũng hay ra: [gắn user id làm nhãn của metric thì sao](https://steelreed.com/interview/devops/prometheus-pull-model-cardinality/), và [log làm đầy ổ đĩa thì xử lý thế nào](https://steelreed.com/interview/devops/log-disk-full-journald-logrotate-docker/).

## Câu hỏi phỏng vấn về Kubernetes

Phần này thường chỉ bị hỏi khi tin tuyển có ghi Kubernetes, và phần lớn câu hỏi ở mức người dùng. Bạn cần nói được [Pod, Deployment, Service](https://steelreed.com/interview/devops/kubernetes-pod-deployment-service/) liên quan với nhau ra sao, và khi pod không lên thì gõ lệnh gì. Tập đọc `kubectl describe pod` với `kubectl logs --previous` trên vài [ca Pending, CrashLoopBackOff, ImagePullBackOff](https://steelreed.com/interview/devops/kubernetes-pod-pending-crashloop-imagepull-debug/) là có chuyện để kể.

Mid gặp thêm hai câu mà dân Java hay vấp. Một là [liveness và readiness](https://steelreed.com/interview/devops/kubernetes-readiness-liveness-probes/): đặt liveness kiểm cả database thì database chậm một chút là toàn bộ pod bị khởi động lại. Hai là [bộ nhớ cho JVM](https://steelreed.com/interview/devops/kubernetes-requests-limits-jvm-hpa/), vì heap chưa đầy mà pod vẫn bị giết do phần ngoài heap cũng tính vào giới hạn.

Chưa từng đụng Kubernetes thì nói thẳng, rồi kể thứ gần nhất bạn đã làm với Docker. Bịa ở chỗ này rất dễ lộ, vì câu tiếp theo luôn là "em kể cụ thể hơn đi".

## Thứ tự ôn DevOps khi còn một tuần

Ôn Docker trước, vì tin tuyển nào cũng hay ghi và câu hỏi khá cố định. Rồi viết ra giấy pipeline của chính dự án mình, tự hỏi "bước này hỏng thì sao" ở từng bước. Sau đó ôn log và monitoring. Kubernetes để cuối, chỉ khi tin tuyển nhắc tới. Các câu hỏi đã xếp từ dễ tới khó ở [phần phỏng vấn DevOps](https://steelreed.com/interview/devops/).
