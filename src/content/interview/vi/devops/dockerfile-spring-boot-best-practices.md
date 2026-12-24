---
status: hidden
title: "Viết Dockerfile cho Spring Boot thế nào cho image nhỏ, build nhanh và an toàn?"
level: mid
access: pro
order: 400
subtopic: docker
tags: [docker, spring-boot, image]
posts: [docker-cho-spring-boot]
related: [container-vs-virtual-machine, ci-cd-pipeline-stages-spring-boot, jvm-container-crashloop-oomkilled-debug, dockerfile-basics-instructions]
quiz:
  question: "Image Spring Boot dùng `ENTRYPOINT java -jar app.jar` (dạng shell). Khi Kubernetes dừng pod, chuyện gì xảy ra?"
  options:
    - "SIGTERM không tới JVM (shell là PID 1), JVM không tắt êm, bị SIGKILL"
    - "Container không khởi động được vì Kubernetes cấm dạng shell"
    - "JVM nhận SIGTERM hai lần nên tắt đột ngột giữa chừng request"
    - "Không sao: dạng shell và dạng exec xử lý tín hiệu giống hệt nhau"
  answer: 0
  why: "Dạng shell chạy qua `/bin/sh` làm PID 1, SIGTERM không tới JVM nên không graceful shutdown, hết grace period thì bị SIGKILL. Dạng exec cho JVM làm PID 1 và nhận tín hiệu trực tiếp."
  wrong:
    - "Kubernetes không cấm dạng shell; container vẫn chạy bình thường, lỗi chỉ lộ ra lúc dừng."
    - "Kubelet gửi SIGTERM một lần, và tín hiệu đó dừng ở shell chứ không tới JVM."
    - "Dạng shell chạy qua `/bin/sh -c` nên shell là PID 1; dạng exec thì JVM là PID 1 và nhận tín hiệu trực tiếp."
---

## Trả lời ngắn

Dùng **multi-stage build**: stage build có JDK và Maven, stage chạy **chỉ có JRE**; tách jar thành **lớp thư viện và lớp code** để đổi code chỉ build lại phần nhỏ. Chạy **không phải root**, `ENTRYPOINT` **dạng mảng**.

```mermaid
flowchart TD
  B["Stage build: JDK + Maven"] --> J["Fat jar"]
  J -->|"tách layer"| L["dependencies, loader,<br/>snapshot, application"]
  L --> R["Stage runtime: chỉ JRE"]
  R --> U["USER non-root<br/>ENTRYPOINT dạng exec"]
  U --> T["Tag theo commit SHA"]
```


**3 ý phải nói:**

1. JDK để build, JRE để chạy.
2. Thư viện trước, code sau.
3. Non-root, `ENTRYPOINT` dạng mảng.

## 1. Dockerfile mẫu

Giống xưởng đóng đồ gỗ: dụng cụ (JDK, Maven) để ở xưởng, chỉ giao cái bàn (JRE + app) cho khách.

```dockerfile
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -q dependency:go-offline          # cache thư viện trước khi chép code
COPY src src
RUN ./mvnw -q package -DskipTests && \
    java -Djarmode=tools -jar target/app.jar extract --layers --launcher --destination out
FROM eclipse-temurin:25-jre
RUN useradd -r -u 10001 app
WORKDIR /app
COPY --from=build /src/out/dependencies/ ./
COPY --from=build /src/out/spring-boot-loader/ ./
COPY --from=build /src/out/snapshot-dependencies/ ./
COPY --from=build /src/out/application/ ./
USER 10001
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "org.springframework.boot.loader.launch.JarLauncher"]
```

## 2. Vì sao từng quyết định?

- **Dạng mảng**: dạng shell chạy qua `/bin/sh` làm PID 1, SIGTERM không tới JVM, hết grace period thì bị SIGKILL.
- **Không root**: container bị chiếm quyền thì root là thảm hoạ.
- **Tag immutable** theo commit hoặc digest, không dùng `latest`.

## Câu hỏi nối tiếp

- **Image 900 MB, build 8 phút?** Thường do một stage có cả JDK và `.m2`; thêm `.dockerignore` và multi-stage.
- **Không viết Dockerfile được không?** `./mvnw spring-boot:build-image` hoặc Jib, tự tách lớp.
- **CI vẫn tải lại thư viện mỗi lần build?** Runner mới không có layer cache; đẩy cache lên registry bằng `docker buildx build --cache-to` / `--cache-from`.
- **Bẫy:** "Image nhỏ nhất luôn tốt nhất." Còn phải tính khả năng debug và chi phí vá lỗi bảo mật.
