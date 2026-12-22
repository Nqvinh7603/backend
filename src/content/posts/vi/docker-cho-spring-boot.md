---
title: "Docker cho Spring Boot: image, Dockerfile nhiều stage, JVM trong container và Compose"
description: "Container là gì (namespace, cgroup), layer và cache khi build, Dockerfile nhiều stage với layered jar, chọn base image, memory của JVM, non-root, PID 1 và graceful shutdown, healthcheck, Docker Compose cho máy dev và quét lỗ hổng image."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [docker, container, dockerfile, spring-boot, docker-compose, jvm]
---

:::summary
```mermaid
flowchart LR
  subgraph VM["Máy ảo"]
    H1["Hypervisor"] --> G1["Kernel khách"] --> A1["JVM A"]
  end
  subgraph CT["Container"]
    K["Một kernel Linux của host"] --> C1["JVM A (namespace + cgroup)"]
    K --> C2["JVM B (namespace + cgroup)"]
  end
```

- Container là **process thường** của Linux: namespace che tầm nhìn, cgroup giới hạn tài nguyên, chung kernel host.
- Image là chồng layer chỉ đọc; thứ ít đổi (JRE, dependency) đặt trước, code sau.
- Build ở stage riêng, tách jar bằng `extract --layers`: sửa code chỉ đẩy layer vài KB thay vì fat jar 22 MB.
- JVM: đặt `-XX:MaxRAMPercentage` (thường 75) thay vì `-Xmx` cứng; `OOMKilled` (137) là kernel giết.
- `ENTRYPOINT` dạng shell làm Java không nhận SIGTERM, deploy cắt request.

**Đọc tiếp nếu:** image của bạn trên 500 MB, build vài phút mỗi lần sửa một dòng, hoặc deploy làm rơi request.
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
FROM eclipse-temurin:25-jdk AS build
# ... mvnw package + extract --layers
FROM eclipse-temurin:25-jre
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
| `25-jre` | 117 MB | glibc, mặc định an toàn |
| `25-jre-alpine` | 78 MB | musl: lỗi thư viện native, DNS |
| distroless | Gần Alpine | glibc, không có shell |

### Memory của JVM trong container
JVM đọc limit từ cgroup, mặc định lấy 25% làm heap. Đặt **`MaxRAMPercentage=75`** để chừa chỗ cho metaspace, thread stack, direct buffer.

- Đặt cờ qua `JAVA_TOOL_OPTIONS`, không cần shell
- `-XX:+ExitOnOutOfMemoryError` để chết hẳn rồi khởi động lại
- `OOMKilled` (137): kernel giết vì RSS vượt limit
- `-Xmx` bằng đúng limit: pod restart theo chu kỳ

### Tắt êm khi deploy
Docker và Kubernetes gửi **SIGTERM** tới PID 1, chờ rồi SIGKILL. `ENTRYPOINT` dạng **exec** để Java là PID 1; Spring Boot 3.4+ mặc định tắt êm, bản cũ phải bật `server.shutdown=graceful`.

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
- Deploy theo tag immutable hoặc digest, không dùng `latest`.
### Điểm phỏng vấn
- Container khác máy ảo? → Chung kernel host, cô lập bằng namespace và cgroup.
- Vì sao image build chậm? → `COPY` code trước dependency, cache vỡ mỗi lần.
- `OOMKilled` khác `OutOfMemoryError`? → Kernel giết vì RSS, khác JVM báo heap đầy.
### Lỗi thường gặp
- `ENTRYPOINT` dạng shell: Java không nhận SIGTERM, deploy cắt request.
- `HEALTHCHECK` gọi `curl` trong image không có `curl`.
- Gọi `localhost` thay vì tên service trong Docker Compose.
::::

## 1. Vấn đề

Image Spring Boot 1 GB, build 8 phút mỗi lần sửa một dòng code. Pod bị `OOMKilled` với `-Xmx1g` và limit 1 GiB. Mỗi lần deploy có 20–30 request lỗi vì container bị giết giữa chừng.

## 2. Ý chính

Container không phải máy ảo: kernel cho process một thế giới riêng bằng **namespace** (`pid`, `net`, `mnt`, `user`) và giới hạn CPU, RAM bằng **cgroup** (`memory.max`, `cpu.max`). Image là chồng **layer** chỉ đọc; một layer đổi thì mọi layer sau nó build lại, nên thứ ít thay đổi đứng trước.

| Base image | Nén (amd64) | Có shell | Ghi chú |
| --- | --- | --- | --- |
| `eclipse-temurin:25-jdk` | 151 MB | có | chỉ để build |
| `eclipse-temurin:25-jre` | 117 MB | có | glibc, mặc định an toàn |
| `eclipse-temurin:25-jre-alpine` | 78 MB | có | musl: thư viện native có thể `UnsatisfiedLinkError` |
| `gcr.io/distroless/java25-debian13` | 73 MB | **không** | glibc, tag `:nonroot` |

### 2.1 Build image bằng gì?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Dockerfile nhiều stage tự viết | cần kiểm soát mọi thứ | team không muốn tự vá base image |
| Buildpacks (`spring-boot:build-image`) | muốn layer, non-root, memory calculator sẵn | CI không có Docker daemon |
| Jib | CI không có Docker daemon | cần `RUN` tuỳ ý |
| Container (so với máy ảo) | nhiều service một host, khởi động nhanh | cần ranh giới bảo mật mạnh (dùng VM, gVisor, Kata) |

## 3. Dockerfile

```dockerfile
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp dependency:go-offline
COPY src src
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp package -DskipTests \
 && java -Djarmode=tools -jar target/*.jar extract --layers --destination /extracted

FROM eclipse-temurin:25-jre
RUN groupadd --system app && useradd --system --gid app --no-create-home app
WORKDIR /app
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/spring-boot-loader/ ./
COPY --from=build /extracted/snapshot-dependencies/ ./
COPY --from=build /extracted/application/ ./
USER app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
ENTRYPOINT ["java", "-jar", "orders-0.0.1-SNAPSHOT.jar"]
```

`extract --layers` (Spring Boot 3.3+) chia jar thành bốn layer. Đo với Spring Boot 4.0.9: `dependencies` 21 MB, `application` 4 KB. Kèm `.dockerignore` loại `target/`, `.git`.

::::deep[PID 1, healthcheck, Compose và quét lỗ hổng]
- **PID 1**: dạng shell `ENTRYPOINT java -jar app.jar` biến `sh` thành PID 1, nuốt SIGTERM; Java bị SIGKILL sau grace period, request đang chạy bị cắt. Dạng exec (mảng JSON) để Java là PID 1.
- `JAVA_TOOL_OPTIONS` JVM tự đọc, không cần shell mở rộng `$JAVA_OPTS`.
- **OOMKilled (137)** là kernel giết vì RSS vượt `memory.max`, không có stack trace; `OutOfMemoryError` là JVM ném, có trong log.
- `HEALTHCHECK CMD curl ...` hỏng âm thầm trong image không có `curl` (distroless, `eclipse-temurin:25-jre`). Kubernetes bỏ qua `HEALTHCHECK`, dùng probe.
- **Compose cho dev**: PostgreSQL, Redis đúng version production, `depends_on` với `condition: service_healthy`.
- Ghim tag (và digest); quét image bằng Trivy trong CI, chặn CVE nghiêm trọng đã có bản vá.
::::

## 4. Làm việc với AI

**Giao cho AI:** Dockerfile nhiều stage, `.dockerignore`, `compose.yaml` cho dev, đọc kết quả `docker history` và Trivy.

**Tự kiểm trong code AI viết:**

- [ ] Nhiều stage; stage chạy chỉ có JRE và jar đã tách layer.
- [ ] `COPY pom.xml` và tải dependency trước `COPY src`.
- [ ] `ENTRYPOINT` dạng exec; Spring Boot dưới 3.4 có `server.shutdown=graceful`.
- [ ] Chạy bằng user thường; tag base image được ghim.
- [ ] Không có `-Xmx` bằng đúng memory limit; dùng `MaxRAMPercentage`.

## 5. Bài tập

### Bài 1: Duyệt Dockerfile

Dockerfile dưới build mất 6 phút mỗi lần sửa một dòng, image hơn 600 MB, mỗi lần deploy có vài request lỗi. Tìm ít nhất sáu vấn đề.

```dockerfile
FROM maven:3-eclipse-temurin-21
COPY . /app
WORKDIR /app
RUN mvn package
ENV JAVA_OPTS="-Xmx1g"
EXPOSE 8080
CMD java $JAVA_OPTS -jar target/orders-0.0.1-SNAPSHOT.jar
```

::::deep[Lời giải Bài 1]
1. **Một stage**: image chạy chứa JDK, Maven, mã nguồn, kho `.m2`.
2. **`COPY .` trước khi build**: sửa một dòng là tải lại mọi dependency; thiếu `.dockerignore`.
3. **Tag `maven:3-...` trôi**: tháng sau ra image khác.
4. **`mvn package` chạy cả test** khi build image: chậm, Testcontainers hỏng vì không có Docker. Test thuộc về CI.
5. **Fat jar một layer**: mỗi deploy đẩy lại 20+ MB.
6. **Chạy bằng root.**
7. **`CMD` dạng shell**: `sh` là PID 1, Java không nhận SIGTERM, request bị cắt: chính là lỗi lúc deploy.
8. **`-Xmx1g` cứng**: limit 1 GiB thì sẽ `OOMKilled`.

Bản sửa là Dockerfile ở mục 3.
::::

### Bài 2: Đọc sự cố OOMKilled

Pod có `memory: 1Gi`, `JAVA_TOOL_OPTIONS=-Xmx1g`. `kubectl describe pod` ghi `OOMKilled`, exit 137; log không có `OutOfMemoryError`. AI đề xuất tăng `-Xmx` lên `1500m`. Bạn trả lời gì?

::::deep[Lời giải Bài 2]
- Kernel giết vì RSS (heap + metaspace + thread stack + direct buffer + code cache) vượt 1 GiB; JVM chưa kịp ném `OutOfMemoryError` vì heap chưa đầy.
- Tăng `-Xmx` lên 1500m làm tệ hơn: heap được phép vượt cả limit.
- Sửa: bỏ `-Xmx` cứng, đặt `-XX:MaxRAMPercentage=75` (heap ~768 MB), đo phần ngoài heap bằng Native Memory Tracking; cần heap lớn hơn thì tăng **limit**, không tăng `-Xmx`.
::::

## Tóm tắt

- Container là process có namespace và cgroup, chung kernel host.
- Thứ ít đổi đặt trước trong Dockerfile; build nhiều stage, jar tách layer.
- Base mặc định là JRE trên glibc; Alpine dùng musl.
- `MaxRAMPercentage` thay cho `-Xmx` cứng; `OOMKilled` là kernel giết.
- `ENTRYPOINT` dạng exec, chạy non-root, graceful shutdown.

Đọc thêm: [Bộ nhớ ảo, page cache và JVM](/posts/bo-nho-ao-page-cache-va-jvm).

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
