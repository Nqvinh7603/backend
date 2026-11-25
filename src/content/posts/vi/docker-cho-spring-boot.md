---
title: "Docker cho Spring Boot: image, Dockerfile nhiều stage, JVM trong container và Compose"
description: "Container là gì (namespace, cgroup), layer và cache khi build, Dockerfile nhiều stage với layered jar, chọn base image, memory của JVM, non-root, PID 1 và graceful shutdown, healthcheck, Docker Compose cho máy dev và quét lỗ hổng image."
date: 2026-11-18
area: devops-tooling
level: mid
kind: practice
series: backend-advanced
tags: [docker, container, dockerfile, spring-boot, docker-compose, jvm]
---

Phỏng vấn hay hỏi những chỗ container Java hay hỏng: image 1 GB build 8 phút, pod bị `OOMKilled`, request bị cắt mỗi lần deploy. Bài này đi từ container là gì tới một Dockerfile production cho Spring Boot và một `compose.yaml` cho máy dev. Phần kernel có ở bài [hệ điều hành](/posts/he-dieu-hanh-kernel-process-thread) và [bộ nhớ ảo và JVM](/posts/bo-nho-ao-page-cache-va-jvm).

:::summary
- Container là **process thường** của Linux: namespace che tầm nhìn, cgroup giới hạn tài nguyên, chung kernel host.
- Image là chồng layer chỉ đọc; thứ ít đổi (JRE, dependency) đặt trước, code sau.
- Build ở stage riêng, tách jar bằng `extract --layers`: sửa code chỉ đẩy layer vài KB thay vì fat jar 22 MB.
- Base image mặc định: JRE trên Debian/Ubuntu; distroless không có shell; Alpine dùng musl.
- JVM: đặt `-XX:MaxRAMPercentage` (thường 75) thay vì `-Xmx` cứng; `OOMKilled` (137) là kernel giết.
- Bẫy số 1: `ENTRYPOINT` dạng shell làm Java không nhận SIGTERM, deploy cắt request.

**Hình dung:** container giống một phòng khách sạn: chung toà nhà (kernel), nhưng khoá riêng, đồng hồ điện riêng, chỉ thấy đồ của mình.
:::

::::sheet
### Container là gì
Container là **process thường** của Linux, dùng chung kernel với host. Kernel che tầm nhìn bằng **namespace** và giới hạn tài nguyên bằng **cgroup**, nên khởi động trong mili giây.

| Cơ chế | Làm gì | Ví dụ |
| --- | --- | --- |
| Namespace | Cô lập thứ process thấy | `pid`, `net`, `mnt` riêng |
| Cgroup | Giới hạn và đếm tài nguyên | `memory.max`, `cpu.max` |
| Máy ảo | Kernel riêng, cô lập mạnh hơn | Tốn RAM, khởi động chậm |

### Layer và thứ tự lệnh
Mỗi `RUN`, `COPY` tạo một **layer** chỉ đọc. Một layer đổi thì mọi layer sau build lại, nên thứ **ít đổi** đứng trước.

- `COPY pom.xml` rồi `dependency:go-offline` trước
- `COPY src` sau cùng: sửa code không tải lại dependency
- `--mount=type=cache,target=/root/.m2` giữ kho Maven
- `.dockerignore` loại `target/`, `.git`

### Dockerfile nhiều stage
Stage build có JDK và Maven; stage chạy chỉ có **JRE** và jar đã tách bằng `extract --layers`. Sửa code chỉ đẩy layer `application` 4 KB thay vì 21 MB dependency.

```dockerfile
FROM eclipse-temurin:21-jdk AS build
# ... mvnw package + extract --layers
FROM eclipse-temurin:21-jre
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/application/ ./
USER app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
ENTRYPOINT ["java", "-jar", "app.jar"]
```

### Chọn base image
Base image quyết định kích thước, số lỗ hổng phải vá và cách debug. Mặc định an toàn là **JRE trên Debian/Ubuntu**.

| Base image | Kích thước | Lưu ý |
| --- | --- | --- |
| `21-jre` | 116 MB | glibc, mặc định an toàn |
| `21-jre-alpine` | 74 MB | musl: lỗi thư viện native, DNS |
| distroless | Gần Alpine | glibc, không có shell |

### Memory của JVM trong container
JVM đọc limit từ cgroup, mặc định lấy 25% làm heap. Đặt **`MaxRAMPercentage=75`** để chừa chỗ cho metaspace, thread stack, direct buffer.

- Đặt cờ qua `JAVA_TOOL_OPTIONS`, không cần shell
- `-XX:+ExitOnOutOfMemoryError` để chết hẳn rồi khởi động lại
- `OOMKilled` (137): kernel giết vì RSS vượt limit
- `-Xmx` bằng đúng limit: pod restart theo chu kỳ

### Tắt êm khi deploy
Docker và Kubernetes gửi **SIGTERM** tới PID 1, chờ rồi SIGKILL. `ENTRYPOINT` dạng **exec** để Java là PID 1; bật `server.shutdown=graceful`.

```mermaid
flowchart TD
  A["docker stop / rollout"] --> B["SIGTERM tới PID 1"]
  B -->|"dạng shell"| C["sh nuốt signal"]
  C --> D["SIGKILL: cắt request"]
  B -->|"dạng exec"| E["Java nhận SIGTERM"]
  E --> F["Xong request, từ chối request mới"]
```

### Ghi nhớ
- Container chung kernel host: namespace cô lập, cgroup giới hạn.
- Thứ ít đổi đặt trước, code đặt sau cùng.
- Production: JRE, non-root, `ENTRYPOINT` dạng exec.
- Deploy theo tag bất biến hoặc digest, không dùng `latest`.
### Điểm phỏng vấn
- Container khác máy ảo? → Chung kernel host, cô lập bằng namespace và cgroup.
- Vì sao image build chậm? → `COPY` code trước dependency, cache vỡ mỗi lần.
- `OOMKilled` khác `OutOfMemoryError`? → Kernel giết vì RSS, khác JVM báo heap đầy.
### Lỗi thường gặp
- `ENTRYPOINT` dạng shell: Java không nhận SIGTERM, deploy cắt request.
- `HEALTHCHECK` gọi `curl` trong image không có `curl`.
- Gọi `localhost` thay vì tên service trong Docker Compose.
::::

## 1. Container là gì: process bị cô lập, không phải máy ảo

**Ý chính:** kernel cho process một thế giới riêng bằng **namespace** và giới hạn CPU, RAM bằng **cgroup**; không có kernel thứ hai.

| Namespace | Process trong container thấy gì riêng |
| --- | --- |
| `pid` | cây process riêng, ứng dụng là PID 1 |
| `net` | card mạng, IP, port, bảng route riêng |
| `mnt` | cây thư mục riêng (file system của image) |
| `user` | UID riêng (root trong container có thể là user thường ngoài host) |

Cgroup giới hạn và đếm tài nguyên cả nhóm: `memory.max`, `cpu.max`, `pids.max`.

```mermaid
flowchart LR
  subgraph VM["Máy ảo"]
    H1[Hypervisor] --> G1[Kernel khách A] --> A1[JVM A]
    H1 --> G2[Kernel khách B] --> B1[JVM B]
  end
  subgraph CT["Container"]
    K[Một kernel Linux của host] --> C1["JVM A (namespace + cgroup)"]
    K --> C2["JVM B (namespace + cgroup)"]
  end
```

:::tradeoff[Container hay máy ảo]{level=mid}
| | Container | Máy ảo |
| --- | --- | --- |
| Được | Nhẹ, khởi động nhanh, nhiều container một host | Kernel riêng, ranh giới bảo mật mạnh |
| Mất | Cô lập yếu hơn: `--privileged`, mount `docker.sock` có thể thoát ra host | Tốn RAM, khởi động chậm |

Thực tế dùng cả hai: Kubernetes chạy container trên VM; cần cô lập mạnh thì gVisor, Kata Containers.
:::

::::deep[Namespace còn lại, cgroup và Docker Desktop]
- Namespace khác: `uts` (hostname riêng), `ipc` (shared memory, semaphore riêng), `cgroup` (chỉ thấy cgroup của mình).
- CPU quota gây throttle có ở [bài hệ điều hành](/posts/he-dieu-hanh-kernel-process-thread); vượt `memory.max` dẫn tới OOM killer ở [bài bộ nhớ ảo](/posts/bo-nho-ao-page-cache-va-jvm).

:::til[Docker trên macOS và Windows chạy trong một máy ảo Linux]{level=junior}
Namespace và cgroup là tính năng của kernel Linux, nên Docker Desktop dựng một VM Linux nhỏ. Hệ quả: mount thư mục từ Mac chậm hơn, và image build trên Mac chip ARM là `arm64`, không chạy trên server `amd64` nếu không build đa nền tảng (`docker buildx build --platform linux/amd64,linux/arm64`).
:::
::::

## 2. Image và layer: vì sao thứ tự lệnh quyết định tốc độ build

**Ý chính:** layer đổi thì mọi layer phía sau build lại, nên thứ ít thay đổi đứng trước.

| Khái niệm | Là gì |
| --- | --- |
| Image | Các layer chỉ đọc + cấu hình (`ENTRYPOINT`, `ENV`, `USER`) |
| Container | Image + một layer ghi được (overlayfs); xoá là mất, dữ liệu cần giữ để trong volume |
| Cache key | `COPY`: nội dung file; `RUN`: chuỗi lệnh |
| `.dockerignore` | Loại `target/`, `.git` khỏi build context |

:::pitfall[COPY cả mã nguồn trước khi tải dependency]{level=mid}
```dockerfile
COPY . .
RUN ./mvnw package
```
Sửa một dòng Java là Maven tải lại toàn bộ dependency. Tách: `COPY pom.xml` và `.mvn/`, `RUN ./mvnw dependency:go-offline`, rồi mới `COPY src`.
:::

::::deep[Cache layer chi tiết]
- Mỗi lệnh `RUN`, `COPY`, `ADD` tạo một layer trên nền image của `FROM`; Docker dùng lại layer nếu lệnh và file đầu vào không đổi.
- Layer dùng chung giữa các image, chỉ tải phần chưa có.
- Vì cache key của `RUN` là chuỗi lệnh, `RUN apt-get update` không tự chạy lại khi có gói mới.
- `.dockerignore` vừa làm build nhanh hơn, vừa không lọt file nhạy cảm.
- Với BuildKit, `RUN --mount=type=cache,target=/root/.m2` giữ kho Maven qua các lần build mà không nằm trong image.
::::

## 3. Dockerfile nhiều stage cho Spring Boot

**Ý chính:** stage đầu có JDK và Maven để build; stage cuối chỉ có JRE và jar đã tách layer.

```dockerfile
# syntax=docker/dockerfile:1
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp dependency:go-offline
COPY src src
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp package -DskipTests \
 && java -Djarmode=tools -jar target/*.jar extract --layers --destination /extracted

FROM eclipse-temurin:21-jre
RUN groupadd --system app && useradd --system --gid app --no-create-home app
WORKDIR /app
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/spring-boot-loader/ ./
COPY --from=build /extracted/snapshot-dependencies/ ./
COPY --from=build /extracted/application/ ./
USER app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "orders-0.0.1-SNAPSHOT.jar"]
```

`extract --layers` (Spring Boot 3.3+) chia jar thành `dependencies`, `spring-boot-loader`, `snapshot-dependencies`, `application`. Đo với Spring Boot 4.0.9: `dependencies` 21 MB, `application` 4 KB.

:::tradeoff[Tự viết Dockerfile, buildpacks hay Jib]{level=senior}
| Cách | Được | Mất |
| --- | --- | --- |
| Dockerfile tự viết | Kiểm soát mọi thứ, dễ đọc | Team tự giữ best practice, tự vá base image |
| Buildpacks (`./mvnw spring-boot:build-image`, Paketo) | Tự tách layer, non-root, memory calculator tính `-Xmx` | Cần Docker daemon, khó tuỳ biến |
| Jib (plugin Maven của Google) | Không cần Docker daemon, hợp CI | Không chạy được `RUN` tuỳ ý |
:::

::::deep[Stage build ở CI]
Ở CI, stage `build` thường thay bằng bước Maven có sẵn, Dockerfile chỉ copy jar đã test ([bài CI/CD](/posts/ci-cd-pipeline-cho-backend)). Đặt `<finalName>app</finalName>` trong POM để tên jar gọn. Image chạy không chứa compiler, mã nguồn hay kho `.m2`. Cần kiểm soát thì Dockerfile; muốn ít việc phải giữ nhất thì buildpacks hoặc Jib.
::::

## 4. Chọn base image: JRE, distroless hay Alpine

**Ý chính:** mặc định JRE trên Debian/Ubuntu; distroless khi muốn bề mặt tấn công nhỏ; Alpine chỉ khi đã kiểm chứng trên musl.

| Base image | Kích thước nén (amd64, Docker Hub) | Có shell | Ghi chú |
| --- | --- | --- | --- |
| `eclipse-temurin:21-jdk` | 225 MB | có | chỉ để build, đừng chạy production |
| `eclipse-temurin:21-jre` | 116 MB | có | glibc, mặc định an toàn |
| `eclipse-temurin:21-jre-alpine` | 74 MB | có (`ash`) | musl libc |
| `gcr.io/distroless/java21-debian12` | nhỏ, ước lượng gần Alpine | **không** | glibc, tag `:nonroot` chạy UID 65532 |

:::pitfall[Alpine dùng musl, không phải glibc]{level=senior}
Thư viện có phần native (snappy-java, zstd-jni, RocksDB, Netty tcnative) có thể chỉ kèm `.so` cho glibc: lỗi `UnsatisfiedLinkError`. DNS của musl cũng khác, gây lỗi phân giải lạ trong Kubernetes. Muốn nhỏ thì chọn distroless (vẫn glibc).
:::

::::deep[Chi tiết musl và distroless]
- Số kích thước lấy từ Docker Hub ngày 18/11/2026; distroless không nằm trên Docker Hub nên chỉ ghi ước lượng.
- JDK có bản build riêng cho musl nên Java thuần chạy được; lỗi native chỉ ở một số bản của các thư viện trên.
- DNS musl: khác cách dùng `search`/`ndots`; các bản musl cũ không thử lại qua TCP khi câu trả lời DNS lớn.
- Bộ cấp phát bộ nhớ của musl có thể chậm hơn với tải nhiều thread. Vài chục MB tiết kiệm được hiếm khi đáng.

:::til[Distroless không có shell nên mọi thứ phải ở dạng exec]{level=mid}
Distroless chỉ có JRE, CA certificate và vài file hệ thống; không có `sh`, `curl`, package manager. `ENTRYPOINT ["sh", "-c", ...]` hay `HEALTHCHECK CMD curl ...` không chạy được. Image `java21` đặt sẵn `ENTRYPOINT ["/usr/bin/java", "-jar"]`, chỉ cần `CMD ["app.jar"]`. Debug bằng tag `:debug` (có busybox) hoặc `kubectl debug` gắn container tạm vào pod.
:::
::::

## 5. JVM trong container: đặt memory cho đúng

**Ý chính:** JVM mặc định lấy 25% limit của cgroup làm heap; đặt `-XX:MaxRAMPercentage=75` cho service web thường, rồi đo.

| Cờ / hiện tượng | Ý nghĩa |
| --- | --- |
| `JAVA_TOOL_OPTIONS` | JVM tự đọc, không cần shell mở rộng `$JAVA_OPTS`, giữ được dạng exec |
| `-XX:+ExitOnOutOfMemoryError` | Heap đầy thì chết hẳn để được khởi động lại |
| `OutOfMemoryError` | JVM ném, có stack trace trong log |
| `OOMKilled`, exit code 137 | Kernel giết vì RSS vượt `memory.max`, log không để lại gì |

:::pitfall[Đặt -Xmx bằng đúng memory limit]{level=mid}
`-Xmx1g` với `memory: 1Gi`: JVM còn cần vài trăm MB ngoài heap, RSS vượt limit, kernel giết (137) trước khi có `OutOfMemoryError`. Dùng `MaxRAMPercentage`, hoặc `-Xmx` thấp hơn limit một khoảng đo bằng NMT.
:::

::::deep[Phần ngoài heap]
25% còn lại dành cho metaspace, thread stack, direct buffer; con số chính xác phải đo. Chi tiết từng vùng, thí nghiệm NMT và cách chọn phần trăm ở [bài bộ nhớ ảo, page cache và JVM](/posts/bo-nho-ao-page-cache-va-jvm). Triệu chứng của `-Xmx` bằng limit: pod restart theo chu kỳ, log dừng đột ngột.
::::

## 6. Chạy an toàn và tắt êm: non-root, PID 1, healthcheck

**Ý chính:** chạy user thường, để Java là PID 1 bằng dạng exec, bật `server.shutdown=graceful`.

| Việc | Cách làm |
| --- | --- |
| Non-root | `USER app` như Dockerfile ở phần 3 |
| PID 1 | Dạng shell `ENTRYPOINT java -jar app.jar` biến `sh` thành PID 1 và nuốt SIGTERM |
| Graceful shutdown | SIGTERM giữa request 5 giây: request đó vẫn trả 200, request mới bị từ chối |
| Healthcheck | `HEALTHCHECK` cho Compose; Kubernetes **bỏ qua**, dùng probe |

:::pitfall[HEALTHCHECK gọi curl trong image không có curl]{level=junior}
`HEALTHCHECK CMD curl -f http://localhost:8080/actuator/health` hỏng âm thầm khi image không có `curl` (distroless chắc chắn không): container `unhealthy` dù app tốt. Kiểm tra bằng `docker inspect --format '{{json .State.Health}}'`.
:::

::::deep[Thời gian chờ và probe]
- `docker stop` và Kubernetes gửi SIGTERM, chờ (Docker mặc định 10 giây, Kubernetes 30 giây) rồi SIGKILL. Cơ chế signal có ở [bài hệ điều hành](/posts/he-dieu-hanh-kernel-process-thread). Thí nghiệm graceful shutdown ở bài tập 2.
- `HEALTHCHECK` mặc định 30 giây một lần, lỗi 3 lần là `unhealthy`; Compose dùng qua `condition: service_healthy`.
- Kubernetes gọi probe vào `/actuator/health/liveness`, `/actuator/health/readiness`; cấu hình probe và rollout ở [bài về chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary). Không có công cụ trong image thì để Kubernetes probe lo.
::::

## 7. Docker Compose cho môi trường dev

**Ý chính:** một `compose.yaml` dựng PostgreSQL và Redis đúng version production, đợi chúng sẵn sàng rồi mới chạy app.

```yaml
services:
  postgres:
    image: postgres:17
    environment:
      POSTGRES_DB: orders
      POSTGRES_USER: orders
      POSTGRES_PASSWORD: dev-only
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U orders -d orders"]
      interval: 5s
      retries: 10
  redis:
    image: redis:7.4
    ports: ["6379:6379"]
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      retries: 10
  app:
    build: .
    profiles: [full]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://postgres:5432/orders
      SPRING_DATASOURCE_USERNAME: orders
      SPRING_DATASOURCE_PASSWORD: dev-only
      SPRING_DATA_REDIS_HOST: redis
    ports: ["8080:8080"]
    depends_on:
      postgres: { condition: service_healthy }
      redis: { condition: service_healthy }
volumes:
  pgdata:
```

- Service gọi nhau bằng **tên service** (`postgres`), không phải `localhost`.
- `depends_on` không có `condition` chỉ đợi container **khởi động**, không đợi PostgreSQL nhận kết nối.

::::deep[Profile và secret]
- Cả team có cùng môi trường bằng một lệnh `docker compose up`.
- `profiles: [full]`: mặc định chỉ chạy hạ tầng, dev chạy app từ IDE. Với dependency `spring-boot-docker-compose` (Spring Boot 3.1+), app tự gọi `docker compose up` và tự nối datasource.
- Mật khẩu ở đây chỉ cho máy dev; production lấy secret từ môi trường ([12-factor](/posts/twelve-factor-app)).
::::

## 8. Kích thước image, tag và quét lỗ hổng

**Ý chính:** gắn tag bất biến, không deploy `latest`, quét lỗ hổng trong CI.

| Việc | Cách làm |
| --- | --- |
| Nhỏ hơn | Multi-stage, JRE thay JDK, `apt-get install` và dọn cache trong cùng một `RUN` |
| Tag | `orders:1.4.2`, `orders:sha-a1b2c3`; chắc nhất digest `orders@sha256:...` |
| Quét | Trivy, Grype, Docker Scout; CI chặn `CRITICAL`/`HIGH` đã có bản vá |
| Build lại định kỳ | Nhận bản vá JRE và hệ điều hành dù code không đổi |

::::deep[Vì sao các quy tắc này]
- Image nhỏ thì kéo nhanh, ít gói để vá. Xoá file ở layer sau không làm image nhỏ đi.
- `latest` chỉ là tên tag mặc định, không phải "mới nhất", và bị ghi đè được; digest gắn với nội dung.
- Công cụ quét so gói trong image với cơ sở dữ liệu CVE. Xuất SBOM (danh sách thành phần) để tra nhanh image nào dính CVE mới.
::::

## Bài tập

### Bài 1: Review một Dockerfile

**Đề.** Dockerfile dưới đây build mất 6 phút mỗi lần sửa một dòng code, image hơn 600 MB, và mỗi lần deploy có vài request lỗi. Tìm ít nhất sáu vấn đề và viết lại.

```dockerfile
FROM maven:3-eclipse-temurin-21
COPY . /app
WORKDIR /app
RUN mvn package
ENV JAVA_OPTS="-Xmx1g"
EXPOSE 8080
CMD java $JAVA_OPTS -jar target/orders-0.0.1-SNAPSHOT.jar
```

::::deep[Lời giải bài 1: tám vấn đề và Dockerfile đã sửa]
1. **Một stage**: image chạy chứa JDK, Maven, mã nguồn, kho `.m2`.
2. **`COPY .` trước khi build**: sửa một dòng là tải lại mọi dependency; thiếu `.dockerignore`.
3. **Tag `maven:3-...` trôi**: tháng sau ra image khác. Ghim version (và digest).
4. **`mvn package` chạy cả test** khi build image: chậm, Testcontainers hỏng vì không có Docker. Test thuộc về CI.
5. **Fat jar một layer**: mỗi deploy đẩy lại 20+ MB thay vì vài KB.
6. **Chạy bằng root.**
7. **`CMD` dạng shell**: `sh` là PID 1, Java không nhận SIGTERM, bị SIGKILL, request đang chạy bị cắt: chính là lỗi lúc deploy.
8. **`-Xmx1g` cứng**: không theo limit; limit 1 GiB thì sẽ `OOMKilled`.

Bản sửa là Dockerfile ở phần 3, kèm `.dockerignore`:

```text
target/
.git/
.idea/
*.iml
.env
```

và `application.properties` có `server.shutdown=graceful`. Kiểm chứng: `docker build` lần hai sau khi sửa một file Java chỉ chạy lại từ `COPY src`; `docker history <image>` thấy layer application vài KB; `docker stop` dừng trong vài giây với log "Graceful shutdown complete", exit code 143 hoặc 0.

Chưa chạy được ở máy mình: Docker daemon không chạy, nên `docker build` và `docker stop` chưa thử. Phần đã chạy là ở bài 2.
::::

### Bài 2: Đo lợi ích của layered jar và graceful shutdown

**Đề.** Không cần Docker: build một app Spring Boot nhỏ, chạy `extract --layers`, đo kích thước từng layer. Rồi chạy app từ thư mục đã tách (giống trong container) và kiểm tra request đang chạy có hoàn tất khi nhận SIGTERM không.

::::deep[Lời giải bài 2: lệnh, kết quả đo và giải thích]
App: Spring Boot 4.0.9, `spring-boot-starter-webmvc` + actuator, một endpoint `/slow` ngủ 5 giây, `server.shutdown=graceful`. JDK 21, macOS.

```text
$ ./mvnw -q package -DskipTests && ls -la target/*.jar
22017207  target/orders-0.0.1-SNAPSHOT.jar
$ java -Djarmode=tools -jar target/orders-0.0.1-SNAPSHOT.jar list-layers
dependencies
spring-boot-loader
snapshot-dependencies
application
$ java -Djarmode=tools -jar target/*.jar extract --layers --destination extracted
$ du -sh extracted/*
4.0K  extracted/application
 21M  extracted/dependencies
  0B  extracted/snapshot-dependencies
  0B  extracted/spring-boot-loader
```

`application` chỉ chứa một jar mỏng (`orders-0.0.1-SNAPSHOT.jar`) có `Class-Path` trỏ tới `lib/`; `dependencies` chứa `lib/*.jar`. Ở bản này `spring-boot-loader` rỗng, vì jar mỏng chạy thẳng bằng `java -jar` mà không cần launcher của Spring Boot.

Chạy thử như trong container (gộp các layer vào một thư mục), gửi SIGTERM khi `/slow` đang xử lý:

```text
$ java -jar orders-0.0.1-SNAPSHOT.jar &      # Started App in 0.654 seconds
$ curl localhost:8080/slow &                 # request 5 giây
$ kill -TERM <pid>                           # 1 giây sau
$ curl localhost:8080/actuator/health        # request mới: bị từ chối kết nối
done 200 5.014432s                           # request cũ vẫn hoàn tất
INFO ... GracefulShutdown : Commencing graceful shutdown. Waiting for active requests to complete
INFO ... GracefulShutdown : Graceful shutdown complete
```

Giải thích: ngoài container, `kill` gửi thẳng tới JVM nên luôn đúng. Trong container, kết quả này chỉ lặp lại khi Java là PID 1 (dạng exec). Với dạng shell, SIGTERM tới `sh` và không ai chuyển cho Java. Phần chạy trong container chưa thử vì Docker không chạy trên máy này.
::::

## Ghi nhớ

- [ ] Container khác VM: namespace cô lập, cgroup giới hạn, chung một kernel.
- [ ] Dockerfile nhiều stage; `COPY` dependency trước code; layered jar.
- [ ] Base image: JRE mặc định, distroless không shell, Alpine dùng musl.
- [ ] `OOMKilled` (137) khác `OutOfMemoryError`; `MaxRAMPercentage` qua `JAVA_TOOL_OPTIONS`.
- [ ] `ENTRYPOINT` dạng exec, non-root, `server.shutdown=graceful`.
- [ ] `HEALTHCHECK` cho Compose, probe cho Kubernetes; deploy theo tag bất biến.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| namespace | /ˈneɪm.speɪs/ | không gian tên, cô lập tầm nhìn | "Namespaces decide what a container can see; cgroups decide how much it can use." |
| control group (cgroup) | /kənˈtroʊl ɡruːp/ | nhóm giới hạn tài nguyên | "The memory limit is just memory.max on the container's cgroup." |
| layer | /ˈleɪ.ɚ/ | lớp của image | "Changing one layer invalidates every layer after it." |
| build context | /bɪld ˈkɑːn.tekst/ | thư mục gửi cho Docker khi build | "A .dockerignore keeps the build context small." |
| multi-stage build | /ˌmʌl.ti ˈsteɪdʒ bɪld/ | build nhiều giai đoạn | "A multi-stage build keeps the JDK out of the runtime image." |
| base image | /beɪs ˈɪm.ɪdʒ/ | image nền | "We picked a JRE base image over Alpine to stay on glibc." |
| distroless | /ˈdɪs.troʊ.ləs/ | image không có bản phân phối Linux đầy đủ | "Distroless images have no shell, so the entrypoint must be in exec form." |
| exec form | /ɪɡˈzek fɔːrm/ | dạng mảng JSON của lệnh | "Use exec form so the JVM is PID 1 and receives SIGTERM." |
| digest | /ˈdaɪ.dʒest/ | mã băm nội dung image | "We deploy by digest, because tags can be moved." |
| vulnerability scanning | /ˌvʌl.nɚ.əˈbɪl.ə.ti ˈskæn.ɪŋ/ | quét lỗ hổng | "The pipeline fails on fixable critical vulnerabilities." |
| graceful shutdown | /ˈɡreɪs.fəl ˈʃʌt.daʊn/ | tắt êm | "With graceful shutdown, in-flight requests finish before the JVM exits." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
