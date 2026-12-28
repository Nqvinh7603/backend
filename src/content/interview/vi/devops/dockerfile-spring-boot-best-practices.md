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

Dùng multi-stage build: stage đầu có JDK và Maven để build, stage sau chỉ có JRE để chạy. Tách jar thành layer thư viện và layer code, để sửa code chỉ phải đẩy phần nhỏ.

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

## 1. Multi-stage build và tách layer cho jar

Đổi một dòng trong `src` rồi build lại với file này. Bước `go-offline` nằm trước `COPY src` nên lấy từ cache, Maven không tải lại thư viện. Sang stage sau, layer `dependencies` cũng y như cũ, chỉ `application` là mới, nên push và pull đều nhẹ.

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

JDK, Maven và mã nguồn ở lại stage `build`, image cuối không có chúng.

## 2. Nhận SIGTERM đúng cách và chạy non-root

Khi Kubernetes dừng pod, kubelet gửi SIGTERM cho PID 1. Với `ENTRYPOINT` dạng mảng, PID 1 là JVM, Spring Boot nhận được và làm nốt request đang dở. Viết dạng shell thì PID 1 là `/bin/sh`, tín hiệu không tới JVM, hết grace period là SIGKILL cắt ngang.

`USER 10001` để ai chiếm được app cũng không có sẵn quyền root trong container. Image thì gắn tag theo commit SHA, nhìn pod là biết đang chạy code nào và rollback đúng bản đó.

## Câu hỏi nối tiếp

- **Image 900 MB, build 8 phút?** Thường do một stage có cả JDK và `.m2`; thêm `.dockerignore` và multi-stage.
- **Không viết Dockerfile được không?** `./mvnw spring-boot:build-image` hoặc Jib, tự tách layer.
- **CI vẫn tải lại thư viện mỗi lần build?** Runner mới không có layer cache; đẩy cache lên registry bằng `docker buildx build --cache-to` / `--cache-from`.
- **Bẫy:** Chọn image nền chỉ vì nhỏ nhất, tới lúc có sự cố mới thấy trong đó không có shell để vào xem. Tính cả chuyện gỡ lỗi và vá bảo mật.
