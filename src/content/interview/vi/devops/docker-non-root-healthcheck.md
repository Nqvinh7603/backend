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

Chạy **root** thì app bị chiếm là kẻ tấn công có root, gần hơn một bước tới node; hãy dùng **user thường**. **HEALTHCHECK** chỉ dùng cho Docker, Compose; Kubernetes **bỏ qua** nó, dùng **probe**.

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

## 1. Chạy non-root thế nào?

Giống phát thẻ nhân viên thay vì chìa khoá tổng: mất thẻ thì chỉ mở được vài phòng.

```dockerfile
RUN useradd --uid 10001 --no-create-home app
# dùng số, Kubernetes kiểm được
USER 10001
# cổng từ 1024 trở lên: user thường nghe được ở mọi runtime
EXPOSE 8080
```

## 2. Kubernetes khoá thêm gì?

`securityContext` (cấu hình bảo mật của pod) chặn pod chạy sai ngay lúc start.

```yaml
securityContext:
  runAsNonRoot: true               # image chạy root thì pod không start
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true     # cần ghi thì mount emptyDir vào /tmp
  capabilities: { drop: ["ALL"] }
```

## 3. Khi nào cần HEALTHCHECK?

Khi chạy bằng **Docker Compose**: `depends_on` với `condition: service_healthy` chờ Postgres sẵn sàng mới start app. Image distroless (không shell, không curl) thì lệnh kiểm phải là chương trình có sẵn trong image.

## Câu hỏi nối tiếp

- **`readOnlyRootFilesystem` làm Spring Boot lỗi?** Tomcat cần ghi `/tmp`; mount `emptyDir` vào đó.
- **Ép cả cluster chạy non-root?** Pod Security Admission mức `restricted` cho namespace.
- **Container `unhealthy` thì Docker có restart không?** Không: Docker và Compose chỉ đổi trạng thái. Swarm, hoặc probe của Kubernetes, mới thay container.
- **Bẫy:** "Container đã cô lập nên root bên trong vô hại." Lỗi kernel hay mount sai là root trong container thành root trên node.
