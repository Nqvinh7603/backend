---
title: "Docker cho Spring Boot: image, Dockerfile nhiều stage, JVM trong container và Compose"
description: "Image 1 GB, sửa một dòng phải chờ build 8 phút, pod bị OOMKilled, lần deploy nào cũng rơi vài chục request. Đọc từng đoạn của một Dockerfile cho Spring Boot để thấy mỗi chuyện đó sửa ở dòng nào."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [docker, container, dockerfile, spring-boot, docker-compose, jvm]
---

:::summary
Build ở một stage có JDK, chạy ở stage khác chỉ có JRE, và đặt thứ ít đổi lên trước để Docker dùng lại được phần đã làm. Đặt heap bằng `-XX:MaxRAMPercentage=75` để còn chỗ cho phần bộ nhớ ngoài heap. Viết `ENTRYPOINT` dạng mảng để Java nhận được tín hiệu tắt và làm nốt request đang dở.
:::

::::sheet
### Container là gì
Container là một process Linux dùng chung kernel với máy host, nên khởi động trong mili giây. Kernel dùng **namespace** để cô lập và **cgroup** để giới hạn tài nguyên.

| Cơ chế | Làm gì | Ví dụ |
| --- | --- | --- |
| Namespace | Giới hạn những gì process nhìn thấy | `pid`, `net`, `mnt` riêng |
| Cgroup | Giới hạn và đếm tài nguyên | `memory.max`, `cpu.max` |
| Máy ảo | Kernel riêng, cô lập mạnh hơn | Tốn RAM, khởi động chậm |

### Thứ tự lệnh trong Dockerfile và cache của layer
Mỗi lệnh `RUN` hoặc `COPY` tạo một **layer**. Khi một layer đổi, mọi layer sau nó phải build lại, nên phần ít đổi cần đứng trước.

- Chép `pom.xml` và chạy `dependency:go-offline` trước
- Chép `src` sau để khỏi tải lại thư viện
- `--mount=type=cache,target=/root/.m2` giữ lại kho Maven
- `.dockerignore` loại `target/` và `.git`

### Dockerfile nhiều stage: build bằng JDK, chạy bằng JRE
Stage build có JDK và Maven, stage chạy chỉ có JRE và file jar đã tách bằng `extract --layers`. Sửa code thì chỉ đẩy lại layer `application` 4 KB.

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

### Chọn base image cho Java
Base image quyết định kích thước, số lỗ hổng phải vá và cách debug. Lựa chọn an toàn là bản JRE trên Ubuntu.

| Base image | Kích thước | Lưu ý |
| --- | --- | --- |
| `25-jre` | 117 MB | Dùng glibc, lựa chọn an toàn |
| `25-jre-alpine` | 78 MB | Dùng musl, dễ lỗi thư viện native, DNS |
| distroless | Gần Alpine | Dùng glibc, không có shell |

### Giới hạn heap của JVM trong container
JVM đọc limit từ cgroup và mặc định lấy 25% làm heap. Đặt `MaxRAMPercentage=75` để heap lớn hơn mà vẫn chừa bộ nhớ ngoài heap.

- JVM tự đọc cờ trong `JAVA_TOOL_OPTIONS`, không cần shell
- `-XX:+ExitOnOutOfMemoryError` cho JVM thoát khi hết heap
- `OOMKilled` (mã 137) là kernel giết process vì vượt limit
- Đặt `-Xmx` bằng limit thì pod dễ bị `OOMKilled`

### Graceful shutdown và ENTRYPOINT dạng exec
Docker và Kubernetes gửi **SIGTERM** tới PID 1, chờ rồi mới gửi SIGKILL. Viết `ENTRYPOINT` dạng exec để Java là PID 1. Từ Spring Boot 3.4, graceful shutdown được bật sẵn.

```mermaid
flowchart TD
  A["docker stop / rollout"] --> B["SIGTERM tới PID 1"]
  B -->|"dạng shell"| C["sh nuốt signal"]
  C --> D["SIGKILL: cắt request"]
  B -->|"dạng exec"| E["Java nhận SIGTERM"]
  E --> F["Xong request, từ chối request mới"]
```

### Ghi nhớ
- Container dùng chung kernel với host, cô lập bằng namespace, giới hạn bằng cgroup.
- Chép `pom.xml` trước, mã nguồn sau.
- Image production dùng JRE, user không phải root và `ENTRYPOINT` dạng exec.
- Deploy theo tag cố định hoặc digest, không dùng `latest`.
### Điểm phỏng vấn
- Container khác máy ảo? → Container dùng chung kernel với host, máy ảo có kernel riêng.
- Vì sao image build chậm? → Mã nguồn được chép trước khi tải thư viện, nên sửa code là mất cache.
- `OOMKilled` khác `OutOfMemoryError`? → `OOMKilled` do kernel giết process, `OutOfMemoryError` do JVM ném ra.
### Lỗi thường gặp
- `ENTRYPOINT` dạng shell làm Java không nhận SIGTERM, request bị cắt khi deploy.
- `HEALTHCHECK` gọi `curl` trong image không có `curl`.
- Gọi database bằng `localhost` thay vì tên service trong Docker Compose.
::::

Service đặt hàng chạy trong Docker có image nặng 1 GB, sửa một dòng code phải chờ build 8 phút. Pod limit 1 GiB đặt `-Xmx1g` lâu lâu bị `OOMKilled`, và lần deploy nào cũng có 20 tới 30 request lỗi. Cả bốn đều sửa được trong một file:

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

## Chép pom.xml trước src để Docker dùng lại cache

**Đặt phần ít đổi lên trước. Một lớp phải làm lại thì mọi lớp sau nó cũng phải làm lại.**

Mỗi lệnh `COPY` hay `RUN` tạo một lớp (layer). Bản cũ chép mã nguồn rồi mới tải thư viện, nên sửa một dấu phẩy cũng phải tải lại từ đầu.

- Chép `pom.xml` và tải thư viện trước, chép `src` sau.
- `--mount=type=cache` giữ kho Maven, nên khi `pom.xml` đổi cũng chỉ tải phần thiếu.
- Thêm `.dockerignore` loại `target/` và `.git`.

## Dùng multi-stage build để image chạy chỉ có JRE

**Dòng `FROM` thứ hai bắt đầu lại từ image chỉ có JRE, nên JDK, Maven và mã nguồn không đi vào bản chạy.**

`extract --layers` tách file jar thành bốn thư mục. Với Spring Boot 4.0.9, `dependencies` nặng 21 MB, `application` chỉ 4 KB, nên sửa code thì chỉ đẩy lên lớp 4 KB.

| Image nền | Khi nén | Lưu ý |
| --- | --- | --- |
| `25-jre` | 117 MB | Nên dùng, tới khi 40 MB chênh lệch thành vấn đề thật |
| Alpine | 78 MB | Dùng musl thay glibc, vài thư viện native báo `UnsatisfiedLinkError` |

Không muốn tự bảo trì Dockerfile thì dùng `./mvnw spring-boot:build-image`, hoặc Jib nếu CI không có Docker.

## Đặt heap bằng MaxRAMPercentage để tránh OOMKilled

**Heap chỉ là một phần bộ nhớ của JVM, nên phải chừa chỗ trong limit cho phần còn lại.**

Metaspace, stack của từng thread và direct buffer cũng tính vào limit. Vượt limit thì kernel giết process với mã thoát 137, log của app không có dòng lỗi nào.

| Limit 1 GiB | Kết quả |
| --- | --- |
| `-Xmx1g` | Không còn chỗ cho phần ngoài heap |
| Không đặt gì | Heap chỉ 25%, phần lớn limit thường bị bỏ phí |
| `MaxRAMPercentage=75` | Heap khoảng 768 MB, đổi theo limit |

Con số 75 là điểm bắt đầu, app nhiều thread thì hạ xuống.

## Viết ENTRYPOINT dạng exec để Java nhận SIGTERM

**Viết `ENTRYPOINT` dạng mảng để Java là process số 1 và nhận được tín hiệu tắt.**

Khi thay phiên bản, Docker hay Kubernetes gửi SIGTERM cho process số 1, chờ một lúc rồi giết hẳn. Với `ENTRYPOINT java -jar app.jar`, process số 1 thường là shell. Shell không chuyển tín hiệu, nên Java bị giết giữa lúc đang trả lời.

- Spring Boot từ 3.4 mặc định làm nốt request rồi mới tắt, bản cũ hơn phải bật `server.shutdown=graceful`.
- Để cờ JVM trong `JAVA_TOOL_OPTIONS`, JVM tự đọc nên không cần shell.

Phần phối hợp với load balancer nằm ở [bài graceful shutdown](https://steelreed.com/posts/graceful-shutdown-spring-boot-khong-rot-request/).

## Docker Compose cho máy dev, quét image bằng Trivy trong CI

**Dùng Compose để máy dev có đúng phiên bản PostgreSQL và Redis của production, và quét image trong CI để biết lỗ hổng mới.**

- `depends_on` với `condition: service_healthy` bắt app chờ database sẵn sàng.
- Trong container, gọi database bằng tên service, vì `localhost` là chính container ấy.
- `HEALTHCHECK` gọi `curl` sẽ hỏng vì `25-jre` không có `curl`. Kubernetes dùng probe riêng nên bỏ hẳn `HEALTHCHECK`.
- Ghim tag image nền theo phiên bản cụ thể và cho Trivy quét, vì image cũ thường có thêm lỗ hổng mới dù bạn không sửa gì.

## Bài tập

### Bài 1: Tìm lỗi trong một Dockerfile

Dockerfile dưới đây build mất 6 phút mỗi lần sửa một dòng, image hơn 600 MB, lần deploy nào cũng có vài request lỗi. Tìm ít nhất sáu vấn đề.

```dockerfile
FROM maven:3-eclipse-temurin-25
COPY . /app
WORKDIR /app
RUN mvn package
ENV JAVA_OPTS="-Xmx1g"
EXPOSE 8080
CMD java $JAVA_OPTS -jar target/orders-0.0.1-SNAPSHOT.jar
```

::::deep[Lời giải Bài 1]
1. Chỉ có một stage, nên image chạy mang theo JDK, Maven, mã nguồn và cả kho `.m2`.
2. `COPY .` đứng trước bước build, sửa một dòng là tải lại mọi thư viện. Cũng thiếu `.dockerignore`.
3. Tag `maven:3-...` trôi theo thời gian, tháng sau build ra một image khác.
4. `mvn package` chạy cả test trong lúc build image. Nó chậm, và test dùng Testcontainers sẽ hỏng vì trong đó không có Docker. Test nên chạy ở một bước CI riêng.
5. Fat jar nằm gọn trong một lớp, lần deploy nào cũng đẩy lại hơn 20 MB.
6. Chạy bằng root.
7. `CMD` dạng shell, Java có thể không nhận được SIGTERM. Đây là chỗ sinh ra request lỗi lúc deploy.
8. `-Xmx1g` cứng, đặt limit 1 GiB là sẽ bị `OOMKilled`.

Bản sửa là Dockerfile ở đầu bài.
::::

### Bài 2: Tìm nguyên nhân pod bị OOMKilled

Pod có `memory: 1Gi`, `JAVA_TOOL_OPTIONS=-Xmx1g`. `kubectl describe pod` ghi `OOMKilled`, exit 137, log không có `OutOfMemoryError`. AI đề xuất tăng `-Xmx` lên `1500m`. Bạn trả lời thế nào?

::::deep[Lời giải Bài 2]
Kernel giết pod vì tổng bộ nhớ của process vượt 1 GiB, gồm heap, metaspace, stack của thread, direct buffer và code cache. Heap chưa đầy nên JVM không có lý do gì để ném `OutOfMemoryError`.

Tăng `-Xmx` lên `1500m` thì tệ hơn, giờ riêng heap cũng được phép vượt limit.

Bỏ `-Xmx`, đặt `-XX:MaxRAMPercentage=75`, rồi đo phần ngoài heap bằng Native Memory Tracking. Nếu app thật sự cần heap lớn hơn thì tăng limit của pod, heap sẽ tự tăng theo.
::::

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
