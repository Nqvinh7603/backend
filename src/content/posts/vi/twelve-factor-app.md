---
title: "12-Factor App: 12 nguyên tắc cho ứng dụng chạy trên cloud, áp dụng với Spring Boot và Kubernetes"
description: "12 yếu tố của 12factor.net nhìn từ năm 2026: yếu tố nào Kubernetes đã làm sẵn, yếu tố nào vẫn là việc của bạn (config và secret, process không trạng thái, tắt êm khi SIGTERM, log ra stdout, migration là admin process), áp dụng với Java 25, Spring Boot 4, Docker; kèm ứng dụng thuần JDK chạy thử SIGTERM và cách duyệt Dockerfile, manifest do AI viết."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [twelve-factor, cloud-native, externalized-config, graceful-shutdown, stateless-service]
---

:::summary
```mermaid
flowchart LR
  A["Một codebase"] --> B["Build image một lần"]
  B --> C["Release = image + config"]
  E["Config từ môi trường"] --> C
  C --> D["Run: nhiều process không trạng thái"]
  D --> L["Log ra stdout"]
```

- **Config** nằm ngoài code và image; phép thử: mở mã nguồn repo ngay mà không lộ secret.
- **Build image một lần**, tag bằng commit SHA, promote cùng image qua mọi môi trường.
- **Process không trạng thái**: session, file ở backing service; `@Scheduled` trên 5 pod là job chạy 5 lần.
- **Tắt êm** khi SIGTERM: `ENTRYPOINT` dạng exec, `preStop` sleep, grace period đủ dài.
- Kubernetes làm sẵn port, scale, restart; config, trạng thái, tắt êm, log vẫn là việc của code.

**Đọc tiếp nếu:** mỗi lần deploy lại có vài lỗi 502, hoặc bạn sắp duyệt Dockerfile và manifest do AI viết.
:::

::::sheet
### 12-Factor App là gì
12 nguyên tắc do kỹ sư **Heroku** viết năm 2011, nay vẫn là nền của Docker và Kubernetes: một image chạy ở mọi môi trường, scale bằng thêm process.

- Codebase, dependency, **config**, backing service
- Build/release/run, **process**, port binding, concurrency
- **Disposability**, dev/prod parity, log
- Admin process chạy một lần

### Config trong môi trường
**Config** là thứ khác nhau giữa các deploy: URL database, mật khẩu, hostname. Phép thử: mở mã nguồn repo ngay mà không lộ secret.

```yaml
spring:
  datasource:
    url: ${DATABASE_URL:<mặc định cho local>}
    password: ${DATABASE_PASSWORD:}
# SPRING_DATASOURCE_URL ghi đè nhờ relaxed binding
```

### Build một lần, promote mọi nơi
Build tạo image, **release** = image + config với id immutable, run chạy process từ release. Thứ chạy ở prod đúng là thứ đã test.

```mermaid
flowchart TD
  A["Commit"] --> B["Build image một lần"]
  B --> C["Tag bằng commit SHA"]
  C --> D["Release = image + config"]
  D --> E["dev, staging, prod"]
  E -.->|rollback| F["Chạy lại release trước"]
```

### Process không trạng thái
Mọi thứ sống lâu hơn một request nằm ở **backing service**: request sau gần như chắc chắn tới process khác.

| Vi phạm | Sửa |
| --- | --- |
| `HttpSession` + sticky session | JWT hoặc Spring Session Redis |
| File trong `/tmp/uploads` | Đẩy lên S3 |
| `@Scheduled` trong app web | CronJob, ShedLock, job idempotent |

### Tắt êm trên Kubernetes
Process bị dừng bất cứ lúc nào, nên phải khởi động nhanh và **tắt êm khi nhận SIGTERM**: ngừng nhận mới, làm xong request đang chạy.

- `ENTRYPOINT` dạng exec để JVM nhận SIGTERM
- `preStop` ngủ vài giây chờ gỡ khỏi load balancer
- Readiness báo lỗi ngay khi bắt đầu tắt
- Grace period > preStop + thời gian drain

### Ghi nhớ
- Log ra stdout dạng JSON, không ghi file trong container.
- Migration chạy như process một lần, cùng image, expand/contract.
- Dev/prod parity: Testcontainers thay H2.
- Biến môi trường dễ lộ; secret manager an toàn hơn, thêm phụ thuộc.
### Điểm phỏng vấn
- Spring profile có vi phạm không? → Có, nếu chứa URL và mật khẩu theo môi trường.
- Deploy không rơi request? → Exec entrypoint, preStop, readiness, graceful shutdown.
- `@Scheduled` trên 6 replica? → Chạy 6 lần: tách CronJob hoặc khoá, idempotent.
### Lỗi thường gặp
- `application-prod.yml` chứa mật khẩu production nằm trong Git.
- Tag image `latest`: không biết prod chạy gì, rollback không xác định.
- `ENTRYPOINT java -jar` dạng shell: hết 30 giây thì bị SIGKILL.
::::

## 1. Vấn đề

Team A scale từ 2 lên 20 pod trong một phút và rollback trong 30 giây. Team B build lại jar cho từng môi trường; mỗi lần deploy client thấy **vài chục lỗi 502**, scale lên là người dùng bị đăng xuất. Hai team dùng cùng Kubernetes; khác nhau ở cách viết ứng dụng.

## 2. Ý chính

Trên cloud, nền tảng bật, tắt, nhân bản process bất cứ lúc nào. Thứ ứng dụng giữ riêng (config cứng, session trong RAM, file local, log trong file) sẽ mất hoặc lệch. Như container hàng tiêu chuẩn: đóng gói một lần, cảng nào cũng bốc dỡ được, chỉ khác tờ khai (config).

| Nhóm | Yếu tố 12-factor | Ai lo |
| --- | --- | --- |
| Nền tảng gần như làm sẵn | II dependencies (image), VII port binding, VIII concurrency (Deployment, HPA), một nửa V (registry, rollback) | Container và Kubernetes |
| Vẫn là việc của code | **III config**, **VI không trạng thái**, **IX tắt êm**, **XI log ra stdout** | Bạn |
| Việc của quy trình | I codebase, X dev/prod parity, XII admin process | Team và pipeline |

### 2.1 Bốn yếu tố vẫn hay sai

| Yếu tố | Vi phạm hay gặp | Sửa |
| --- | --- | --- |
| III Config | `application-prod.yml` chứa mật khẩu trong repo | biến môi trường, Secret mount file, secret manager |
| VI Processes | `HttpSession` + sticky session; file vào `/tmp/uploads`; `@Scheduled` trên mọi pod | Spring Session + Redis; S3; CronJob hoặc ShedLock, job idempotent |
| IX Disposability | `ENTRYPOINT java -jar` dạng shell: JVM không nhận SIGTERM | dạng exec; `preStop` sleep; grace period > preStop + drain |
| XI Logs | `logging.file.name` trong container | JSON ra stdout (`logging.structured.format.console=ecs`) |

### 2.2 Khi nào nới ra?

| Áp dụng chặt | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Không trạng thái | API, consumer | database, broker: StatefulSet và volume |
| Biến môi trường | config thường | secret: mount file an toàn hơn |
| Migration lúc khởi động | một service, migration nhanh | nhiều replica khởi động cùng lúc: chạy Job riêng trước rollout |

H2 trong test mà production là PostgreSQL là vi phạm dev/prod parity: dùng Testcontainers.

## 3. Trong Spring Boot và Kubernetes

```yaml
# application.yml (Spring Boot 4): local có mặc định, production ghi đè bằng env
spring:
  datasource:
    url: ${DATABASE_URL:jdbc:postgresql://localhost:5432/booking}
    password: ${DATABASE_PASSWORD}          # không có mặc định: thiếu là không khởi động
  lifecycle:
    timeout-per-shutdown-phase: 20s
server:
  shutdown: graceful
---
# Dockerfile
# exec: JVM là PID 1, nhận SIGTERM. Ghi chú phải ở dòng riêng
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
---
# deployment.yaml (trích)
terminationGracePeriodSeconds: 40           # > preStop 5s + drain 20s
lifecycle:
  preStop:
    sleep: { seconds: 5 }                   # chờ ingress gỡ pod trước khi đóng listener
```

Relaxed binding: `spring.datasource.url` đọc được từ `SPRING_DATASOURCE_URL`. Ngôn ngữ khác: Go bắt SIGTERM bằng `signal.NotifyContext` rồi `server.Shutdown(ctx)`; Node.js `process.on("SIGTERM")` rồi `server.close()`.

::::deep[Thứ tự khi Kubernetes tắt một pod]
1. Pod chuyển sang Terminating; Kubernetes **đồng thời** gỡ pod khỏi Endpoints và chạy `preStop`.
2. `preStop` sleep vài giây để ingress và kube-proxy kịp ngừng gửi request mới.
3. SIGTERM tới JVM: Spring báo readiness DOWN, ngừng nhận request mới, chờ request đang chạy trong `timeout-per-shutdown-phase`.
4. Hết `terminationGracePeriodSeconds` (tính từ lúc bắt đầu `preStop`) mà chưa xong thì SIGKILL: exit 137.

Thiếu bước 2: ứng dụng đóng listener trước khi ingress ngừng gửi, client thấy 502. Worker đọc hàng đợi: nhận SIGTERM thì NACK job đang dở, và mọi job phải chạy lại được vì SIGKILL vẫn có thể xảy ra.
::::

## 4. Làm việc với AI

**Giao cho AI:** Dockerfile nhiều tầng, manifest Deployment và Job migration, chuyển `application-*.yml` sang biến môi trường.

**Tự kiểm trong code AI viết:**

- [ ] `grep -rniE 'password|secret|token' src/main/resources` không ra giá trị thật.
- [ ] `ENTRYPOINT` dạng exec, hoặc script kết thúc bằng `exec java`.
- [ ] Image tag là commit SHA hoặc digest, không `latest`; CI không build lại cho từng môi trường.
- [ ] `terminationGracePeriodSeconds` > `preStop` + `timeout-per-shutdown-phase`.
- [ ] Mọi `@Scheduled` có CronJob, worker 1 replica hoặc ShedLock, và job idempotent.

## 5. Bài tập

### Bài 1: "Zero-downtime" AI viết

AI mô tả "zero-downtime, đã bật graceful shutdown":

```yaml
# Dockerfile
ENTRYPOINT java -jar /app/app.jar
# deployment.yaml
terminationGracePeriodSeconds: 20
lifecycle: { preStop: { sleep: { seconds: 10 } } }
# application.yml
spring.lifecycle.timeout-per-shutdown-phase: 20s
```

Tìm hai lỗi khiến request vẫn bị cắt khi deploy.

::::deep[Lời giải Bài 1]
- **`ENTRYPOINT` dạng shell**: PID 1 là `/bin/sh -c`, JVM không nhận SIGTERM, graceful shutdown không chạy; hết grace period là SIGKILL (exit 137). Sửa: `ENTRYPOINT ["java", "-jar", "/app/app.jar"]`.
- **Ngân sách thời gian**: preStop 10 giây + drain 20 giây = 30 giây, lớn hơn grace period 20 giây. Spring chỉ còn khoảng 10 giây trước SIGKILL. Sửa: `terminationGracePeriodSeconds: 40` hoặc giảm drain.
- **Chứng minh**: `docker stop` mất đúng 10 giây và exit 137 thay vì 143; trên cluster chạy tải trong lúc `kubectl rollout restart` và đếm 5xx.
::::

### Bài 2: Đề xuất của AI

Service chạy 4 replica. AI đề xuất: (c) session trong `HttpSession` với sticky session thì "giữ sticky, tăng timeout"; (e) job đối soát `@Scheduled(cron = "0 0 2 * * *")` thì "thêm `synchronized`". Đề xuất nào sai, sửa thế nào?

::::deep[Lời giải Bài 2]
Cả hai sai.

- **(c)**: sticky session vẫn mất session khi pod bị thay (deploy, scale, node bị thu hồi). Dùng Spring Session với Redis hoặc token không trạng thái; tắt sticky session.
- **(e)**: `synchronized` chỉ khoá trong một JVM; 4 replica vẫn chạy job 4 lần lúc 2 giờ. Chuyển thành CronJob, hoặc dùng ShedLock (khoá trong DB), và làm job idempotent.
::::

## Tóm tắt

- Config từ môi trường; repo mở mã nguồn được ngay mà không lộ secret.
- Build image một lần, promote cùng digest.
- Process không trạng thái; `@Scheduled` trên nhiều pod cần khoá hoặc CronJob.
- Tắt êm: exec entrypoint, `preStop`, grace period đủ dài.
- Log JSON ra stdout; Testcontainers thay H2.

Đọc thêm: [CI/CD cho backend](/posts/ci-cd-pipeline-cho-backend).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| twelve-factor app | /twelv ˈfæktə æp/ | ứng dụng theo 12 nguyên tắc | "Our services follow the twelve-factor model, so the same image runs everywhere." |
| externalized configuration | /ɪkˈstɜːnəlaɪzd kənˌfɪɡəˈreɪʃn/ | config tách khỏi code | "With externalized configuration we promote one image from staging to prod." |
| backing service | /ˈbækɪŋ ˈsɜːvɪs/ | dịch vụ phụ trợ gắn vào | "Swapping the database is just a change of the backing service URL." |
| immutable release | /ɪˈmjuːtəbl rɪˈliːs/ | release không đổi | "Every release is immutable and tagged with the commit SHA." |
| stateless process | /ˈsteɪtləs ˈprəʊses/ | process không giữ trạng thái | "Because the processes are stateless, any pod can serve any request." |
| sticky session | /ˈstɪki ˈseʃn/ | gắn người dùng vào một server | "Sticky sessions hide state problems until a pod dies." |
| disposability | /dɪˌspəʊzəˈbɪləti/ | có thể khởi động và dừng bất cứ lúc nào | "Disposability means a pod can be killed at any moment without losing work." |
| graceful shutdown | /ˈɡreɪsfl ˈʃʌtdaʊn/ | tắt êm | "On SIGTERM we stop accepting traffic and drain in-flight requests." |
| dev/prod parity | /dev prɒd ˈpærəti/ | dev giống production | "Testcontainers gives us dev/prod parity for the database." |
| one-off process | /ˌwʌn ˈɒf ˈprəʊses/ | process chạy một lần | "Migrations run as a one-off Kubernetes Job from the same image." |
