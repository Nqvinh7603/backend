---
title: "CMD và ENTRYPOINT khác nhau thế nào? Vì sao dạng shell làm Spring Boot không tắt êm?"
level: junior
access: free
order: 350
subtopic: docker
tier: extended
tags: [docker, dockerfile, entrypoint, graceful-shutdown]
posts: [docker-cho-spring-boot]
related: [dockerfile-basics-instructions, dockerfile-spring-boot-best-practices, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "Dockerfile có `ENTRYPOINT java -jar app.jar` (không có ngoặc vuông). Chạy `docker stop` thì sao?"
  options:
    - "JVM nhận SIGTERM ngay và tắt êm như bình thường"
    - "Docker tự đổi sang dạng exec nên không có khác biệt gì"
    - "Shell là PID 1, không chuyển SIGTERM; sau 10 giây JVM bị SIGKILL"
    - "Container không start được vì dạng shell bị cấm với ENTRYPOINT"
  answer: 2
  why: "Dạng shell chạy qua `/bin/sh -c`, nên shell là PID 1 và không chuyển tín hiệu cho JVM. Hết thời gian chờ, Docker giết bằng SIGKILL, request đang chạy bị cắt."
  wrong:
    - "SIGTERM tới PID 1, mà PID 1 ở đây là `/bin/sh`. Shell không chuyển tiếp nên JVM không nhận được."
    - "Docker giữ nguyên cách viết: không có ngoặc vuông thì lệnh chạy qua `/bin/sh -c`."
    - "Dạng shell hợp lệ với ENTRYPOINT và container vẫn start bình thường. Vấn đề chỉ lộ ra lúc tắt."
---

## Trả lời ngắn

**ENTRYPOINT** là chương trình chính; **CMD** là tham số mặc định, dễ ghi đè. Viết **dạng exec** (mảng JSON) để JVM là **PID 1** và nhận tín hiệu tắt.

| | `docker run img` | `docker run img --debug` |
| --- | --- | --- |
| Chỉ `CMD ["java","-jar","app.jar"]` | chạy app | thay cả lệnh bằng `--debug`, lỗi |
| `ENTRYPOINT ["java","-jar","app.jar"]` | chạy app | app nhận thêm `--debug` |

**3 ý phải nói:**

1. ENTRYPOINT là lệnh, CMD là tham số.
2. Dạng shell: JVM không nhận SIGTERM.
3. Script khởi động gọi `exec java`.

## 1. Dạng exec và dạng shell khác gì?

Giống gọi điện cho người nhận trực tiếp hay qua lễ tân: lễ tân (shell) nghe máy nhưng không chuyển lời "tắt máy đi" cho người trong phòng (JVM).

```dockerfile
# dạng shell: /bin/sh -c ..., sh là PID 1
ENTRYPOINT java -jar app.jar
# dạng exec: java là PID 1 (viết comment cùng dòng là thành dạng shell)
ENTRYPOINT ["java", "-jar", "app.jar"]
```

## 2. Không nhận SIGTERM thì hỏng gì?

`docker stop` (hay Kubernetes xoá pod) gửi **SIGTERM** (tín hiệu xin tắt). JVM không nhận được thì Spring Boot không chạy graceful shutdown. Hết thời gian chờ (Docker 10 giây, Kubernetes 30 giây) là **SIGKILL**: request đang xử lý bị cắt, exit code 137.

## 3. Cần script khởi động thì sao?

Script đọc biến môi trường rồi chạy app. Dòng cuối phải là `exec`, để java thay chỗ shell làm PID 1.

```sh
#!/bin/sh
export JAVA_OPTS="-XX:MaxRAMPercentage=75"
exec java $JAVA_OPTS -jar /app/app.jar   # exec: java thành PID 1
```

## Câu hỏi nối tiếp

- **Ghi đè ENTRYPOINT lúc chạy thế nào?** `docker run --entrypoint sh img`.
- **Exit code 143 nghĩa là gì?** App tắt sau SIGTERM, đúng như mong đợi.
- **Dạng shell còn mất gì nữa?** `ENTRYPOINT` dạng shell bỏ qua `CMD` và tham số của `docker run`; và mỗi lần deploy phải chờ đủ 10 giây mới bị kill.
- **Lúc nào cũng vậy sao?** Tuỳ shell trong image. Thử với `eclipse-temurin:25-jre` thì `sh` vẫn là PID 1, còn bản `-alpine` thì shell tự nhường chỗ. Viết dạng exec thì khỏi phải nhớ.
- **Bẫy:** "Có `server.shutdown=graceful` là đủ." Tín hiệu không tới JVM thì cấu hình đó không bao giờ chạy.
