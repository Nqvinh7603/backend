---
title: "Viết Dockerfile cho Spring Boot thế nào cho image nhỏ, build nhanh và an toàn?"
level: mid
access: pro
order: 110
tags: [docker, spring-boot, image]
posts: [docker-cho-spring-boot]
related: [container-vs-virtual-machine, build-once-promote-artifact, jvm-container-crashloop-oomkilled-debug]
---

## Trả lời ngắn

Dùng multi-stage build: stage build có JDK và Maven, stage runtime chỉ có JRE. Tách fat jar thành layer (dependencies, loader, snapshot, application) để mỗi lần đổi code chỉ build lại layer nhỏ nhất. Chạy bằng user không phải root, `ENTRYPOINT` dạng exec để JVM nhận SIGTERM, base image nhỏ (JRE slim hoặc distroless), và deploy theo tag bất biến (commit SHA hoặc digest) thay vì `latest`.

## Giải thích sâu

```dockerfile
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -q dependency:go-offline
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

### Từng quyết định

- **Thứ tự layer:** thứ ít đổi lên trước. Copy `pom.xml` và tải dependency trước `src` để cache. Image 900 MB, build 8 phút thường do một stage với JDK + `.m2` và copy cả repo trước khi build; thêm `.dockerignore` và BuildKit cache mount (`--mount=type=cache,target=/root/.m2`).
- **CMD vs ENTRYPOINT:** `ENTRYPOINT` là lệnh chính, `CMD` là tham số mặc định có thể ghi đè. Dạng shell (`ENTRYPOINT java -jar app.jar`) chạy qua `/bin/sh` làm PID 1, SIGTERM không tới JVM nên không tắt êm.
- **COPY vs ADD:** dùng `COPY`; `ADD` tự giải nén tar và tải URL, khó đoán.
- **Không root:** container thoát được ra host thì quyền root là thảm hoạ; Kubernetes có thể ép `runAsNonRoot`.
- **Alpine hay distroless:** Alpine dùng musl, từng gây khác biệt với JVM và DNS; distroless (glibc, không shell) nhỏ, ít CVE nhưng khó debug, dùng `kubectl debug` với ephemeral container.

## Mẹo trả lời / Câu hỏi nối tiếp

- `latest` không cho biết đang chạy bản nào, rollback không có điểm tựa, `IfNotPresent` có thể dùng image cũ trên node.
- Thay thế không cần Dockerfile: `./mvnw spring-boot:build-image` (Buildpacks) hoặc Jib, tự tách layer.
- Ý ghi điểm: dùng jlink tạo JRE tối giản hoặc CDS/AOT cache để giảm thời gian khởi động.
- **Hiểu lầm thường gặp:** image nhỏ nhất luôn tốt nhất; còn cần cân nhắc khả năng debug, tương thích libc và chi phí vá CVE.
