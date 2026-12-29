---
title: "12-Factor App: 12 nguyên tắc cho ứng dụng chạy trên cloud, áp dụng với Spring Boot và Kubernetes"
description: "Hai team dùng chung một Kubernetes: một bên lên 20 pod trong một phút, một bên mỗi lần deploy là khách bị đăng xuất và gặp lỗi 502. Mười hai nguyên tắc của 12factor.net giải thích khác biệt đó, xếp theo thứ tự bạn sẽ gặp khi đưa một app Spring Boot lên cloud."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [twelve-factor, cloud-native, externalized-config, graceful-shutdown, stateless-service]
---

:::summary
Mười hai nguyên tắc này gom lại quanh một ý: nền tảng có thể tắt, bật, nhân bản app của bạn bất cứ lúc nào, nên app đừng giữ riêng thứ gì. Kubernetes đã lo sẵn một phần. Phần còn lại nằm trong code của bạn: config để ngoài image, không giữ trạng thái trong process, tắt cho êm và ghi log ra stdout.
:::

::::sheet
### 12-Factor App là gì
Đây là 12 nguyên tắc viết ứng dụng cloud do kỹ sư Heroku công bố năm 2011. Cùng một image chạy ở mọi môi trường, và app chịu thêm tải bằng cách thêm process.

- Codebase, dependency, config, backing service
- Build/release/run, process, port binding, concurrency
- Disposability, dev/prod parity, log
- Admin process chạy một lần

### Đọc config từ biến môi trường
**Config** là những giá trị khác nhau giữa các môi trường, như URL database, mật khẩu, hostname. Nếu công khai repo mà không lộ secret thì config đã tách đủ.

```yaml
spring:
  datasource:
    url: ${DATABASE_URL:<mặc định cho local>}
    password: ${DATABASE_PASSWORD}   # thiếu là không khởi động
# SPRING_DATASOURCE_URL ghi đè nhờ relaxed binding
```

### Build image một lần cho mọi môi trường
Image ghép với config của một môi trường thành một **release**. Nhờ vậy image chạy ở production đúng là image đã test.

```mermaid
flowchart TD
  A["Commit"] --> B["Build image một lần"]
  B --> C["Tag bằng commit SHA"]
  C --> D["Release = image + config"]
  D --> E["dev, staging, prod"]
  E -.->|rollback| F["Chạy lại release trước"]
```

### Process không giữ trạng thái (stateless)
Dữ liệu cần sống lâu hơn một request phải nằm ở **backing service** như Redis, vì request sau có thể tới process khác.

| Vi phạm | Sửa |
| --- | --- |
| `HttpSession` + sticky session | JWT hoặc Spring Session Redis |
| File trong `/tmp/uploads` | Đẩy lên S3 |
| `@Scheduled` trong app web | CronJob, ShedLock, job idempotent |

### Graceful shutdown trên Kubernetes
Với **graceful shutdown**, app nhận SIGTERM thì ngừng nhận request mới và làm xong request đang chạy rồi mới thoát.

- Viết `ENTRYPOINT` dạng exec để JVM nhận được SIGTERM
- `preStop` ngủ vài giây, chờ load balancer gỡ pod
- Readiness báo lỗi ngay khi app bắt đầu tắt
- Grace period dài hơn preStop cộng thời gian làm nốt request

### Ghi nhớ
- Ghi log ra stdout dạng JSON, không ghi file trong container.
- Migration nên chạy thành một việc riêng, dùng cùng image với app.
- Test bằng Testcontainers thay cho H2 để giống production.
- Biến môi trường dễ lộ, nên để secret trong file mount hoặc secret manager.
### Điểm phỏng vấn
- Spring profile có vi phạm 12-factor không? → Có, nếu nó chứa URL và mật khẩu của từng môi trường.
- Làm sao deploy mà không mất request? → Dùng exec entrypoint, preStop, readiness và graceful shutdown.
- `@Scheduled` trên 6 replica chạy mấy lần? → 6 lần, nên tách ra CronJob hoặc dùng ShedLock.
### Lỗi thường gặp
- Commit `application-prod.yml` có mật khẩu production lên Git.
- Dùng tag `latest` nên không biết production chạy bản nào để rollback.
- Viết `ENTRYPOINT` dạng shell, JVM có thể không nhận SIGTERM và bị SIGKILL.
::::

Hai team chạy chung một cụm Kubernetes. Team A tăng từ 2 lên 20 pod trong một phút, bản mới có lỗi thì quay về trong 30 giây. Team B thì build riêng một file jar cho mỗi môi trường. Lần nào deploy client cũng thấy vài chục lỗi 502, tăng số pod lên thì người dùng bị đăng xuất.

Nền tảng giống hệt nhau, nên khác biệt nằm ở cách viết app. Năm 2011 kỹ sư của Heroku gom những điều app cần có để sống được trên một nền tảng như vậy thành mười hai mục, đăng ở 12factor.net. Bài này không theo thứ tự gốc mà đi theo từng lỗi team B gặp.

## Build một image cho mọi môi trường, config để ngoài

Team B build ba lần cho ba môi trường, vì URL và mật khẩu database nằm trong `application-prod.yml`, đóng luôn vào jar. Như vậy thứ chạy ở production chưa từng được test, và ai đọc được repo là có mật khẩu.

```mermaid
flowchart LR
  A["Một codebase"] --> B["Build image một lần"]
  B --> C["Release = image + config"]
  E["Config từ môi trường"] --> C
  C --> D["Run: nhiều process không trạng thái"]
  D --> L["Log ra stdout"]
```

Mỗi service một codebase, thư viện khai đủ trong `pom.xml`, build một lần ra image gắn mã commit. Ghép image với config của từng môi trường thì được một bản release, và quay lại chỉ là chạy release trước. Config là những gì khác nhau giữa các môi trường. Muốn biết đã tách hết chưa thì tự hỏi: giờ mở mã nguồn repo này cho cả thế giới xem thì có lộ gì không.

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

URL database có giá trị mặc định cho máy dev. Mật khẩu thì cố tình không có, thiếu là app không khởi động, còn hơn chạy lên rồi mới lỗi. Biến môi trường tiện cho config thường, nhưng dễ lộ qua log hay trang debug, nên secret mình mount thành file hoặc lấy từ secret manager.

Cũng trong nhóm này là giữ máy dev giống production. Hay lệch nhất là test bằng H2 trong khi production chạy PostgreSQL. Dùng Testcontainers để test trên đúng PostgreSQL.

## Lưu session ở Redis để thêm pod không mất đăng nhập

Khách của team B bị đăng xuất vì `HttpSession` nằm trong RAM của một pod. Request sau rơi vào pod khác thì pod đó không biết khách là ai. Bật sticky session thì tạm hết lỗi, cho tới lần deploy kế tiếp, khi pod giữ session bị thay.

Cách sửa là không để process giữ dữ liệu nào cần sống lâu hơn một request. Session đưa ra Redis bằng Spring Session, file khách tải lên thì đưa lên S3. Database, Redis, S3 đều là dịch vụ gắn vào qua config, đổi sang cái khác chỉ là đổi URL. Lúc đó pod nào trả lời cũng như nhau, và muốn chịu thêm tải thì thêm process.

Có một thứ hay bị quên khi thêm pod: `@Scheduled`. Năm pod thì job gửi báo cáo chạy năm lần, khách nhận năm email. Tách nó ra CronJob của Kubernetes, hoặc dùng ShedLock để mỗi lần chỉ một pod được chạy. Cách nào thì job cũng nên chạy lại được mà không gây hại.

## Graceful shutdown để deploy không gây lỗi 502

Pod có thể bị tắt bất cứ lúc nào, nên app phải khởi động nhanh và tắt mà không cắt request đang chạy. Kubernetes báo tắt bằng SIGTERM. Dockerfile viết `ENTRYPOINT java -jar app.jar` thì process chính thường là shell. Nó nhận tín hiệu mà không chuyển cho JVM, hết thời gian chờ thì cả container bị dừng hẳn bằng SIGKILL. Dạng mảng như ở đoạn cấu hình trên đưa tín hiệu thẳng tới Java. Spring Boot nhận được thì ngừng nhận request mới và làm nốt request đang dở. Đó là mặc định từ 3.4, ghi `graceful` ra cho rõ.

Vẫn còn một khoảng thời gian gây lỗi. Lúc Kubernetes tắt pod, load balancer phải vài giây sau mới biết để ngừng gửi request. `preStop` ngủ 5 giây là để chờ khoảng đó. Rồi cộng lại: 5 giây ngủ, 20 giây làm nốt, nên `terminationGracePeriodSeconds` để 40 là còn dư.

## Log ra stdout, port binding và migration database

Log thì in ra stdout để nền tảng thu gom. Ghi vào file trong container thì pod mất là log mất theo. Spring Boot tự mở cổng HTTP, không cần cài Tomcat riêng, nên mục port binding coi như có sẵn.

Migration database nên chạy như một việc riêng, dùng cùng image, trước khi thay pod. Để Flyway chạy lúc app khởi động vẫn ổn với service nhỏ và migration nhanh. Migration lâu thì pod đứng đợi, bị coi là chết rồi bị khởi động lại giữa chừng. Lúc đó hãy chuyển sang một Kubernetes Job.

Đừng ép mọi thứ theo mười hai mục này. Database và message broker sinh ra để giữ trạng thái, chúng cần StatefulSet và volume, hoặc thuê bản managed cho đỡ lo.

## Bài tập

### Bài 1: Tìm lỗi trong cấu hình graceful shutdown AI viết

AI giới thiệu cấu hình này là "zero-downtime, đã bật graceful shutdown". Tìm hai lỗi khiến request vẫn bị cắt khi deploy.

```yaml
# Dockerfile
ENTRYPOINT java -jar /app/app.jar
# deployment.yaml
terminationGracePeriodSeconds: 20
lifecycle: { preStop: { sleep: { seconds: 10 } } }
# application.yml
spring.lifecycle.timeout-per-shutdown-phase: 20s
```

::::deep[Lời giải Bài 1]
`ENTRYPOINT` viết dạng shell nên SIGTERM có thể không tới JVM, và phần tắt êm không chạy. Đổi thành `ENTRYPOINT ["java", "-jar", "/app/app.jar"]`.

Cộng thời gian lại cũng không đủ. Ngủ 10 giây rồi làm nốt 20 giây là 30, trong khi chỉ được cho 20. Spring mới làm được khoảng 10 giây thì bị giết. Tăng `terminationGracePeriodSeconds` lên 40.

Kiểm lỗi đầu bằng `docker stop`: nếu lệnh mất đúng 10 giây và container thoát với mã 137 thì JVM không nhận được tín hiệu, còn 143 là có nhận. Kiểm cả hai bằng cách cho chạy tải trong lúc `kubectl rollout restart` rồi đếm lỗi 5xx.
::::

### Bài 2: Sticky session và @Scheduled khi chạy 4 replica

Service chạy 4 replica. Người dùng hay bị đăng xuất, AI bảo giữ sticky session và tăng timeout. Job đối soát `@Scheduled(cron = "0 0 2 * * *")` chạy bốn lần mỗi đêm, AI bảo thêm `synchronized`. Hai đề xuất này sai ở đâu?

::::deep[Lời giải Bài 2]
Sticky session vẫn mất khi pod giữ nó bị thay, mà pod thì bị thay mỗi lần deploy. Đưa session ra Redis bằng Spring Session rồi tắt sticky session.

`synchronized` chỉ khoá trong một JVM. Bốn replica là bốn JVM, job vẫn chạy bốn lần lúc 2 giờ sáng. Chuyển thành CronJob, hoặc dùng ShedLock để khoá nằm trong database. Và cho job tự nhận ra phần nào đã đối soát, phòng khi nó bị chạy lại.
::::

Phần build image và đưa qua các môi trường được làm kỹ hơn ở [CI/CD cho backend](https://steelreed.com/posts/ci-cd-pipeline-cho-backend/).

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
