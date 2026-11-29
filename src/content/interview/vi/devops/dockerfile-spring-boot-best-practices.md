---
title: "Viết Dockerfile cho Spring Boot thế nào cho image nhỏ, build nhanh và an toàn?"
level: mid
access: pro
order: 290
subtopic: docker
tags: [docker, spring-boot, image]
posts: [docker-cho-spring-boot]
related: [container-vs-virtual-machine, ci-cd-pipeline-stages-spring-boot, jvm-container-crashloop-oomkilled-debug, dockerfile-basics-instructions]
---

## Trả lời ngắn

Dùng **multi-stage build**: stage build có JDK và Maven, stage runtime **chỉ có JRE**. Tách fat jar thành **layer** (dependencies, loader, snapshot, application) để đổi code chỉ build lại layer nhỏ nhất. Chạy bằng **user không phải root**, `ENTRYPOINT` **dạng exec** để JVM nhận SIGTERM, base image nhỏ, deploy theo **tag bất biến** (commit SHA hoặc digest) thay vì `latest`.

## 1. Dockerfile mẫu

```dockerfile
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -q dependency:go-offline          # cache dependency trước khi copy src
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

- **Thứ tự layer**: thứ ít đổi lên trước; copy `pom.xml` và tải dependency trước `src` để cache.
- **ENTRYPOINT dạng exec**: dạng shell chạy qua `/bin/sh` làm PID 1, SIGTERM không tới JVM nên không tắt êm. `CMD` chỉ là tham số mặc định ghi đè được.
- **COPY thay ADD**: `ADD` tự giải nén tar và tải URL, khó đoán.
- **Không root**: container thoát ra host thì root là thảm hoạ; Kubernetes ép được `runAsNonRoot`.

## 3. Image 900 MB, build 8 phút: sửa gì?

- Thường do **một stage** với JDK + `.m2`, và **copy cả repo trước khi build**.
- Thêm **`.dockerignore`**, multi-stage, và BuildKit cache mount: `--mount=type=cache,target=/root/.m2`.

## 4. Alpine hay distroless?

| | Alpine | Distroless |
|---|---|---|
| libc | musl (từng gây khác biệt với JVM, DNS) | glibc |
| Shell | Có | Không |
| CVE, kích thước | Nhỏ | Nhỏ, ít CVE |
| Debug | Dễ | Khó: dùng `kubectl debug` với ephemeral container |

## Tóm tắt

- Multi-stage: JDK để build, JRE để chạy.
- Layer theo mức độ thay đổi, dependency trước code.
- Non-root, ENTRYPOINT dạng exec.
- Tag bất biến theo SHA/digest, không `latest`.

## Câu hỏi nối tiếp

- **Vì sao tránh `latest`?** Không biết đang chạy bản nào, rollback không có điểm tựa, `IfNotPresent` có thể dùng image cũ trên node.
- **Không viết Dockerfile được không?** `./mvnw spring-boot:build-image` (Buildpacks) hoặc Jib, tự tách layer.
- **Bẫy:** "Image nhỏ nhất luôn tốt nhất." Còn khả năng debug, tương thích libc và chi phí vá CVE.

::::deep[Giảm thời gian khởi động]
**jlink** tạo JRE chỉ gồm module ứng dụng cần, giảm kích thước image. **CDS / AOT cache** (Class Data Sharing; trên Java 25 có AOT cache từ JEP 483/514/515) lưu sẵn class đã nạp và profile từ một lần chạy huấn luyện, giảm đáng kể thời gian khởi động. Spring Boot hỗ trợ tạo CDS archive bằng `-Dspring.context.exit=onRefresh` trong lúc build image.
::::
