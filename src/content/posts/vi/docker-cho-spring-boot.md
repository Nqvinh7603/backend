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

Service đặt hàng chạy trong Docker được một thời gian thì ai cũng than. Image nặng 1 GB. Sửa một dòng code phải chờ build 8 phút. Pod có limit 1 GiB, đặt `-Xmx1g`, lâu lâu lại bị `OOMKilled`. Lần deploy nào cũng có 20 tới 30 request lỗi.

Cả bốn chuyện đều sửa được trong một file. Đây là bản đã sửa, các phần sau đi theo nó:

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

## Tám phút cho một dòng code

Mỗi lệnh `COPY` hay `RUN` tạo ra một lớp (layer). Lần build sau, lớp nào có đầu vào không đổi thì Docker dùng lại, nhưng đã có một lớp phải làm lại thì mọi lớp sau nó cũng làm lại.

Bản cũ chép toàn bộ mã nguồn vào rồi mới tải thư viện, nên sửa một dấu phẩy cũng tải lại từ đầu. Ở trên, `pom.xml` vào trước, thư viện tải xong rồi `src` mới vào. `--mount=type=cache` còn giữ kho Maven lại giữa các lần build, để khi `pom.xml` có đổi thật cũng chỉ tải phần thiếu. Thêm một file `.dockerignore` loại `target/` và `.git`.

## Phần không cần thì đừng mang theo

Dòng `FROM` thứ hai bắt đầu lại từ một image chỉ có JRE. JDK, Maven và mã nguồn ở lại stage đầu, không đi vào bản chạy.

`extract --layers` tách file jar thành bốn thư mục. Đo với Spring Boot 4.0.9, `dependencies` nặng 21 MB, `application` chỉ 4 KB. Nhờ vậy sửa code thì lần deploy sau chỉ đẩy lên lớp 4 KB.

Image nền `25-jre` nặng 117 MB khi nén, bản Alpine 78 MB. Bản nhỏ trông hấp dẫn, nhưng nó dùng musl thay cho glibc, và vài thư viện native sẽ báo `UnsatisfiedLinkError`. Mình để `25-jre` cho tới khi 40 MB đó thành vấn đề thật. Team không muốn tự nuôi Dockerfile thì `./mvnw spring-boot:build-image` làm sẵn gần hết những việc này. Jib cũng vậy, và nó chạy được trên CI không có Docker.

## Limit 1 GiB mà heap cũng 1 GiB

Container là một process Linux bình thường. Kernel che bớt những gì nó thấy (namespace) và đặt trần cho những gì nó dùng (cgroup). Vượt trần bộ nhớ thì kernel giết luôn, mã thoát 137, trong log không có dòng nào vì JVM chưa kịp nói gì.

Heap chỉ là một phần của bộ nhớ JVM. Metaspace, stack của từng thread, direct buffer đều tính vào trần đó. `-Xmx1g` trong 1 GiB là không chừa chỗ nào cho chúng. `MaxRAMPercentage=75` cho heap khoảng 768 MB, và nếu sau này đổi limit thì heap đổi theo. Không đặt gì thì JVM chỉ lấy 25%, hơi phí. Con số 75 là điểm bắt đầu, app nhiều thread thì hạ xuống.

## Hai mươi request rơi mỗi lần deploy

Khi thay phiên bản, Docker hay Kubernetes gửi tín hiệu SIGTERM cho process số 1 trong container, chờ một lúc, chưa tắt thì giết hẳn. Viết `ENTRYPOINT java -jar app.jar` là chạy qua một cái shell. Process số 1 lúc đó thường là shell, nó không chuyển tín hiệu cho Java, và Java bị giết giữa lúc đang trả lời khách. Có bản shell tự nhường chỗ cho Java, nhưng đừng để việc này phụ thuộc vào image nền.

Viết dạng mảng như dòng cuối của Dockerfile thì Java là process số 1. Spring Boot từ 3.4 mặc định làm nốt request đang dở rồi mới tắt, bản cũ hơn phải bật `server.shutdown=graceful`. Cờ JVM thì để trong `JAVA_TOOL_OPTIONS`, JVM tự đọc biến này nên không cần shell để thay `$JAVA_OPTS`. Phần phối hợp với load balancer nằm ở [bài graceful shutdown](https://steelreed.com/posts/graceful-shutdown-spring-boot-khong-rot-request/).

## Trên máy dev và trước khi lên production

Ở máy mình, để `compose.yaml` dựng PostgreSQL và Redis đúng phiên bản production. `depends_on` với `condition: service_healthy` bắt app chờ database sẵn sàng. Từ trong container, gọi database bằng tên service, vì `localhost` ở đó là chính container ấy.

`HEALTHCHECK` gọi `curl` sẽ hỏng, vì `25-jre` không có `curl`. Chạy trên Kubernetes thì bỏ luôn, nó dùng probe của nó. Cuối cùng, ghim tag của image nền theo phiên bản cụ thể và cho Trivy quét trong CI, vì image để yên ba tháng là có lỗ hổng mới dù bạn không sửa dòng nào.

## Bài tập

### Bài 1: Duyệt Dockerfile

Dockerfile dưới đây build mất 6 phút mỗi lần sửa một dòng, image hơn 600 MB, lần deploy nào cũng có vài request lỗi. Tìm ít nhất sáu vấn đề.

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

### Bài 2: Đọc sự cố OOMKilled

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
