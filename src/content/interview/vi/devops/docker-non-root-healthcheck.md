---
status: hidden
title: "Vì sao không chạy container bằng root? HEALTHCHECK của Docker dùng khi nào, khác probe Kubernetes ra sao?"
level: mid
access: pro
order: 410
subtopic: docker
tier: extended
tags: [docker, security, healthcheck, kubernetes]
posts: [docker-cho-spring-boot]
related: [dockerfile-spring-boot-best-practices, kubernetes-readiness-liveness-probes, docker-compose-when-to-use]
quiz:
  question: "Image có `HEALTHCHECK` gọi `/actuator/health`. Deploy lên Kubernetes không khai báo probe nào. Pod treo thì sao?"
  options:
    - "Không ai restart: Kubernetes bỏ qua HEALTHCHECK, phải khai báo probe"
    - "Kubernetes đọc HEALTHCHECK và restart pod sau 3 lần lỗi"
    - "Docker trong node tự restart container nên vẫn an toàn"
    - "Pod bị gỡ khỏi Service nhưng không bị restart"
  answer: 0
  why: "Kubernetes chỉ dùng liveness, readiness, startup probe khai báo trong manifest; HEALTHCHECK trong image bị bỏ qua. Không có probe thì pod treo vẫn `Running` và vẫn nhận traffic."
  wrong:
    - "Kubernetes không đọc HEALTHCHECK trong image. Nó chỉ chạy probe khai báo trong manifest."
    - "Kubelet quản container qua container runtime và không dùng HEALTHCHECK. Docker thường cũng chỉ đánh dấu `unhealthy`, không restart."
    - "Gỡ pod khỏi Service là việc của readiness probe. Không khai báo probe thì pod treo vẫn nhận traffic."
---

## Trả lời ngắn

Chạy root thì kẻ chiếm được app có luôn root trong container, dễ thoát ra node hơn. HEALTHCHECK dành cho Docker và Compose; Kubernetes bỏ qua nó, dùng probe.

```mermaid
flowchart TD
  H["HEALTHCHECK trong image"] --> D["docker ps: healthy"]
  H --> C["Compose: depends_on<br/>service_healthy"]
  H -.->|"bỏ qua"| K["Kubernetes"]
  K --> P["liveness / readiness<br/>trong manifest"]
```

**3 ý phải nói:**

1. `USER` thường, cổng 8080.
2. Kubernetes thêm `runAsNonRoot`.
3. HEALTHCHECK cho Compose, probe cho Kubernetes.

## 1. Khai `USER` trong Dockerfile

`docker run --rm --entrypoint id my-app` in ra `uid=0(root)` nếu cả Dockerfile lẫn base image đều không khai `USER`. Khi app có lỗ hổng cho chạy lệnh tuỳ ý, lệnh đó chạy bằng root. Nếu kernel có lỗi hoặc ai đó mount nhầm thư mục của máy, root trong container có thể thành root trên node.

```dockerfile
RUN useradd --uid 10001 --no-create-home app
# dùng số, Kubernetes kiểm được
USER 10001
# cổng từ 1024 trở lên: user thường nghe được ở mọi runtime
EXPOSE 8080
```

Đặt các dòng này sau những bước cần root như cài gói. File app chỉ cần user `10001` đọc được.

## 2. `runAsNonRoot` chặn image chạy root trên Kubernetes

Dockerfile có thể bị sửa sai, nên khai thêm ở manifest để cluster tự kiểm:

```yaml
securityContext:
  runAsNonRoot: true               # image chạy root thì pod không start
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true     # cần ghi thì mount emptyDir vào /tmp
  capabilities: { drop: ["ALL"] }
```

Image chạy root sẽ dừng ở trạng thái `CreateContainerConfigError`. `USER` viết bằng tên cũng bị từ chối, vì kubelet không biết tên đó có phải root không.

## 3. HEALTHCHECK cho Compose, probe cho Kubernetes

Trong Compose, app khai `depends_on` với `condition: service_healthy` để chờ Postgres qua healthcheck rồi mới chạy. Lên Kubernetes, bạn phải khai liveness và readiness probe trong manifest, nếu không pod treo vẫn nhận traffic.

Image distroless không có shell hay curl, nên lệnh HEALTHCHECK phải gọi một chương trình có sẵn trong image.

## Câu hỏi nối tiếp

- **`readOnlyRootFilesystem` làm Spring Boot lỗi?** Tomcat cần ghi `/tmp`; mount `emptyDir` vào đó.
- **Ép cả cluster chạy non-root?** Pod Security Admission mức `restricted` cho từng namespace.
- **Bẫy:** Tin rằng Docker sẽ restart container `unhealthy`. Docker và Compose chỉ đổi trạng thái; Swarm hoặc liveness probe của Kubernetes mới thay container.
